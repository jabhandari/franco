// Contract for the optional `textbook` block on curriculum lessons
// (Content Redesign, FRA-294). Shared by the editorial gate on the server
// and the offline lesson build, so authored and published packs follow one
// rule set. Returns a list of readable errors; an empty list means valid.

const TOP_KEYS = ['objectives', 'big_picture', 'core_concepts', 'worked_example', 'pitfalls', 'tef_link', 'canadian_note', 'listening_script', 'self_check'];
const BLOCK_KEYS = { paragraph: ['kind', 'text'], table: ['kind', 'columns', 'rows'], list: ['kind', 'ordered', 'items'] };

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const stringList = (value, min, max = Infinity) => Array.isArray(value) && value.length >= min && value.length <= max && value.every(nonempty);

function unknownKeys(value, allowed, path) {
  return Object.keys(value).filter(key => !allowed.includes(key)).map(key => `${path}: unknown field "${key}"`);
}

function blockErrors(block, path) {
  if (!isObject(block)) return [`${path}: must be an object`];
  const allowed = typeof block.kind === 'string' && Object.hasOwn(BLOCK_KEYS, block.kind) ? BLOCK_KEYS[block.kind] : null;
  if (!allowed) return [`${path}: kind must be paragraph, table or list`];
  const errors = unknownKeys(block, allowed, path);
  if (block.kind === 'paragraph' && !nonempty(block.text)) errors.push(`${path}: paragraph needs text`);
  if (block.kind === 'table') {
    // The top-left heading may be blank, as in a row-label column.
    if (!Array.isArray(block.columns) || block.columns.length < 2 || !block.columns.every(cell => typeof cell === 'string') || !block.columns.some(nonempty)) errors.push(`${path}: table needs at least 2 column headings`);
    else if (!Array.isArray(block.rows) || !block.rows.length) errors.push(`${path}: table needs at least 1 row`);
    else block.rows.forEach((row, index) => {
      if (!Array.isArray(row) || row.length !== block.columns.length || !row.every(cell => typeof cell === 'string')) errors.push(`${path}: row ${index + 1} must have ${block.columns.length} text cells`);
    });
  }
  if (block.kind === 'list') {
    if (!stringList(block.items, 1)) errors.push(`${path}: list needs at least 1 item`);
    if (block.ordered !== undefined && typeof block.ordered !== 'boolean') errors.push(`${path}: ordered must be true or false`);
  }
  return errors;
}

export function textbookErrors(textbook) {
  if (!isObject(textbook)) return ['textbook: must be an object'];
  const errors = unknownKeys(textbook, TOP_KEYS, 'textbook');
  if (!stringList(textbook.objectives, 2, 6)) errors.push('textbook.objectives: needs 2–6 objectives');
  if (!nonempty(textbook.big_picture)) errors.push('textbook.big_picture: missing');
  if (!Array.isArray(textbook.core_concepts) || !textbook.core_concepts.length) errors.push('textbook.core_concepts: needs at least 1 block');
  else textbook.core_concepts.forEach((block, index) => errors.push(...blockErrors(block, `textbook.core_concepts[${index}]`)));

  const example = textbook.worked_example;
  if (!isObject(example)) errors.push('textbook.worked_example: missing');
  else {
    errors.push(...unknownKeys(example, ['task', 'steps', 'result', 'note'], 'textbook.worked_example'));
    if (!nonempty(example.task)) errors.push('textbook.worked_example.task: missing');
    if (!stringList(example.steps, 2)) errors.push('textbook.worked_example.steps: needs at least 2 steps');
    if (example.result !== undefined && !nonempty(example.result)) errors.push('textbook.worked_example.result: must be text when present');
    if (example.note !== undefined && !nonempty(example.note)) errors.push('textbook.worked_example.note: must be text when present');
  }

  const pitfalls = textbook.pitfalls;
  if (!isObject(pitfalls)) errors.push('textbook.pitfalls: missing');
  else {
    errors.push(...unknownKeys(pitfalls, ['headline', 'points'], 'textbook.pitfalls'));
    if (!nonempty(pitfalls.headline)) errors.push('textbook.pitfalls.headline: missing');
    if (!Array.isArray(pitfalls.points) || !pitfalls.points.every(nonempty)) errors.push('textbook.pitfalls.points: must be a list of text');
  }

  if (!nonempty(textbook.tef_link)) errors.push('textbook.tef_link: missing');
  if (!nonempty(textbook.canadian_note)) errors.push('textbook.canadian_note: missing');

  const script = textbook.listening_script;
  if (!isObject(script)) errors.push('textbook.listening_script: missing');
  else {
    errors.push(...unknownKeys(script, ['lines'], 'textbook.listening_script'));
    if (!Array.isArray(script.lines) || !script.lines.length) errors.push('textbook.listening_script.lines: needs at least 1 line');
    else script.lines.forEach((line, index) => {
      const path = `textbook.listening_script.lines[${index}]`;
      if (!isObject(line)) { errors.push(`${path}: must be an object`); return; }
      errors.push(...unknownKeys(line, ['speaker', 'text'], path));
      if (!nonempty(line.text)) errors.push(`${path}: missing text`);
      if (line.speaker !== undefined && !nonempty(line.speaker)) errors.push(`${path}: speaker must be text when present`);
    });
  }

  // Optional self-check (FRA-324): questions with answers the learner reveals.
  const check = textbook.self_check;
  if (check !== undefined) {
    if (!isObject(check)) errors.push('textbook.self_check: must be an object');
    else {
      errors.push(...unknownKeys(check, ['instructions', 'items'], 'textbook.self_check'));
      if (check.instructions !== undefined && !nonempty(check.instructions)) errors.push('textbook.self_check.instructions: must be text when present');
      if (!Array.isArray(check.items) || check.items.length < 3 || check.items.length > 10) errors.push('textbook.self_check.items: needs 3–10 questions');
      else check.items.forEach((item, index) => {
        const path = `textbook.self_check.items[${index}]`;
        if (!isObject(item)) { errors.push(`${path}: must be an object`); return; }
        errors.push(...unknownKeys(item, ['prompt', 'answer'], path));
        if (!nonempty(item.prompt)) errors.push(`${path}: missing prompt`);
        if (!nonempty(item.answer)) errors.push(`${path}: missing answer`);
      });
    }
  }
  return errors;
}
