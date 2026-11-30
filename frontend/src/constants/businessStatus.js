
/* Business status configuration.
   Labels are translated using common.json.
   Colors and routes remain unchanged.
*/

export const BUSINESS_STATUS = {
  draft: {
    labelKey: 'status.draft',
    tone: 'draft',
    route: (id) => `/questionnaire?business=${id}`,
  },

  in_progress: {
    labelKey: 'status.in_progress',
    tone: 'progress',
    route: (id) => `/businesses/${id}/pathway`,
  },

  established: {
    labelKey: 'status.established',
    tone: 'done',
    route: (id) => `/businesses/${id}/dashboard`,
  },
};
