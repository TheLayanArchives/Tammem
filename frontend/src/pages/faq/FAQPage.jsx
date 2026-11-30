import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import { FAQ_CATEGORIES, FAQ_ITEMS, FAQ_IDS } from '../../data/faqData';
import { matchesQuery } from './faqSearch';
import FAQSearch from './components/FAQSearch';
import FAQCategories from './components/FAQCategories';
import FAQAccordion from './components/FAQAccordion';
import './FAQPage.css';

const DEFAULT_OPEN = ['is-official'];

function idFromHash(hash) {
  const id = decodeURIComponent((hash || '').replace(/^#/, ''));
  return FAQ_IDS.includes(id) ? id : null;
}

/* One FAQ page used by two routes:
     /faq  → inside PublicLayout (visitors)
     /help → inside AppLayout (signed-in users)
   It has no header/footer of its own.

   A valid hash (#change-mobile) opens that question and scrolls to it.
   If the current search or category would hide it, they are reset so it is visible. */
export default function FAQPage() {
  const { t, i18n } = useTranslation('faq');
  const location = useLocation();
  const hashId = idFromHash(location.hash);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [openIds, setOpenIds] = useState(() => (hashId ? [hashId] : DEFAULT_OPEN));
  // key + hash: typing a new #hash in the address bar keeps the same key in some cases
  const navId = `${location.key}${location.hash}`;
  const [handledNav, setHandledNav] = useState(navId);

  // search text belongs to one language: start a fresh search after switching
  const language = i18n.resolvedLanguage;
  const [searchLanguage, setSearchLanguage] = useState(language);
  if (searchLanguage !== language) {
    setSearchLanguage(language);
    setQuery('');
  }

  const textOf = (item) => [t(`questions.${item.id}.q`), t(`questions.${item.id}.a`)];

  // a new navigation with a hash (e.g. clicking a link to #change-mobile while already here):
  // adjust state during render — React's recommended pattern instead of setState in an effect
  if (handledNav !== navId) {
    setHandledNav(navId);
    if (hashId) {
      const target = FAQ_ITEMS.find((item) => item.id === hashId);
      if (category !== 'all' && category !== target.category) setCategory('all');
      if (query && !matchesQuery(textOf(target), query)) setQuery('');
      setOpenIds((ids) => (ids.includes(hashId) ? ids : [...ids, hashId]));
    }
  }

  // scroll the linked question into view (no state changes here)
  useEffect(() => {
    if (!hashId) return;
    const frame = requestAnimationFrame(() => {
      const element = document.getElementById(hashId);
      if (!element) return;
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      element.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      document.getElementById(`faq-btn-${hashId}`)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [hashId, navId]);

  const searched = FAQ_ITEMS.filter((item) => matchesQuery(textOf(item), query));
  const visible = searched.filter((item) => category === 'all' || item.category === category);

  const counts = { all: searched.length };
  FAQ_CATEGORIES.forEach((key) => {
    counts[key] = searched.filter((item) => item.category === key).length;
  });

  const trimmed = query.trim();
  const grouped = !trimmed && category === 'all';
  const groups = grouped
    ? FAQ_CATEGORIES.map((key) => ({
        key,
        title: t(`categories.${key}`),
        showTitle: true,
        items: visible.filter((item) => item.category === key),
      })).filter((group) => group.items.length > 0)
    : visible.length > 0
      ? [{ key: 'results', title: t(`categories.${category}`), showTitle: false, items: visible }]
      : [];

  let status;
  if (trimmed && category !== 'all')
    status = t('status.searchCategory', { count: visible.length, query: trimmed, category: t(`categories.${category}`) });
  else if (trimmed) status = t('status.search', { count: visible.length, query: trimmed });
  else if (category === 'all') status = t('status.all', { count: visible.length });
  else status = t('status.category', { count: visible.length, category: t(`categories.${category}`) });

  const toggle = (id) => setOpenIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <div className="faq-page">
      <section className="faq-header" aria-labelledby="faq-title">
        <div className="container faq-header__inner">
          <h1 id="faq-title">{t('header.title')}</h1>
          <p>{t('header.subtitle')}</p>
        </div>
      </section>

      <div className="container faq-body">
        <FAQSearch value={query} onChange={setQuery} />
        <FAQCategories active={category} counts={counts} onChange={setCategory} />

        <p id="faq-results-status" className="faq-status" role="status" aria-live="polite">
          {status}
        </p>

        {visible.length === 0 ? (
          <div className="faq-empty">
            <span className="faq-empty__icon" aria-hidden="true">
              <Icon name="info" size={26} />
            </span>
            <h2>{t('empty.title')}</h2>
            <p>
              {category === 'all'
                ? t('empty.textAll', { query: trimmed })
                : t('empty.textCategory', { query: trimmed, category: t(`categories.${category}`) })}
            </p>
            <div className="faq-empty__actions">
              <button type="button" className="faq-link-btn" onClick={() => setQuery('')}>
                {t('empty.clear')}
              </button>
              {category !== 'all' && (
                <button type="button" className="faq-link-btn" onClick={() => setCategory('all')}>
                  {t('empty.allCategories')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <FAQAccordion
            groups={groups}
            openIds={openIds}
            onToggle={toggle}
            query={trimmed}
            showCategory={!!trimmed && category === 'all'}
          />
        )}

        <div className="faq-help">
          <div className="faq-help__text">
            <h2>{t('help.title')}</h2>
            <p>{t('help.text')}</p>
          </div>
          <Link to="/guide" className="btn btn--secondary faq-help__cta">
            {t('help.cta')}
            <Icon name="arrowForward" size={16} strokeWidth={2.2} />
          </Link>
        </div>
      </div>
    </div>
  );
}
