/* ---------------------------------------------------------
   Business Setup Guide — structure only.
   All visible text lives in src/locales/{ar,en}/guide.json
   (namespace "guide"), under stages.<key> and platforms.<key>.

   This is GENERAL educational content, not legal requirements.
   The order of the stages is for explanation only.

   Official platform addresses were checked against the
   official sites in November 2026. Only the home pages are
   linked, because deeper service pages change often.
   Regulatory review is still needed before launch.
   --------------------------------------------------------- */

export const GUIDE_PLATFORMS = {
  sbc: { url: 'https://business.sa/', domain: 'business.sa' }, // Saudi Business Center
  mc: { url: 'https://mc.gov.sa/', domain: 'mc.gov.sa' }, // Ministry of Commerce
  balady: { url: 'https://balady.gov.sa/', domain: 'balady.gov.sa' },
  qiwa: { url: 'https://qiwa.sa/', domain: 'qiwa.sa' },
  gosi: { url: 'https://www.gosi.gov.sa/', domain: 'gosi.gov.sa' },
  zatca: { url: 'https://zatca.gov.sa/', domain: 'zatca.gov.sa' },
};

/* key       → translation keys under stages.<key>
   platforms → keys of GUIDE_PLATFORMS shown as links (may be empty) */
export const GUIDE_STAGES = [
  { key: 'idea', platforms: [] },
  { key: 'registration', platforms: ['sbc', 'mc'] },
  { key: 'licenses', platforms: ['balady'] },
  { key: 'operations', platforms: ['qiwa', 'gosi', 'zatca'] },
  { key: 'after', platforms: ['balady', 'mc'] },
];

/* the stage that is open when the page first loads */
export const DEFAULT_OPEN_STAGE = 'idea';
