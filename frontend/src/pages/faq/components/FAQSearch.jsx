import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';

export default function FAQSearch({ value, onChange }) {
  const { t } = useTranslation('faq');

  return (
    <div className="faq-search" role="search">
      <label htmlFor="faq-search-input" className="sr-only">
        {t('search.label')}
      </label>
      <div className="faq-search__box">
        {/* magnifier drawn inline: the shared Icon set has no "search" icon */}
        <svg className="faq-search__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          id="faq-search-input"
          type="search"
          autoComplete="off"
          placeholder={t('search.placeholder')}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && value) {
              event.preventDefault();
              onChange('');
            }
          }}
          aria-describedby="faq-results-status"
        />
        {value && (
          <button
            type="button"
            className="faq-search__clear"
            onClick={() => {
              onChange('');
              document.getElementById('faq-search-input')?.focus();
            }}
            aria-label={t('search.clear')}
          >
            <Icon name="close" size={18} strokeWidth={2.2} />
          </button>
        )}
      </div>
    </div>
  );
}
