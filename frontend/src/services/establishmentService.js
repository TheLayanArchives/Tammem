/* ---------------------------------------------------------
   Establishment service — the only place the Questionnaire,
   Pathway and Step Details pages get their data from.

   NOW: reads come from clearly labelled MOCK data; anything that
   would change data on the server (submitting answers, starting or
   completing a step) rejects with NotConnectedError. Nothing is
   faked as "saved", "generated" or "completed".

   LATER: replace each function body with a request to the agreed
   Django endpoint and return the same shape. Pages stay the same.
   --------------------------------------------------------- */
import { QUESTIONNAIRE_SCHEMA, MOCK_DRAFTS } from '../mocks/establishment/questionnaireSchema';
import { AUTHORITIES, SERVICES, MOCK_PATHWAY } from '../mocks/establishment/pathwayMock';
import { apiRequest } from './apiClient';

export const ESTABLISHMENT_API_CONNECTED = true;

export class NotConnectedError extends Error {
  constructor() {
    super('The establishment API is not connected yet.');
    this.name = 'NotConnectedError';
    this.code = 'not_connected';
  }
}

export class NotFoundError extends Error {
  constructor() {
    super('Not found.');
    this.name = 'NotFoundError';
    this.code = 'not_found';
  }
}

export const isNotConnected = (error) => error?.code === 'not_connected';
export const isNotFound = (error) => error?.code === 'not_found';

const notConnected = () => Promise.reject(new NotConnectedError());
const wait = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));
const copy = (value) => JSON.parse(JSON.stringify(value));

/* In-memory draft store for the demo: survives moving between pages,
   NOT a page reload. Django (BusinessAnswer) will be the real store. */
const draftStore = copy(MOCK_DRAFTS);

/* ---------- Questionnaire ---------- */

/** → { schema, draft: { answers, sectionId, savedAt } | null } */
export async function getQuestionnaire({ businessId, demo } = {}) {
  if (demo === 'sample') {
    await wait();
    return { schema: copy(QUESTIONNAIRE_SCHEMA), draft: businessId ? copy(draftStore[businessId] ?? null) : null };
  }
  if (!businessId) throw new NotConnectedError();
  return apiRequest(`/businesses/${encodeURIComponent(businessId)}/questionnaire/`);
}

/** Saves a draft in memory only (mock). */
export async function saveQuestionnaireDraft({ businessId, answers, demo, sectionId }) {
  if (demo === 'sample') {
    if (!businessId) return null;
    draftStore[businessId] = { answers: copy(answers), sectionId, savedAt: new Date().toISOString() };
    return draftStore[businessId];
  }
  if (!businessId) throw new NotConnectedError();
  const submitted = Object.entries(answers || {})
    .filter(([, value]) => value !== undefined)
    .map(([question, value]) => ({ question, value }));
  return apiRequest(`/businesses/${encodeURIComponent(businessId)}/questionnaire/`, {
    method: 'PUT',
    body: { answers: submitted },
  });
}

/** Send the final (visible-only) answers so Django can evaluate the rules and build the pathway. */
export async function submitQuestionnaire({ businessId, answers, demo }) {
  if (demo === 'sample') throw new NotConnectedError();
  if (!businessId) throw new NotConnectedError();
  const submitted = Array.isArray(answers)
    ? answers
    : Object.entries(answers || {})
      .filter(([, value]) => value !== undefined)
      .map(([question, value]) => ({ question, value }));
  await apiRequest(`/businesses/${encodeURIComponent(businessId)}/questionnaire/`, {
    method: 'PUT',
    body: { answers: submitted },
  });
  const data = await apiRequest(`/businesses/${encodeURIComponent(businessId)}/pathway/`, {
    method: 'POST',
    body: {},
  });
  return data.pathway;
}

/* ---------- Pathway ---------- */

/** → Pathway with each step's service + authority attached */
export async function getPathway({ businessId, demo }) {
  if (demo === 'sample') {
    await wait();
    if (String(businessId) !== String(MOCK_PATHWAY.businessId)) throw new NotFoundError();
    return expandSamplePathway(copy(MOCK_PATHWAY));
  }
  const data = await apiRequest(`/businesses/${encodeURIComponent(businessId)}/pathway/`);
  return data.pathway;
}

function expandSamplePathway(raw) {
  return {
    ...raw,
    steps: raw.steps.map((step) => {
      const service = SERVICES[step.service];
      return { ...step, service, authority: AUTHORITIES[service.authority] };
    }),
  };
}

/** → { pathway, step } */
export async function getPathwayStep({ businessId, stepId, demo }) {
  const pathway = await getPathway({ businessId, demo });
  const step = pathway.steps.find((s) => String(s.id) === String(stepId));
  if (!step) throw new NotFoundError();
  return { pathway, step };
}

/** Tammem-side progress: 'start' a step. */
// eslint-disable-next-line no-unused-vars
export function startStep({ businessId, stepId, demo }) {
  if (demo === 'sample') return notConnected();
  return apiRequest(`/businesses/${encodeURIComponent(businessId)}/pathway-steps/${encodeURIComponent(stepId)}/`, {
    method: 'PATCH', body: { status: 'IN_PROGRESS' },
  });
}

/** Tammem-side progress: the user confirms they finished the step on the official platform. */
// eslint-disable-next-line no-unused-vars
export function confirmStepCompletion({ businessId, stepId, referenceNumber, expiryDate, demo }) {
  if (demo === 'sample') return notConnected();
  return apiRequest(`/businesses/${encodeURIComponent(businessId)}/pathway-steps/${encodeURIComponent(stepId)}/`, {
    method: 'PATCH',
    body: {
      status: 'COMPLETED',
      confirmed: true,
      reference_number: referenceNumber ?? null,
      expiry_date: expiryDate ?? null,
    },
  });
}
