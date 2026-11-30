/* Simple, dependency-free text matching for the FAQ search.
   Arabic-friendly: ignores diacritics and tatweel, and treats
   أ إ آ ا · ة ه · ى ي as the same letter. Case-insensitive for English. */

const DIACRITICS = /[ً-ْٰـ]/g;

export function normalizeText(value = '') {
  return String(value)
    .toLowerCase()
    .replace(DIACRITICS, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
}

export function matchesQuery(texts, query) {
  const needle = normalizeText(query.trim());
  if (!needle) return true;
  return texts.some((text) => normalizeText(text).includes(needle));
}

/** Splits text into [{ text, hit }] so matches can be wrapped in <mark>.
    Works on the normalized text but returns the ORIGINAL characters. */
export function splitMatches(text = '', query = '') {
  const needle = normalizeText(query.trim());
  if (!needle) return [{ text, hit: false }];

  // map each normalized character back to its index in the original text
  const map = [];
  let normalized = '';
  for (let i = 0; i < text.length; i += 1) {
    const n = normalizeText(text[i]);
    for (let j = 0; j < n.length; j += 1) {
      map.push(i);
      normalized += n[j];
    }
  }

  const parts = [];
  let cursor = 0; // index in the original text
  let from = 0; // index in the normalized text
  let at = normalized.indexOf(needle, from);
  while (at !== -1) {
    const start = map[at];
    const end = map[at + needle.length - 1] + 1;
    if (start > cursor) parts.push({ text: text.slice(cursor, start), hit: false });
    parts.push({ text: text.slice(start, end), hit: true });
    cursor = end;
    from = at + needle.length;
    at = normalized.indexOf(needle, from);
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), hit: false });
  return parts;
}
