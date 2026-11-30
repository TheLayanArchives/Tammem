import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import { useLocalize } from '../../utils/localize';
import { getPathwayStep, startStep, confirmStepCompletion, isNotConnected, isNotFound } from '../../services/establishmentService';
import { deriveStepStatuses, getDependents, requiredDocuments } from './pathwayLogic';
import StepHeader from './components/StepHeader';
import StepInstructions from './components/StepInstructions';
import DocumentChecklist from './components/DocumentChecklist';
import StepTips from './components/StepTips';
import StepCompletion from './components/StepCompletion';
import SampleDataNotice from './components/SampleDataNotice';
import '../../styles/direction.css';
import './PathwayPage.css';
import './StepDetailsPage.css';

/* /businesses/:id/pathway/steps/:stepId */
export default function StepDetailsPage() {
  const { t } = useTranslation('pathway');
  const loc = useLocalize();
  const { id: businessId, stepId } = useParams();
  const [searchParams] = useSearchParams();
  const demo = searchParams.get('demo');
  const pathwayUrl = `/businesses/${businessId}/pathway${demo === 'sample' ? '?demo=sample' : ''}`;

  const [load, setLoad] = useState({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [ready, setReady] = useState([]); // document codes ticked on this page
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let ignore = false;
    getPathwayStep({ businessId, stepId, demo })
      .then(({ pathway, step }) => {
        if (ignore) return;
        setReady(step.progress?.documentsReady || []);
        setLoad({ status: 'ready', pathway, step });
      })
      .catch((error) => !ignore && setLoad({ status: isNotFound(error) ? 'notFound' : 'error' }));
    return () => {
      ignore = true;
    };
  }, [businessId, stepId, demo, reloadKey]);

  const contextBar = (title) => (
    <div className="sd-context">
      <div className="sd-context__inner">
        <nav aria-label={t('breadcrumbAria')} className="sd-context__crumbs">
          <Link to="/home">{t('crumbJourney')}</Link>
          <span aria-hidden="true">/</span>
          <Link to={pathwayUrl}>{t('crumbPathway')}</Link>
          {title && <><span aria-hidden="true">/</span><span aria-current="page">{title}</span></>}
        </nav>
        <Link to={pathwayUrl} className="sd-context__back">
          <span className="flip-back" aria-hidden="true"><Icon name="arrowForward" size={18} strokeWidth={2} /></span>
          {t('details.backToPathway')}
        </Link>
      </div>
    </div>
  );

  if (load.status !== 'ready') {
    return (
      <div className="sd-page">
        {contextBar(null)}
        <div className="sd-container">
          {load.status === 'loading' ? (
            <div className="sd-loading" role="status" aria-label={t('states.loading')}>
              <div className="skeleton" style={{ height: 260, borderRadius: 26 }} />
              <div className="sd-loading__cols">
                <div className="skeleton" style={{ height: 420, borderRadius: 16 }} />
                <div className="skeleton" style={{ height: 420, borderRadius: 16 }} />
              </div>
            </div>
          ) : (
            <div className="pw-state" role="alert">
              <span className="pw-state__icon pw-state__icon--error" aria-hidden="true"><Icon name="alertTriangle" size={32} /></span>
              <h1>{load.status === 'notFound' ? t('states.stepNotFoundTitle') : t('states.stepErrorTitle')}</h1>
              <p>{load.status === 'notFound' ? t('states.stepNotFoundText') : t('states.errorText')}</p>
              <div className="sd-state-actions">
                {load.status === 'error' && (
                  <button type="button" className="btn btn--primary pw-btn-lg" onClick={() => { setLoad({ status: 'loading' }); setReloadKey((k) => k + 1); }}>{t('states.retry')}</button>
                )}
                <Link to={pathwayUrl} className="btn btn--secondary pw-btn-lg">{t('details.backToPathway')}</Link>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const { pathway, step } = load;
  const statuses = deriveStepStatuses(pathway.steps);
  const status = statuses[step.id];
  const stepsById = Object.fromEntries(pathway.steps.map((s) => [s.id, s]));
  const dependents = getDependents(pathway.steps, step.id);
  const docsRequired = requiredDocuments(step).length;
  const docsReady = requiredDocuments(step).filter((d) => ready.includes(d.code)).length;

  async function handleStart() {
    setBusy(true);
    setNotice(null);
    try {
      await startStep({ businessId, stepId: step.id, demo });
      setReloadKey((k) => k + 1);
    } catch (error) {
      setNotice(isNotConnected(error) ? 'actions.notConnected' : 'actions.failed'); // a key, translated when shown
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sd-page">
      {contextBar(loc(step.service.name))}
      <div className="sd-container">
        {(pathway.isSample || step.service.source?.isSample) && <SampleDataNotice title={t('sample.title')} text={t('sample.stepText')} />}

        <StepHeader
          step={step}
          number={pathway.steps.indexOf(step) + 1}
          status={status}
          stepsById={stepsById}
          statuses={statuses}
          dependents={dependents}
          onStart={handleStart}
          busy={busy}
        />

        {notice && <div className="pw-toast pw-toast--info" role="status"><Icon name="info" size={20} />{t(notice)}</div>}

        {status === 'locked' && (
          <div className="sd-locked" role="status">
            <span className="sd-locked__icon" aria-hidden="true"><Icon name="lock" size={20} /></span>
            <div>
              <strong>{t('details.lockedTitle')}</strong>
              <span>{t('details.lockedText')}</span>
            </div>
          </div>
        )}

        <div className="sd-columns">
          <StepInstructions instructions={step.service.instructions || []} platform={step.authority.platform} />
          <DocumentChecklist
            documents={step.service.documents || []}
            ready={ready}
            onToggle={(code) => setReady((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]))}
            disabled={status === 'completed'}
            platformName={loc(step.authority.platform?.name)}
            stepsById={stepsById}
            statuses={statuses}
          />
        </div>

        <StepTips tips={step.service.tips || []} />

        <StepCompletion
          step={step}
          status={status}
          docsReady={docsReady}
          docsRequired={docsRequired}
          pathwayUrl={pathwayUrl}
          dependents={dependents}
          onConfirm={(values) => confirmStepCompletion({ businessId, stepId: step.id, ...values, demo })}
        />

        <p className="sd-source">
          <strong>{t('details.sourceLabel')}</strong>
          <span>{step.service.source?.isSample ? t('details.sourceSample') : t('details.sourceOfficial')}</span>
        </p>
      </div>
    </div>
  );
}
