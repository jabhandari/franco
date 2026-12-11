import { evaluate } from './evaluate.js';

export const REPORT_DISCLAIMER = 'Retour d’entraînement uniquement : ces résultats ne sont pas des notes officielles DELF/DALF, TEF ou TCF. Ils ne déterminent ni réussite ni échec et ne certifient aucun niveau.';
const sections = { CO: ['Compréhension orale', 'ecouter'], CE: ['Compréhension écrite', 'lire'], PE: ['Production écrite', 'ecrire'], PO: ['Production orale', 'parler'] };
export class ReportError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}
const validScore = row => Number.isFinite(row.score) && Number.isFinite(row.max) && row.max > 0 && row.score >= 0 && row.score <= row.max;
// No score-to-level conversion: neither pending grader has calibrated cutoffs.
// `grades` is a server-only adapter output, NEVER a browser request body.
export function buildExamReport(id, state, { expectations = {}, grades = {}, now = new Date().toISOString() } = {}) {
  if (state.status !== 'completed') throw new ReportError('Terminez cet examen blanc avant de consulter le bilan.', 409);
  const reportSections = Object.entries(sections).map(([key, [label, skill]]) => {
    const tasks = state.tasks?.[key] || [];
    const criteria = tasks.flatMap(task => {
      if (key === 'CO' || key === 'CE') {
        const expected = expectations[task.id];
        const scoreable = expected && ['choice', 'exact', 'normalized_text'].includes(expected.evaluation_json?.mode)
          && typeof (expected.response_json?.answer ?? expected.response_json?.expected ?? expected.evaluation_json?.answer ?? expected.evaluation_json?.expected) === 'string'
          && (expected.response_json?.answer ?? expected.response_json?.expected ?? expected.evaluation_json?.answer ?? expected.evaluation_json?.expected).trim().length > 0;
        return [{ id: task.id, label: task.prompt, status: scoreable ? 'graded' : 'missing', score: scoreable ? Number(evaluate(expected, state.answers?.[task.id] || '')) : null, max: 1,
          weak: scoreable ? !evaluate(expected, state.answers?.[task.id] || '') : false,
          feedback: scoreable ? 'Réponse comparée aux attentes du sujet.' : 'Attentes du sujet indisponibles ou révision modifiée.' }];
      }
      const grade = grades[task.id];
      const status = !grade ? 'missing' : grade.status || 'graded';
      if (status !== 'graded' || !grade.criteria?.length || !grade.criteria.every(validScore)) return [{ id: task.id, label: task.prompt, status: status === 'graded' ? 'missing' : status, score: null, max: null, weak: false, feedback: 'Correction indisponible, en attente ou à confirmer.' }];
      return grade.criteria.map(row => ({ id: `${task.id}:${row.id}`, label: row.label, taskLabel: task.prompt, score: row.score, max: row.max, status: 'graded', weak: row.weak === true,
        feedback: row.justification, quote: row.quote || '', rubricVersion: grade.rubricVersion, calibration: grade.calibration }));
    });
    const complete = criteria.length > 0 && criteria.every(row => row.status === 'graded');
    return { key, label, skill, status: complete ? 'graded' : criteria.some(row => row.status === 'graded') ? 'partial' : 'ungraded',
      score: complete ? criteria.reduce((sum, row) => sum + row.score, 0) : null,
      max: complete ? criteria.reduce((sum, row) => sum + row.max, 0) : null, criteria };
  });
  return { sessionId: id, version: 1, createdAt: now, identity: state.identity, variant: state.variant, targetLevel: state.level,
    assessedLevel: null, mapping: ['TEF Canada', 'TCF Canada'].includes(state.identity) ? 'CLB' : 'CEFR',
    disclaimer: REPORT_DISCLAIMER, sections: reportSections };
}

// Dependency adapters intentionally default to no grade. FRA-189 returns but
// does not persist its payload; FRA-190's storage contract is still undecided.
export function createExamReportService(read, { loadGrades = async () => ({}) } = {}) {
  return {
    async history(userId) {
      const rows = await read('SELECT report,created_at FROM exam_reports WHERE user_id=? ORDER BY created_at DESC, session_id DESC LIMIT 100', [userId]);
      return { reports: rows.map(row => ({ ...row.report, createdAt: new Date(row.created_at).toISOString() })) };
    },
    async generate(userId, id) {
      let rows;
      try { rows = await read('SELECT state FROM exam_sessions WHERE id=? AND user_id=?', [id, userId]); }
      catch (error) { if (error.code === '42P01') throw new ReportError('Le bilan attend le déploiement de FRA-188.', 503); throw error; }
      if (!rows.length) throw new ReportError('Examen introuvable.', 404);
      const state = rows[0].state;
      if (state.status !== 'completed') throw new ReportError('Terminez cet examen blanc.', 409);
      const expectations = {};
      // The engine does not pin revision IDs. Find historical revisions with
      // exactly the stored task, and refuse ambiguous answer-key-only edits.
      for (const task of [...(state.tasks?.CO || []), ...(state.tasks?.CE || [])]) {
        const revisions = await read(`SELECT r.prompt,r.context,r.instructions,r.response_json,r.evaluation_json FROM content_revisions r WHERE r.item_id=?`, [task.id]);
        const candidates = revisions.filter(item => {
          const choices = item.response_json?.choices?.map(choice => ({ key: String(choice.id ?? choice.key), label: String(choice.text ?? choice.label) })) || [];
          return item.prompt === task.prompt && (item.context || '') === (task.context || '') && (item.instructions || '') === (task.instructions || '') && JSON.stringify(choices) === JSON.stringify(task.choices || []);
        });
        const signature = item => JSON.stringify([item.response_json, item.evaluation_json]);
        if (candidates.length && candidates.every(item => signature(item) === signature(candidates[0]))) expectations[task.id] = candidates[0];
      }
      const report = buildExamReport(id, state, { expectations, grades: await loadGrades(userId, id, state) });
      // One history entry per attempt, refreshed when upstream grades arrive.
      const saved = await read(`INSERT INTO exam_reports(session_id,user_id,report) VALUES(?,?,?)
        ON CONFLICT(user_id,session_id) DO UPDATE SET report=EXCLUDED.report
        RETURNING report,created_at`, [id, userId, JSON.stringify(report)]);
      return { ...saved[0].report, createdAt: new Date(saved[0].created_at).toISOString() };
    },
  };
}
