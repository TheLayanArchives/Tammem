import { useTranslation } from 'react-i18next';
import { FAQ_CATEGORIES } from '../../../data/faqData';

/* "All" + the five categories. Counts reflect the current search. */
export default function FAQCategories({ active, counts, onChange }) {
  const { t } = useTranslation('faq');

  return (
    <div className="faq-categories" role="group" aria-label={t('categories.aria')}>
      {['all', ...FAQ_CATEGORIES].map((key) => {
        const isActive = key === active;
        return (
          <button
            key={key}
            type="button"
            className={`faq-chip${isActive ? ' is-active' : ''}`}
            aria-pressed={isActive}
            onClick={() => onChange(key)}
          >
            {t(`categories.${key}`)}
            <span className="faq-chip__count">{counts[key] ?? 0}</span>
          </button>
        );
      })}
    </div>
  );
}
