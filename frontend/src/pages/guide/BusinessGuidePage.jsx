import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import { GUIDE_STAGES, DEFAULT_OPEN_STAGE } from '../../data/businessGuideData';
import GuideIntro from './components/GuideIntro';
import GuideStage from './components/GuideStage';
import GuidePathwayCta from './components/GuidePathwayCta';
import './BusinessGuidePage.css';

const ALL_KEYS = GUIDE_STAGES.map((stage) => stage.key);

/* /guide — general, educational overview of establishing a business.
   It does not use the user's data and does not decide what applies to them;
   that is the personalized pathway's job (via /questionnaire). */
export default function BusinessGuidePage() {
  const { t } = useTranslation('guide');
  const [openKeys, setOpenKeys] = useState([DEFAULT_OPEN_STAGE]);
  const allOpen = openKeys.length === ALL_KEYS.length;

  const toggleStage = (key) =>
    setOpenKeys((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]));
  const toggleAll = () => setOpenKeys(allOpen ? [] : ALL_KEYS);

  return (
    <div className="guide-page">
      <GuideIntro />

      <div className="container guide-body">
        <div className="guide-column">
          <section className="guide-stages" aria-labelledby="guide-stages-title">
            <div className="guide-stages__toolbar">
              <div>
                <h2 id="guide-stages-title">{t('stages.title')}</h2>
                <p>{t('stages.hint')}</p>
              </div>
              <button type="button" className="guide-link" onClick={toggleAll}>
                {allOpen ? t('stages.collapseAll') : t('stages.expandAll')}
              </button>
            </div>

            <ol className="guide-stages__list">
              {GUIDE_STAGES.map((stage, index) => (
                <GuideStage
                  key={stage.key}
                  stage={stage}
                  number={index + 1}
                  isOpen={openKeys.includes(stage.key)}
                  onToggle={toggleStage}
                />
              ))}
            </ol>
          </section>

          <GuidePathwayCta />

          <p className="guide-disclaimer">
            <Icon name="shield" size={18} strokeWidth={2} />
            <span>{t('disclaimer')}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
