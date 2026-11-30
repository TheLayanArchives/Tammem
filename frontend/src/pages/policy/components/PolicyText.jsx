/* Renders text that may contain [[key]] placeholders.
   placeholders: { key: { text, pendingReview } } from the translation file.
   pendingReview: true  → highlighted, in [brackets], announced as pending
   pendingReview: false → shown as normal text (empty text shows nothing) */
export default function PolicyText({ text = '', placeholders = {}, pendingLabel }) {
  const parts = [];
  let last = 0;
  let match;
  const TOKEN = /\[\[([a-zA-Z0-9_]+)\]\]/g; // [[key]]
  while ((match = TOKEN.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const key = match[1];
    const item = placeholders[key];
    if (!item) {
      parts.push(`[[${key}]]`); // unknown key: leave visible so it gets noticed
    } else if (item.pendingReview) {
      parts.push(
        <mark key={`${key}-${match.index}`} className="policy-pending">
          <span className="sr-only">{pendingLabel} </span>[{item.text}]
        </mark>
      );
    } else if (item.text) {
      parts.push(item.text);
    }
    last = TOKEN.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

