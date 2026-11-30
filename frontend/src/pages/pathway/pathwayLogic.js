/* =========================================================
   Display status for each pathway step.

   This does NOT decide which services apply (Django does that).
   It only turns two facts from the backend into a display status:
     1. the step's prerequisites (ServiceDependency)
     2. the user's own Tammem progress for that step
   Steps whose prerequisites are complete are available at the same
   time — the pathway is not a strict sequence.
   ========================================================= */

export const STEP_STATUS = {
  COMPLETED: 'completed',
  IN_PROGRESS: 'in_progress',
  AVAILABLE: 'available',
  LOCKED: 'locked',
};

export function deriveStepStatuses(steps) {
  const completed = new Set(steps.filter((s) => s.progress?.state === 'completed').map((s) => s.id));
  const statuses = {};
  for (const step of steps) {
    if (completed.has(step.id)) statuses[step.id] = STEP_STATUS.COMPLETED;
    else if (!step.prerequisites.every((id) => completed.has(id))) statuses[step.id] = STEP_STATUS.LOCKED;
    else if (step.progress?.state === 'in_progress') statuses[step.id] = STEP_STATUS.IN_PROGRESS;
    else statuses[step.id] = STEP_STATUS.AVAILABLE;
  }
  return statuses;
}

export const isMandatory = (step) => step.requirement !== 'optional';

/** Steps that list `stepId` as a prerequisite (what this step unlocks). */
export function getDependents(steps, stepId) {
  return steps.filter((s) => s.prerequisites.includes(stepId));
}

export function summarizePathway(steps, statuses) {
  const mandatory = steps.filter(isMandatory);
  const optional = steps.filter((s) => !isMandatory(s));
  const byStatus = { completed: 0, in_progress: 0, available: 0, locked: 0 };
  mandatory.forEach((s) => { byStatus[statuses[s.id]] += 1; });
  const mandatoryDone = byStatus.completed;
  return {
    total: steps.length,
    mandatoryCount: mandatory.length,
    optionalCount: optional.length,
    mandatoryDone,
    optionalDone: optional.filter((s) => statuses[s.id] === STEP_STATUS.COMPLETED).length,
    percent: mandatory.length ? Math.round((mandatoryDone / mandatory.length) * 100) : 0,
    byStatus,
    allMandatoryDone: mandatory.length > 0 && mandatoryDone === mandatory.length,
  };
}

/** Suggested next step: one in progress, else an available mandatory one, else any available. */
export function pickNextStep(steps, statuses) {
  return (
    steps.find((s) => statuses[s.id] === STEP_STATUS.IN_PROGRESS) ||
    steps.find((s) => statuses[s.id] === STEP_STATUS.AVAILABLE && isMandatory(s)) ||
    steps.find((s) => statuses[s.id] === STEP_STATUS.AVAILABLE) ||
    null
  );
}

export function requiredDocuments(step) {
  return (step.service.documents || []).filter((d) => d.required);
}
