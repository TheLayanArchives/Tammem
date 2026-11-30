import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { GUIDE_PLATFORMS } from '../../../data/businessGuideData';
import './GuideStage.css';

/* One expandable stage card.
   The header is a real <button> (keyboard + screen-reader friendly);
   the panel is only rendered while the stage is open. */
export default function GuideStage({ stage, number, isOpen, onToggle }) {
  const { t } = useTranslation('guide');
  const base = `stages.${stage.key}`;
  const buttonId = `guide-stage-btn-${stage.key}`;
  const panelId = `guide-stage-panel-${stage.key}`;

  const points = t(`${base}.points`, { returnObjects: true });
  const pointList = Array.isArray(points) ? points : [];
  const platforms = stage.platforms.filter((key) => GUIDE_PLATFORMS[key]);

  return (
    <li id={`stage-${stage.key}`} className={`guide-stage${isOpen ? ' is-open' : ''}`}>
      <h3 className="guide-stage__heading">
        <button
          id={buttonId}
          type="button"
          className="guide-stage__toggle"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => onToggle(stage.key)}
        >
          <span className="guide-stage__num" aria-hidden="true">{number}</span>
          <span className="guide-stage__titles">
            <span className="guide-stage__kicker">{t('stages.kicker', { number })}</span>
            <span className="guide-stage__title">{t(`${base}.title`)}</span>
            <span className="guide-stage__summary">{t(`${base}.summary`)}</span>
          </span>
          <span className="guide-stage__chevron" aria-hidden="true">
            <Icon name="chevronDown" size={18} strokeWidth={2.2} />
          </span>
        </button>
      </h3>

      {isOpen && (
        <div id={panelId} role="region" aria-labelledby={buttonId} className="guide-stage__panel">
          <div className="guide-stage__group">
            <span className="guide-stage__label">{t('stages.considerTitle')}</span>
            <ul className="guide-stage__points">
              {pointList.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>

          {platforms.length > 0 && (
            <div className="guide-stage__group">
              <span className="guide-stage__label">{t('stages.platformsTitle')}</span>
              <div className="guide-stage__platforms">
                {platforms.map((key) => {
                  const name = t(`platforms.${key}`);
                  return (
                    <a
                      key={key}
                      className="guide-platform"
                      href={GUIDE_PLATFORMS[key].url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t('stages.platformAria', { name })}
                    >
                      {name}
                      <span className="guide-platform__domain" dir="ltr">{GUIDE_PLATFORMS[key].domain}</span>
                      <Icon name="externalLink" size={14} strokeWidth={2} />
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          <p className="guide-stage__note">
            <Icon name="info" size={18} strokeWidth={2} />
            <span>{t(`${base}.note`)}</span>
          </p>
        </div>
      )}
    </li>
  );
}
