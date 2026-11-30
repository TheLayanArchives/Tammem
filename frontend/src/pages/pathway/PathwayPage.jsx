import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import { getPathway, startStep, confirmStepCompletion, isNotConnected, isNotFound } from '../../services/establishmentService';
import { deriveStepStatuses, pickNextStep, summarizePathway } from './pathwayLogic';
import PathwayOverview from './components/PathwayOverview';
import PathwayStepCard from './components/PathwayStepCard';
import PathwayAside from './components/PathwayAside';
import SampleDataNotice from './components/SampleDataNotice';
import '../../styles/direction.css';
import './PathwayPage.css';

const FILTERS = ['all', 'available', 'in_progress', 'completed', 'locked'];

/* /businesses/:id/pathway */
export default function PathwayPage() {
  const { t } = useTranslation('pathway');
  const { id: businessId } = useParams();
  const [searchParams] = useSearchParams();
  const demo = searchParams.get('demo');

  const [load, setLoad] = useState({ status: 'loading', pathway: null, key: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState('all');
  const [notice, setNotice] = useState(null); // { tone, key } — translated when shown
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let ignore = false;
    getPathway({ businessId, demo })
      .then((pathway) => !ignore && setLoad({ status: 'ready', pathway }))
      .catch((error) => !ignore && setLoad({ status: isNotFound(error) ? 'notFound' : 'error', pathway: null }));
    return () => {
      ignore = true;
    };
  }, [businessId, demo, reloadKey]);

  const demoQuery = demo === 'sample' ? '?demo=sample' : '';
  const stepUrl = (stepId) => `/businesses/${businessId}/pathway/steps/${stepId}${demoQuery}`;

  /* progress changes go to the backend; for now they report "not connected" */
  async function runAction(action, step) {
    setBusy(true);
    setNotice(null);
    try {
      await action({ businessId, stepId: step.id, demo });
      setReloadKey((k) => k + 1); // later: reload the pathway with the new statuses
    } catch (error) {
      setNotice(isNotConnected(error) ? { tone: 'info', key: 'actions.notConnected' } : { tone: 'error', key: 'actions.failed' });
    } finally {
      setBusy(false);
    }
  }

  if (load.status === 'loading') return <PageShell><LoadingState /></PageShell>;

  if (load.status !== 'ready') {
    return (
      <PageShell>
        <div className="pw-state" role="alert">
          <span className="pw-state__icon pw-state__icon--error" aria-hidden="true"><Icon name="alertTriangle" size={32} /></span>
          <h1>{load.status === 'notFound' ? t('states.notFoundTitle') : t('states.errorTitle')}</h1>
          <p>{load.status === 'notFound' ? t('states.notFoundText') : t('states.errorText')}</p>
          {load.status === 'error' && (
            <button type="button" className="btn btn--primary pw-btn-lg" onClick={() => { setLoad({ status: 'loading', pathway: null }); setReloadKey((k) => k + 1); }}>
              {t('states.retry')}
            </button>
          )}
        </div>
      </PageShell>
    );
  }

  const { pathway } = load;
  const steps = pathway.steps;
  const statuses = deriveStepStatuses(steps);
  const stepsById = Object.fromEntries(steps.map((s) => [s.id, s]));
  const summary = summarizePathway(steps, statuses);
  const nextStep = pickNextStep(steps, statuses);
  const otherAvailable = steps.filter((s) => statuses[s.id] === 'available' && s !== nextStep).length;
  const counts = Object.fromEntries(FILTERS.map((f) => [f, f === 'all' ? steps.length : steps.filter((s) => statuses[s.id] === f).length]));
  const visible = steps.filter((s) => filter === 'all' || statuses[s.id] === filter);

  return (
    <PageShell>
      {pathway.isSample && <SampleDataNotice title={t('sample.title')} text={t('sample.text')} />}

      <PathwayOverview
        steps={steps}
        statuses={statuses}
        summary={summary}
        nextStep={nextStep}
        otherAvailable={otherAvailable}
        stepUrl={stepUrl}
      />

      <div aria-live="polite">
        {notice && (
          <div className={`pw-toast pw-toast--${notice.tone}`} role="status">
            <Icon name={notice.tone === 'error' ? 'alertTriangle' : 'info'} size={20} />
            {t(notice.key)}
          </div>
        )}
      </div>

      {summary.allMandatoryDone && (
        <section className="pw-complete" role="status">
          <span className="pw-complete__shape" aria-hidden="true" />
          <div className="pw-complete__text">
            <span className="pw-complete__icon" aria-hidden="true"><Icon name="check" size={30} strokeWidth={2.6} /></span>
            <div>
              <h2>{t('complete.title')}</h2>
              <p>{t('complete.text')}</p>
            </div>
          </div>
          <Link to={`/businesses/${businessId}/dashboard`} className="btn btn--white pw-btn-lg">
            {t('complete.cta')}
            <Icon name="arrowForward" size={20} strokeWidth={2} />
          </Link>
        </section>
      )}

      <div className="pw-layout">
        <section className="pw-main" aria-labelledby="pw-list-title">
          <div className="pw-main__head">
            <h2 id="pw-list-title">{t('list.title')}</h2>
            <div className="pw-tabs" role="group" aria-label={t('list.filterAria')}>
              {FILTERS.map((f) => (
                <button key={f} type="button" className={`pw-tab${filter === f ? ' is-active' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {t(`filters.${f}`)}
                  <span className="pw-tab__count">{counts[f]}</span>
                </button>
              ))}
            </div>
          </div>

          {steps.length === 0 && (
            <div className="pw-state pw-state--empty">
              <span className="pw-state__icon" aria-hidden="true"><Icon name="clipboardCheck" size={32} /></span>
              <h3>{t('states.emptyTitle')}</h3>
              <p>{t('states.emptyText')}</p>
              <Link to={`/questionnaire?business=${businessId}`} className="btn btn--primary pw-btn-lg">{t('states.reviewAnswers')}</Link>
            </div>
          )}

          {steps.length > 0 && visible.length === 0 && <div className="pw-filter-empty">{t('list.filterEmpty')}</div>}

          <ol className="pw-steps">
            {visible.map((step, i) => (
              <PathwayStepCard
                key={step.id}
                step={step}
                number={steps.indexOf(step) + 1}
                status={statuses[step.id]}
                statuses={statuses}
                stepsById={stepsById}
                isLast={i === visible.length - 1}
                detailsUrl={stepUrl(step.id)}
                onStart={(s) => runAction(startStep, s)}
                onComplete={(s) => runAction(confirmStepCompletion, s)}
                busy={busy}
              />
            ))}
          </ol>

          <p className="pw-disclaimer">
            <Icon name="info" size={20} />
            {t('list.disclaimer')}
          </p>
        </section>

        <PathwayAside business={pathway.business} businessId={businessId} />
      </div>
    </PageShell>
  );
}

function PageShell({ children }) {
  return (
    <div className="pw-page">
      <div className="pw-container">{children}</div>
    </div>
  );
}

function LoadingState() {
  const { t } = useTranslation('pathway');
  return (
    <div className="pw-loading" role="status" aria-label={t('states.loading')}>
      <div className="skeleton" style={{ height: 220, borderRadius: 24 }} />
      {[0, 1, 2].map((i) => (
        <div key={i} className="pw-loading__row">
          <div className="skeleton" style={{ width: 44, height: 44, borderRadius: 999 }} />
          <div className="skeleton" style={{ flex: 1, height: 140, borderRadius: 22 }} />
        </div>
      ))}
    </div>
  );
}
