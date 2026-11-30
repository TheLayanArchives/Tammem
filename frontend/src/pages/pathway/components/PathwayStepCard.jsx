import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize, formatDate } from '../../../utils/localize';
import { requiredDocuments } from '../pathwayLogic';
import AuthorityBadge from './AuthorityBadge';
import StepPrerequisites from './StepPrerequisites';

/* One step on the pathway timeline. status: completed | in_progress | available | locked */
export default function PathwayStepCard({ step, number, status, stepsById, statuses, isLast, detailsUrl, onStart, onComplete, busy }) {
  const { t } = useTranslation('pathway');
  const loc = useLocalize();
  const { service, authority } = step;
  const titleId = `step-${step.id}-title`;
  const docs = requiredDocuments(step);
  const docsReady = (step.progress?.documentsReady || []).filter((code) => docs.some((d) => d.code === code)).length;
  const platformName = loc(authority.platform?.name);

  return (
    <li id={`step-${step.id}`} className={`pw-step is-${status}`}>
      <div className="pw-step__rail" aria-hidden="true">
        <span className="pw-step__dot">
          {status === 'completed' && <Icon name="check" size={22} strokeWidth={2.6} />}
          {status === 'locked' && <Icon name="lock" size={18} strokeWidth={2} />}
          {(status === 'in_progress' || status === 'available') && number}
        </span>
        {!isLast && <span className="pw-step__line" />}
      </div>

      <article className="pw-card" aria-labelledby={titleId}>
        <div className="pw-card__head">
          <AuthorityBadge authority={authority} muted={status === 'locked'} />
          <div className="pw-card__titles">
            <span className="pw-card__authority">{platformName ? `${loc(authority.name)} · ${platformName}` : loc(authority.name)}</span>
            <h3 id={titleId} className="pw-card__title">{loc(service.name)}</h3>
            <div className="pw-card__chips">
              <span className={`pw-req pw-req--${step.requirement}`}>{t(`requirement.${step.requirement}`)}</span>
              {step.reason && (
                <span className="pw-reason"><Icon name="info" size={14} strokeWidth={2} />{loc(step.reason)}</span>
              )}
            </div>
          </div>
          <span className={`pw-badge is-${status}`}>{t(`status.${status}`)}</span>
        </div>

        {status !== 'completed' && (
          <>
            <p className="pw-card__desc">{loc(service.description)}</p>

            {/* only facts that exist in the data are shown — nothing is invented */}
            {(service.processingTime || service.fee || docs.length > 0) && (
              <ul className="pw-card__meta">
                {service.processingTime && <li><Icon name="clock" size={18} />{t('meta.duration')}: <strong>{loc(service.processingTime)}</strong></li>}
                {service.fee && <li><Icon name="fileText" size={18} />{t('meta.fee')}: <strong>{loc(service.fee)}</strong></li>}
                {docs.length > 0 && <li><Icon name="fileText" size={18} />{t('meta.documents', { count: docs.length })}</li>}
              </ul>
            )}

            {step.prerequisites.length > 0 && (
              <StepPrerequisites
                ids={step.prerequisites}
                stepsById={stepsById}
                statuses={statuses}
                locked={status === 'locked'}
                compact
              />
            )}

            {status === 'in_progress' && docs.length > 0 && (
              <div className="pw-card__docs">
                <div className="pw-card__docs-top">
                  <span>{t('card.docsPrep')}</span>
                  <span className="pw-card__docs-count">{t('card.docsReady', { ready: docsReady, total: docs.length })}</span>
                </div>
                <div className="pw-card__docs-track" aria-hidden="true">
                  <div className="pw-card__docs-fill" style={{ width: `${Math.round((docsReady / docs.length) * 100)}%` }} />
                </div>
              </div>
            )}

            <div className="pw-card__actions">
              {status === 'available' && (
                <button type="button" className="btn btn--primary pw-card__btn" onClick={() => onStart(step)} disabled={busy}>
                  <Icon name="playCircle" size={18} />
                  {t('card.start')}
                </button>
              )}
              {status === 'in_progress' && (
                <button type="button" className="btn btn--primary pw-card__btn" onClick={() => onComplete(step)} disabled={busy}>
                  <Icon name="check" size={18} strokeWidth={2.4} />
                  {t('card.markDone')}
                </button>
              )}
              <Link to={detailsUrl} className="btn btn--secondary pw-card__btn">
                <Icon name="fileText" size={18} />
                {status === 'in_progress' ? t('card.continue') : t('card.details')}
              </Link>
              {status !== 'locked' && authority.platform?.url && (
                <a
                  href={authority.platform.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pw-card__platform"
                  aria-label={t('card.platformAria', { platform: platformName })}
                >
                  {platformName}
                  <Icon name="externalLink" size={16} />
                </a>
              )}
            </div>
          </>
        )}

        {status === 'completed' && (
          <div className="pw-card__done">
            <span>{t('card.doneOn', { date: formatDate(step.progress?.completedAt) })}</span>
            <Link to={detailsUrl}>{t('card.details')}</Link>
          </div>
        )}
      </article>
    </li>
  );
}
