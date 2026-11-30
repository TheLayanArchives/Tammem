import { useTranslation } from 'react-i18next';

/* Data from Django will carry both languages, e.g. { ar: '…', en: '…' }
   (like name_ar / name_en columns). This picks the current language,
   falling back to Arabic, so components never hardcode content.

   const loc = useLocalize();
   loc(service.name)  → "إصدار السجل التجاري" or "Issue commercial registration" */
export function localize(value, language = 'ar') {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  return value[language] ?? value.ar ?? '';
}

export function useLocalize() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage || 'ar';
  return (value) => localize(value, language);
}

/* "2026-10-12" → "12-10-2026" (the date format used across Tammem's designs) */
export function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return d && m && y ? `${d}-${m}-${y}` : iso;
}
