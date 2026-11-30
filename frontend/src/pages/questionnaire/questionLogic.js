/* =========================================================
   Conditional-question helper — DEMONSTRATION ONLY.

   Evaluates the simple `visibleWhen` conditions in the mock schema
   so the UI can show/hide follow-up questions instantly.
   Django's question engine stays the authority: when the API is
   connected, the server's answer about which questions apply wins,
   and the server rebuilds the pathway from the saved answers.
   ========================================================= */

export function isEmpty(value) {
  return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
}

/** { all: [...] } | { any: [...] } | { question, op, value/values } */
export function evaluateCondition(condition, answers) {
  if (!condition) return true;
  if (condition.all) return condition.all.every((c) => evaluateCondition(c, answers));
  if (condition.any) return condition.any.some((c) => evaluateCondition(c, answers));

  const value = answers[condition.question];
  switch (condition.op) {
    case 'answered':
      return !isEmpty(value);
    case 'equals':
      return value === condition.value;
    case 'notEquals':
      return !isEmpty(value) && value !== condition.value;
    case 'in':
      return (condition.values || []).includes(value);
    case 'includes':
      return Array.isArray(value) && value.includes(condition.value);
    default:
      return false; // unknown rule → hide rather than guess
  }
}

export function getVisibleOptions(question, answers) {
  return (question.options || []).filter((option) => evaluateCondition(option.visibleWhen, answers));
}

export function getVisibleQuestions(schema, answers) {
  return schema.questions.filter((question) => evaluateCondition(question.visibleWhen, answers));
}

/* When a parent answer changes, answers that no longer apply are REMOVED,
   so hidden answers can never affect the pathway. Repeats until nothing
   changes, because removing one answer can hide another question. */
export function pruneAnswers(schema, answers) {
  const known = new Set(schema.questions.map((q) => q.id));
  // drop answers to questions that are no longer in the schema
  const result = Object.fromEntries(Object.entries(answers).filter(([id]) => known.has(id)));
  let changed = true;

  while (changed) {
    changed = false;
    for (const question of schema.questions) {
      if (isEmpty(result[question.id])) continue;

      if (!evaluateCondition(question.visibleWhen, result)) {
        delete result[question.id];
        changed = true;
        continue;
      }

      if (question.type === 'single' && question.options) {
        const allowed = getVisibleOptions(question, result).map((o) => o.value);
        if (!allowed.includes(result[question.id])) {
          delete result[question.id];
          changed = true;
        }
      }

      if (question.type === 'multiple' && question.options) {
        const allowed = getVisibleOptions(question, result).map((o) => o.value);
        const kept = result[question.id].filter((v) => allowed.includes(v));
        if (kept.length !== result[question.id].length) {
          result[question.id] = kept;
          changed = true;
        }
      }
    }
  }
  return result;
}

/** → error key (translated by the page) or null */
export function validateAnswer(question, value) {
  if (isEmpty(value)) {
    if (!question.required) return null;
    if (question.type === 'multiple') return 'chooseAtLeastOne';
    if (question.type === 'text' || question.type === 'number' || question.type === 'date') return 'required';
    return 'chooseOne';
  }
  if (question.type === 'number') {
    const number = Number(value);
    if (!Number.isInteger(number) || number < (question.min ?? 0)) return 'numberMin';
  }
  if (question.type === 'text' && question.maxLength && value.length > question.maxLength) return 'tooLong';
  if (question.type === 'date' && Number.isNaN(Date.parse(value))) return 'invalidDate';
  return null;
}

export function getSectionQuestions(schema, sectionId, answers) {
  return getVisibleQuestions(schema, answers).filter((q) => q.section === sectionId);
}

/** → [{ question, error }] for the visible questions of one section */
export function getSectionErrors(schema, sectionId, answers) {
  return getSectionQuestions(schema, sectionId, answers)
    .map((question) => ({ question, error: validateAnswer(question, answers[question.id]) }))
    .filter((item) => item.error);
}

export function getProgress(schema, answers) {
  const visible = getVisibleQuestions(schema, answers);
  const answered = visible.filter((q) => !isEmpty(answers[q.id])).length;
  return { answered, total: visible.length };
}

/** Only visible, non-empty answers are sent to the backend. */
export function buildSubmission(schema, answers) {
  const clean = pruneAnswers(schema, answers);
  return getVisibleQuestions(schema, clean)
    .filter((q) => !isEmpty(clean[q.id]))
    .map((q) => ({ question: q.id, value: clean[q.id] }));
}
