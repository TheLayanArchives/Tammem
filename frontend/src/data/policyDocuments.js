/* The two legal documents. Their TEXT lives in translation files:
     src/locales/{ar,en}/privacy.json  → Privacy Policy
     src/locales/{ar,en}/terms.json    → Terms & Conditions
   (shared page labels are in policy.json)

   To finalize a document after review — no React changes needed:
     1. Edit placeholders.<key>.text in BOTH languages and set "pendingReview": false.
     2. Set meta.lastUpdated.text to the confirmed date and "pendingReview": false.
     3. Set meta.draft to false once nothing is pending.
   [[key]] inside any text inserts placeholders.<key>. */

export const POLICY_DOCUMENTS = {
  privacy: { namespace: 'privacy', path: '/privacy', related: 'terms' },
  terms: { namespace: 'terms', path: '/terms', related: 'privacy' },
};
