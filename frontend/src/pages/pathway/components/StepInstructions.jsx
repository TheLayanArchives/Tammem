import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize } from '../../../utils/localize';

/* Numbered instructions (content comes from GovernmentService in Django). */
export default function StepInstructions({ instructions, platform }) {
  const { t } = useTranslation('pathway');
  const loc = useLocalize();
  const platformName = loc(platform?.name);

  return (
    <section className="sd-panel" aria-labelledby="sd-ins-title">
      <div className="sd-panel__head">
        <span className="sd-panel__icon sd-panel__icon--purple" aria-hidden="true"><Icon name="clipboardList" size={20} /></span>
        <div>
          <h2 id="sd-ins-title">{t('details.instructionsTitle')}</h2>
          <span>{platformName ? t('details.instructionsSub', { platform: platformName }) : t('details.instructionsSubGeneric')}</span>
        </div>
      </div>

      {instructions.length === 0 ? (
        <p className="sd-panel__empty">{t('details.noInstructions')}</p>
      ) : (
        <ol className="sd-steps">
          {instructions.map((item, i) => (
            <li key={i}>
              <div className="sd-steps__rail" aria-hidden="true">
                <span className="sd-steps__num">{i + 1}</span>
                {i < instructions.length - 1 && <span className="sd-steps__line" />}
              </div>
              <div className="sd-steps__body">
                <h3>{loc(item.title)}</h3>
                <p>{loc(item.body)}</p>
                {item.tip && <p className="sd-steps__tip"><Icon name="lightbulb" size={18} />{loc(item.tip)}</p>}
                {item.linkToPlatform && platform?.url && (
                  <a href={platform.url} target="_blank" rel="noopener noreferrer" className="sd-steps__link">
                    {t('details.openPlatform', { platform: platformName })}
                    <Icon name="externalLink" size={16} />
                  </a>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
