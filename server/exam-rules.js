// FRA-188 timing contract in minutes. PO and preparation are independent clocks.
export const EXAM_TIMINGS = {
  A1: [20, 30, 30, 10, 7], A2: [25, 30, 45, 10, 8],
  B1: [25, 45, 45, 10, 15], B2: [30, 60, 60, 30, 20],
  C1: [40, 50, 150, 60, 30], C2: [30, 90, 210, 60, 30],
};
const LABELS = ['Compréhension orale', 'Compréhension écrite', 'Production écrite', 'Préparation de la production orale', 'Production orale'];
const KEYS = ['CO', 'CE', 'PE', 'PREP', 'PO'];
export class ExamError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function examSections(level) {
  if (!Object.hasOwn(EXAM_TIMINGS, level)) throw new ExamError('Niveau non valide.');
  return EXAM_TIMINGS[level].map((minutes, index) => ({ key: KEYS[index], label: LABELS[index], seconds: minutes * 60 }));
}
// Lazy expiry uses the persisted deadline. An offline candidate loses time only
// in the active section; subsequent sections wait at their own start boundary.
// A recorder stopped by the oral deadline emits its last segment just after
// it; that segment is accepted for the task that was live, this long after.
export const RECORDING_GRACE_MS = 15000;
export function expireSection(state, now) {
  if (state.status === 'active' && now >= state.deadline) {
    if (state.sections[state.sectionIndex]?.key === 'PO') {
      const task = state.tasks?.PO?.[state.oralTaskIndex ?? 0];
      if (task) state.lateOral = { taskId: task.id, until: state.deadline + RECORDING_GRACE_MS };
    }
    state.sectionIndex++;
    state.deadline = null;
    state.status = state.sectionIndex === state.sections.length ? 'completed' : 'between_sections';
  }
  return state;
}
export function transitionExam(state, action, now) {
  expireSection(state, now);
  if (action === 'start') {
    if (!['ready', 'between_sections'].includes(state.status)) throw new ExamError('Cette épreuve est déjà commencée.', 409);
    state.status = 'active';
    state.deadline = now + state.sections[state.sectionIndex].seconds * 1000;
  } else if (action === 'pause') {
    if (!['ready', 'between_sections'].includes(state.status)) throw new ExamError('Impossible de faire une pause pendant une épreuve.', 409);
  } else if (action === 'next-task') {
    if(state.status!=='active' || state.sections[state.sectionIndex].key!=='PO' || state.oralTaskIndex>=state.oralTaskCount-1) throw new ExamError('Aucune tâche orale suivante.',409);
    state.oralTaskIndex++;
  } else if (action === 'finish') {
    if (state.status !== 'active') throw new ExamError('Aucune épreuve en cours.', 409);
    if(state.sections[state.sectionIndex].key==='PO' && state.oralTaskIndex<state.oralTaskCount-1) throw new ExamError('Passez aux tâches orales suivantes avant de terminer.',409);
    state.sectionIndex++;
    state.deadline = null;
    state.status = state.sectionIndex === state.sections.length ? 'completed' : 'between_sections';
  } else throw new ExamError('Action non valide.');
  return state;
}

// Production task order (comprehension question counts depend on paper version).
export const EXAM_PRODUCTION_TASKS = {
  A1: {PE:['informations','message'],PO:['entretien','questions','dialogue']},
  A2: {PE:['recit','message'],PO:['entretien','monologue','dialogue']},
  B1: {PE:['opinion'],PO:['entretien','interaction','opinion']},
  B2: {PE:['argumentation'],PO:['expose','debat']},
  C1: {PE:['synthese','essai'],PO:['expose','entretien']},
  C2: {PE:['texte'],PO:['compte_rendu','point_de_vue','debat']},
};
export function validateExamTasks(level, key, tasks) {
  if (!tasks.length) throw new ExamError('Le sujet complet en français est indisponible pour ce niveau et cette variante.', 409);
  const count=tasks[0].count;
  if (!Number.isInteger(count) || count!==tasks.length || tasks.some((task,index)=>task.order!==index+1 || task.count!==count || (key==='CO' && !task.audioUrl))) {
    throw new ExamError('Le sujet est incomplet ou ses documents audio sont indisponibles.',409);
  }
  const expected=EXAM_PRODUCTION_TASKS[level][key];
  if(expected && (tasks.length!==expected.length || tasks.some((task,index)=>task.task!==expected[index]))) throw new ExamError('La structure du sujet est indisponible.',409);
}
