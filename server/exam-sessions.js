import { randomUUID } from 'node:crypto';
import { ExamError, examSections, expireSection, transitionExam, validateExamTasks } from './exam-rules.js';
import { validExamVariant, loadExamVariant, examRegionWhere } from './exam-variant.js';
import { answerableSql } from './item-integrity.js';

// Published, editorially verified French exam tasks a learner can answer
// (FRA-300: a reading or listening task needs its choices). No answer keys,
// explanations, transcripts, evaluator calls, speech providers or TTS.
export async function loadExamTasks(client, level, variant, section, paper) {
  const result = await loadExamVariant(variant, async (region, limit) => {
    // FRA-207's SQL helper uses the repository's '?' placeholder convention.
    let parameter = 0;
    const predicate = examRegionWhere({ listeningPlayback: true }).replace(/\?/g, () => `$${++parameter}`);
    const { rows } = await client.query(`SELECT i.id, r.prompt, r.context, r.instructions,
      r.response_json, r.metadata_json,
      (SELECT url FROM media_assets WHERE item_id=i.id AND kind='audio' ORDER BY id LIMIT 1) AS audio_url
      FROM content_items i JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision
      WHERE ${predicate} AND i.status='published' AND ${answerableSql()} AND i.cefr_level=$3
      AND r.metadata_json->>'exam_section'=$4
      AND ($4<>'CO' OR (r.metadata_json->>'listening_accent'=$1 AND EXISTS (SELECT 1 FROM media_assets WHERE item_id=i.id AND kind='audio')))
      AND r.metadata_json->>'exam_language'='fr'
      AND r.metadata_json->>'exam_reviewed'='true'
      AND r.metadata_json->>'exam_family'=$5
      AND r.metadata_json->>'exam_order' ~ '^[0-9]{1,3}$'
      AND r.metadata_json->>'exam_count' ~ '^[0-9]{1,3}$'
      AND CASE WHEN r.metadata_json->>'exam_count' ~ '^[0-9]{1,3}$' THEN (r.metadata_json->>'exam_count')::int ELSE 0 END BETWEEN 1 AND 100
      AND r.metadata_json->>'exam_paper'=$7
      ORDER BY (r.metadata_json->>'exam_order')::int, i.id LIMIT $6`,
    [region, region, level, section, level.startsWith('C') ? 'DALF' : 'DELF', limit, paper]);
    return { items: rows, mediaByItem: {} };
  }, 200);
  // A regional pool contains complete section slots. Mixed alternates region
  // by slot, so two regional versions never become duplicate exam questions.
  const slots = new Map();
  for (const row of result.items) {
    const order = Number(row.metadata_json.exam_order);
    const preferred = order % 2 ? 'france' : 'quebec';
    if (!slots.has(order) || row.metadata_json.context_region === preferred) slots.set(order, row);
  }
  return [...slots.values()].sort((a,b)=>Number(a.metadata_json.exam_order)-Number(b.metadata_json.exam_order)).map(row => ({
    id: row.id, prompt: row.prompt, context: row.context, instructions: row.instructions,
    audioUrl: row.audio_url, order: Number(row.metadata_json.exam_order), count: Number(row.metadata_json.exam_count), task: row.metadata_json.exam_task,
    choices: Array.isArray(row.response_json.choices) ? row.response_json.choices.map(choice => ({ key: String(choice.id ?? choice.key), label: String(choice.text ?? choice.label) })) : [],
  }));
}
/**
 * The first published paper whose four sections are complete for the level
 * and variant ({ paper, tasks }), or null: the gate createExam starts a mock
 * behind, also used by the Exam prep hub before it offers one (FRA-274).
 * client.query(sql, params) resolves to { rows }.
 */
