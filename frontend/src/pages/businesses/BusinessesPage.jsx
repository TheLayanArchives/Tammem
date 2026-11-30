import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import { fetchBusinesses } from '../../services/businessService';
import BusinessCard from './BusinessCard';
import './BusinessesPage.css';

const FILTERS = ['all', 'draft', 'in_progress', 'established'];
const KNOWN_STATUSES = ['draft', 'in_progress', 'established'];

/* /businesses — lists the signed-in user's businesses.
   Test states: ?demo=empty | error | loading | single */
export default function BusinessesPage() {
  const { t } = useTranslation('businesses');
  const [searchParams] = useSearchParams();
  const demo = searchParams.get('demo');

  // `demo` + `attempt` identify which request a result belongs to,
  // so "loading" is derived instead of set inside the effect
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ requestKey: null, businesses: [], error: false });
  const [filter, setFilter] = useState('all');
  const requestKey = `${demo ?? ''}#${attempt}`;

  useEffect(() => {
    let ignore = false;
    fetchBusinesses(demo)
      .then((list) => {
        // ignore anything that isn't a valid business (defensive against bad data)
        const businesses = Array.isArray(list) ? list.filter((b) => b && b.id != null && KNOWN_STATUSES.includes(b.status)) : [];
        if (!ignore) setResult({ requestKey, businesses, error: false });
      })
      .catch(() => {
        if (!ignore) setResult({ requestKey, businesses: [], error: true });
      });
    return () => {
      ignore = true;
    };
  }, [demo, requestKey]);

  const isLoading = result.requestKey !== requestKey;
  const hasError = !isLoading && result.error;
  const businesses = isLoading ? [] : result.businesses;
  const ready = !isLoading && !hasError;

  const countOf = (key) => (key === 'all' ? businesses.length : businesses.filter((b) => b.status === key).length);
  const visible = businesses.filter((b) => filter === 'all' || b.status === filter);

  return (
    <div className="businesses-page">
      {/* compact purple header — no illustration */}
      <section className="businesses-header" aria-labelledby="businesses-title">
        <div className="container businesses-header__inner">
          <nav aria-label={t('header.breadcrumbAria')} className="businesses-header__crumbs">
            <Link to="/home">{t('header.crumbHome')}</Link>
            <span className="businesses-header__sep" aria-hidden="true">
              <Icon name="arrowForward" size={14} strokeWidth={2} />
            </span>
            <span aria-current="page">{t('header.title')}</span>
          </nav>
          <h1 id="businesses-title" className="businesses-header__title">{t('header.title')}</h1>
          <p className="businesses-header__subtitle">{t('header.subtitle')}</p>
        </div>
      </section>

      <div className="container businesses-body">
        <div className="businesses-toolbar">
          <div className="businesses-toolbar__heading">
            <h2>{t('list.title')}</h2>
            {ready && (
              <span className="businesses-toolbar__count" aria-live="polite">
                {t('list.count', { count: businesses.length })}
              </span>
            )}
          </div>

          <div className="businesses-filters" role="group" aria-label={t('filters.aria')}>
            {FILTERS.map((key) => (
              <button
                key={key}
                type="button"
                className={`businesses-filter${filter === key ? ' is-active' : ''}`}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                disabled={!ready || businesses.length === 0}
              >
                {t(`filters.${key}`)}
                <span className="businesses-filter__count">{ready ? countOf(key) : 0}</span>
              </button>
            ))}
          </div>
        </div>

        {isLoading && (
          <div className="businesses-grid" role="status" aria-label={t('states.loading')}>
            {[0, 1].map((i) => (
              <div key={i} className="businesses-skeleton">
                <div className="skeleton" style={{ width: '55%', height: 22 }} />
                <div className="skeleton" style={{ width: '35%', height: 14 }} />
                <div className="skeleton" style={{ height: 10 }} />
                <div className="skeleton" style={{ width: '40%', height: 46, borderRadius: 12 }} />
              </div>
            ))}
          </div>
        )}

        {hasError && (
          <div className="businesses-state" role="alert">
            <span className="businesses-state__icon businesses-state__icon--error" aria-hidden="true">
              <Icon name="alertCircle" size={30} />
            </span>
            <h3>{t('states.errorTitle')}</h3>
            <p>{t('states.errorText')}</p>
            <button type="button" className="btn btn--primary" onClick={() => setAttempt((n) => n + 1)}>
              <Icon name="refresh" size={18} />
              {t('states.retry')}
            </button>
          </div>
        )}

        {ready && businesses.length === 0 && (
          <div className="businesses-state businesses-state--empty">
            <span className="businesses-state__icon" aria-hidden="true">
              <Icon name="briefcase" size={30} />
            </span>
            <h3>{t('states.emptyTitle')}</h3>
            <p>{t('states.emptyText')}</p>
            <Link to="/home" className="btn btn--secondary">
              {t('states.backHome')}
            </Link>
          </div>
        )}

        {ready && businesses.length > 0 && visible.length === 0 && (
          <div className="businesses-state businesses-state--filtered">
            <p>{t('states.filterEmpty')}</p>
            <button type="button" className="businesses-link" onClick={() => setFilter('all')}>
              {t('states.showAll')}
            </button>
          </div>
        )}

        {ready && visible.length > 0 && (
          <>
            <ul className="businesses-grid">
              {visible.map((business) => (
                <BusinessCard key={business.id} business={business} />
              ))}
            </ul>
            <p className="businesses-demo-note">{t('list.demoNote')}</p>
          </>
        )}
      </div>
    </div>
  );
}
