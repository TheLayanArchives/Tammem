import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize } from '../../../utils/localize';
import { requiredDocuments } from '../pathwayLogic';
import AuthorityBadge from './AuthorityBadge';
import StepPrerequisites from './StepPrerequisites';

/* Navy header of Step Details: authority, title, status, spec strip, prerequisites + unlocks. */
export default function StepHeader({ step, number, status, stepsById, statuses, dependents, onStart, busy }) {
  const { t } = useTranslation('pathway');
  const loc = useLocalize();
  const { service, authority } = step;
  const platformName = loc(authority.platform?.name);
  const authorityLine = platformName ? `${loc(authority.name)} · ${platformName}` : loc(authority.name);
  const docs = service.documents || [];
  const reqCount = requiredDocuments(step).length;

  // spec strip: only facts present in the data (no invented durations or fees)
  const specs = [
    { key: 'authority', icon: 'landmark', value: loc(authority.name) },
    service.processingTime && { key: 'duration', icon: 'clock', value: loc(service.processingTime) },
    service.fee && { key: 'fee', icon: 'fileText', value: loc(service.fee) },
    docs.length > 0 && { key: 'documents', icon: 'clipboardCheck', value: t('details.docsSpec', { required: reqCount, conditional: docs.length - reqCount }) },
  ].filter(Boolean);

  return (
    <section className="sd-header" aria-labelledby="sd-title">
      <span className="sd-header__shape sd-header__shape--a" aria-hidden="true" />
      <span className="sd-header__shape sd-header__shape--b" aria-hidden="true" />

      <div className="sd-header__top">
        <div className="sd-header__identity">
          <AuthorityBadge authority={authority} size="lg" />
          <div className="sd-header__titles">
            <span className="sd-header__authority">{authorityLine}</span>
            <h1 id="sd-title" className="sd-header__title">{loc(service.name)}</h1>
            <div className="sd-header__chips">
              <span className={`sd-chip sd-chip--status is-${status}`}>{t(`status.${status}`)}</span>
              <span className="sd-chip sd-chip--req">{t(`requirement.${step.requirement}`)}</span>
              <span className="sd-header__position">{t('details.position', { number })}</span>
            </div>
          </div>
        </div>
        <div className="sd-header__actions">
          {status === 'available' && (
            <button type="button" className="btn btn--ghost-dark sd-btn" onClick={onStart} disabled={busy}>{t('card.start')}</button>
          )}
          {status !== 'locked' && authority.platform?.url && (
            <a className="btn btn--white sd-btn" href={authority.platform.url} target="_blank" rel="noopener noreferrer" aria-label={t('card.platformAria', { platform: platformName })}>
              {t('details.openPlatform', { platform: platformName })}
              <Icon name="externalLink" size={18} />
            </a>
          )}
        </div>
      </div>

      <p className="sd-header__desc">{loc(service.description)}</p>
      {step.reason && (
        <p className="sd-header__reason"><Icon name="info" size={18} strokeWidth={2} />{t('details.whyApplies')}: {loc(step.reason)}</p>
      )}

      <dl className="sd-specs">
        {specs.map((spec) => (
          <div key={spec.key}>
            <dt><Icon name={spec.icon} size={18} />{t(`details.spec.${spec.key}`)}</dt>
            <dd>{spec.value}</dd>
          </div>
        ))}
      </dl>

      {(step.prerequisites.length > 0 || dependents.length > 0) && (
        <div className="sd-deps">
          {step.prerequisites.length > 0 && (
            <StepPrerequisites ids={step.prerequisites} stepsById={stepsById} statuses={statuses} locked={status === 'locked'} />
          )}
          {dependents.length > 0 && (
            <div className="sd-unlocks">
              <span className="sd-unlocks__title">{t('details.unlocks')}</span>
              {dependents.map((dep) => {
                const others = dep.prerequisites.filter((id) => id !== step.id && statuses[id] !== 'completed');
                return (
                  <span key={dep.id} className="sd-unlocks__item">
                    <Icon name="unlock" size={14} />
                    {loc(dep.service.name)}
                    {others.length > 0 && (
                      <span className="sd-unlocks__note">
                        · {t('details.alsoNeeds', { names: others.map((id) => loc(stepsById[id].service.shortName)).join('، ') })}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