export async function findExamPaper(client, level, variant) {
  const papers=await client.query(`SELECT DISTINCT r.metadata_json->>'exam_paper' AS paper
    FROM content_items i JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision
    WHERE i.status='published' AND i.cefr_level=$1 AND r.metadata_json->>'practice_stage'='exam'
    AND r.metadata_json->>'exam_language'='fr' AND r.metadata_json->>'exam_reviewed'='true'
    AND ($2='mixed' OR r.metadata_json->>'context_region'=$2)
    AND r.metadata_json->>'exam_paper' IS NOT NULL ORDER BY paper`,[level,variant]);
  for(const candidate of papers.rows){
    const tasks={};
    try{
      for(const key of ['CO','CE','PE','PO']){
        tasks[key]=await loadExamTasks(client,level,variant,key,candidate.paper);
        validateExamTasks(level,key,tasks[key]);
      }
      return {paper:candidate.paper,tasks};
    }catch(error){if(!(error instanceof ExamError))throw error;}
  }
  return null;
}
export async function createExam(pool, userId, payload) {
  const sections = examSections(payload.level);
  if (!validExamVariant(payload.variant)) throw new ExamError('Variante non valide.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const found=await findExamPaper(client,payload.level,payload.variant);
    if(!found)throw new ExamError('Le sujet complet en français est indisponible pour ce niveau et cette variante.',409);
    const {tasks,paper}=found;
    const state = { paper, level: payload.level, variant: payload.variant,
      identity: payload.level.startsWith('C') ? 'DALF' : 'DELF', sections,
      sectionIndex: 0, oralTaskIndex: 0, oralTaskCount: tasks.PO.length, status: 'ready', deadline: null, tasks, answers: {} };
    const id = randomUUID();
    await client.query('INSERT INTO exam_sessions(id,user_id,state) VALUES($1,$2,$3)', [id, userId, JSON.stringify(state)]);
    const now = Number((await client.query('SELECT floor(extract(epoch FROM clock_timestamp()) * 1000)::float8 AS now')).rows[0].now);
    await client.query('COMMIT');
    return { id, ...state, tasks: {}, serverNow: now };
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
export async function accessExam(pool, userId, id, action, payload = {}) {
  const client = await pool.connect();
  let transactionOpen=false;
  try {
    await client.query('BEGIN');transactionOpen=true;
    const { rows } = await client.query('SELECT state FROM exam_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE', [id, userId]);
    if (!rows.length) throw new ExamError('Session introuvable.', 404);
    const now = Number((await client.query('SELECT floor(extract(epoch FROM clock_timestamp()) * 1000)::float8 AS now')).rows[0].now);
    const before = JSON.stringify(rows[0].state);
    const state = expireSection(rows[0].state, now);
    let rejected;
    try {
      if (action === 'playback') {
        const section=state.sections[state.sectionIndex]?.key;
        const task=state.tasks[section==='PREP'?'PO':section]?.find(task=>task.id===payload.taskId);
        if(state.status!=='active' || !task?.audioUrl) throw new ExamError('Lecture indisponible.',409);
        state.playbacks ??= {};
        const plays=state.playbacks[task.audioUrl] || 0;
        if(plays>=2) throw new ExamError('Les deux écoutes ont déjà été utilisées.',409);
        state.playbacks[task.audioUrl]=plays+1;
      } else if (action === 'recording') {
        // The live oral task, or the one the deadline just closed (its last segment).
        const live = state.status === 'active' && state.sections[state.sectionIndex].key === 'PO' ? state.tasks.PO[state.oralTaskIndex ?? 0]?.id : null;
        const late = state.lateOral && now <= state.lateOral.until ? state.lateOral.taskId : null;
        const taskId = live ?? late;
        if (!taskId || taskId !== payload.taskId) throw new ExamError('Enregistrement hors délai.', 409);
        if (typeof payload.audio !== 'string' || payload.audio.length > 1000000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload.audio)
          || !['audio/webm','audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].includes(payload.mimeType)
          || typeof payload.chunkId !== 'string' || !/^[a-f0-9-]{36}$/.test(payload.chunkId)
          || typeof payload.recordingId !== 'string' || !/^[a-f0-9-]{36}$/.test(payload.recordingId)
          || !Number.isInteger(payload.sequence) || payload.sequence < 0 || payload.sequence > 100000
          || !Number.isSafeInteger(payload.capturedAt) || payload.capturedAt <= 0) throw new ExamError('Enregistrement non valide.');
        const task = { id: taskId };
        const bytes = Buffer.from(payload.audio, 'base64');
        const total = Number((await client.query('SELECT COALESCE(sum(octet_length(audio)),0) AS size FROM exam_recordings WHERE session_id=$1', [id])).rows[0].size);
        if (total + bytes.length > 30 * 1024 * 1024) throw new ExamError('Limite d’enregistrement atteinte.', 413);
        await client.query('INSERT INTO exam_recordings(session_id,task_id,chunk_id,mime_type,audio,recording_id,sequence,captured_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING', [id, task.id, payload.chunkId, payload.mimeType, bytes, payload.recordingId, payload.sequence, payload.capturedAt]);
      } else if (action === 'answer') {
        const section = state.sections[state.sectionIndex]?.key;
        const task = state.tasks[section]?.find(task => task.id === payload.taskId);
        if (state.status !== 'active' || !task || section === 'PREP' || section === 'PO') throw new ExamError('Cette réponse ne peut plus être enregistrée.', 409);
        if (typeof payload.answer !== 'string' || payload.answer.length > 50000) throw new ExamError('Réponse non valide.');
        if (task.choices.length && !task.choices.some(choice => choice.key === payload.answer)) throw new ExamError('Choix non valide.');
        state.answers[task.id] = payload.answer;
      } else if (action) transitionExam(state, action, now);
    } catch (error) { if (!(error instanceof ExamError)) throw error; rejected = error; }
    const after = JSON.stringify(state);
    if (after !== before) await client.query('UPDATE exam_sessions SET state=$1,updated_at=NOW() WHERE id=$2', [after, id]);
    await client.query('COMMIT');transactionOpen=false;
    if (rejected) throw rejected;
    // Hide future sections and their prompts. PREP exposes the oral subject.
    const section = state.sections[state.sectionIndex]?.key;
    const tasks = state.status === 'active' ? { [section]: (section==='PO' ? [state.tasks.PO[state.oralTaskIndex ?? 0]] : section === 'PREP' && state.level === 'B1' ? state.tasks.PO.filter(task => task.task === 'opinion') : state.tasks[section === 'PREP' ? 'PO' : section]) } : {};
    return { id, ...state, tasks, serverNow: now };
  } catch (error) { if(transactionOpen)await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
