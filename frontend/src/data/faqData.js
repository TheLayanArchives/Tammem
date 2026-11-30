/* ---------------------------------------------------------
   FAQ structure. The question and answer TEXT lives in
   src/locales/{ar,en}/faq.json under questions.<id>.q / .a

   - id       → also the URL hash: /faq#change-mobile, /help#change-mobile
   - category → one of FAQ_CATEGORIES
   - links    → optional links to pages that already exist in the app

   To add a question: add an entry here + its q/a in BOTH faq.json files.
   Answers describe current vs planned features honestly (see the
   renewals and account questions) — keep them that way.
   --------------------------------------------------------- */

export const FAQ_CATEGORIES = ['general', 'account', 'establishment', 'pathway', 'management'];

export const FAQ_ITEMS = [
  { id: 'what-is-tammem', category: 'general' },
  { id: 'is-official', category: 'general' },
  { id: 'issues-licenses', category: 'general' },

  { id: 'need-account', category: 'account' },
  { id: 'update-account', category: 'account', links: [{ to: '/settings', labelKey: 'links.settings' }] },
  { id: 'change-mobile', category: 'account', links: [{ to: '/settings?section=personal', labelKey: 'links.settings' }] },

  {
    id: 'where-to-start',
    category: 'establishment',
    links: [
      { to: '/guide', labelKey: 'links.guide' },
      { to: '/questionnaire', labelKey: 'links.questionnaire' },
    ],
  },
  { id: 'same-licenses', category: 'establishment' },
  { id: 'where-procedures', category: 'establishment' },

  { id: 'why-questions', category: 'pathway' },
  { id: 'how-pathway', category: 'pathway' },
  { id: 'parallel-steps', category: 'pathway' },
  { id: 'info-changes', category: 'pathway' },

  { id: 'multiple-businesses', category: 'management', links: [{ to: '/businesses', labelKey: 'links.businesses' }] },
  { id: 'track-progress', category: 'management' },
  { id: 'renewal-reminders', category: 'management' },
];

export const FAQ_IDS = FAQ_ITEMS.map((item) => item.id);
