import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize } from '../../../utils/localize';
import { isMandatory } from '../pathwayLogic';

/* Header + stats + progress (mandatory steps only) + "what's next", in one container. */
export default function PathwayOverview({ steps, statuses, summary, nextStep, otherAvailable, stepUrl }) {
  const { t } = useTranslation('pathway');
  const loc = useLocalize();

  let message;
  if (summary.allMandatoryDone) message = t('progress.msgDone');
  else if (summary.mandatoryDone === 0) message = t('progress.msgStart', { step: nextStep ? loc(nextStep.service.name) : '' });
  else if (summary.percent < 34) message = t('progress.msgEarly');
  else if (summary.percent < 67) message = t('progress.msgMiddle');
  else message = t('progress.msgAlmost', { count: summary.mandatoryCount - summary.mandatoryDone });

  return (
    <section className="pw-overview" aria-labelledby="pw-title">
      <div className="pw-overview__head">
        <div className="pw-overview__intro">
          <nav aria-label={t('breadcrumbAria')} className="pw-crumbs">
            <Link to="/home">{t('crumbJourney')}</Link>
            <span className="flip-ltr" aria-hidden="true"><Icon name="chevronForward" size={14} strokeWidth={2} /></span>
            <span aria-current="page">{t('crumbPathway')}</span>
          </nav>
          <h1 id="pw-title" className="pw-overview__title">{t('title')}</h1>
          <p className="pw-overview__lead">{t('lead')}</p>
        </div>
        <dl className="pw-stats">
          <div><dt>{t('stats.services')}</dt><dd>{summary.total}</dd></div>
          <div><dt>{t('stats.mandatory')}</dt><dd>{summary.mandatoryCount}</dd></div>
          <div><dt>{t('stats.optional')}</dt><dd>{summary.optionalCount}</dd></div>
        </dl>
      </div>

      <div className="pw-progress" role="region" aria-labelledby="pw-progress-title">
        <div className="pw-progress__completion">
          <h2 id="pw-progress-title">{t('progress.title')}</h2>
          <span className={`pw-progress__pct${summary.allMandatoryDone ? ' is-done' : ''}`}>
            <span className="pw-progress__num">{summary.percent}</span>
            <span className="pw-progress__sign">%</span>
          </span>
          <span className="pw-progress__count">{t('progress.count', { done: summary.mandatoryDone, total: summary.mandatoryCount })}</span>
          <span className="pw-progress__msg">{message}</span>
        </div>

        <div className="pw-progress__breakdown">
          {/* one segment per mandatory service, coloured by status — not a sequence */}
          <div
            className="pw-segments"
            role="progressbar"
            aria-label={t('progress.aria', { done: summary.mandatoryDone, total: summary.mandatoryCount })}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={summary.percent}
          >
            {steps.filter(isMandatory).map((step) => (
              <a
                key={step.id}
                href={`#step-${step.id}`}
                className={`pw-segments__seg is-${statuses[step.id]}`}
                title={`${loc(step.service.name)} — ${t(`status.${statuses[step.id]}`)}`}
                aria-label={`${loc(step.service.name)} — ${t(`status.${statuses[step.id]}`)}`}
              />
            ))}
          </div>
          <ul className="pw-legend-counts">
            {['completed', 'in_progress', 'available', 'locked'].map((key) => (
              <li key={key}>
                <span className={`pw-swatch is-${key}`} aria-hidden="true" />
                {t(`statusShort.${key}`)}
                <strong>{summary.byStatus[key]}</strong>
              </li>
            ))}
          </ul>
          {summary.optionalCount > 0 && (
            <span className="pw-progress__optional">{t('progress.optional', { done: summary.optionalDone, total: summary.optionalCount })}</span>
          )}
        </div>

        {nextStep && (
          <div className="pw-next">
            <span className="pw-next__kicker">{t('next.title')}</span>
            <div className="pw-next__body">
              <span className="pw-next__name">{loc(nextStep.service.name)}</span>
              <span className={`pw-next__state is-${statuses[nextStep.id]}`}>
                {statuses[nextStep.id] === 'in_progress' ? t('next.inProgress') : t('next.available')}
              </span>
            </div>
            <Link to={stepUrl(nextStep.id)} className="btn btn--primary pw-next__btn">
              {t('next.go')}
              <Icon name="arrowForward" size={18} strokeWidth={2} />
            </Link>
            {otherAvailable > 0 && <span className="pw-next__also">{t('next.alsoAvailable', { count: otherAvailable })}</span>}
          </div>
        )}
      </div>
    </section>
  );
}
