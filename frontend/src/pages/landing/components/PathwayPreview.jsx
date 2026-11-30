
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';

/* Illustrative pathway card in the hero (sample content, not real data).
   Text comes from landing.json → "preview"; how each step LOOKS is set here by its id. */
const STEP_LOOK = {
  cr: { state: 'done', marker: { icon: 'check' } },
  license: { state: 'current', marker: { number: 3 } },
  qiwa: { state: 'available', marker: { number: 4 } },
  civil: { state: 'locked', marker: { icon: 'lock' } },
};

// Colours of the 6-segment progress bar in the card header.
const SEGMENTS = ['done', 'done', 'current', 'available', 'todo', 'todo'];

export default function PathwayPreview() {
  const { t } = useTranslation('landing');
  const steps = t('preview.steps', { returnObjects: true });

  return (
    <div className="lp-preview" role="img" aria-label={t('preview.ariaLabel')}>
      <div className="lp-preview__card" aria-hidden="true">
        <div className="lp-preview__head">
          <div className="lp-preview__head-text">
            <span className="lp-preview__label">{t('preview.label')}</span>
            <span className="lp-preview__business">{t('preview.business')}</span>
          </div>

          <div className="lp-preview__progress">
            <span>{t('preview.progress')}</span>
            <div className="lp-preview__segments">
              {SEGMENTS.map((kind, i) => (
                <span
                  key={i}
                  className={`lp-preview__seg lp-preview__seg--${kind}`}
                />
              ))}
            </div>
          </div>
        </div>

        <ol className="lp-preview__steps">
          {steps.map((step) => {
            const look = STEP_LOOK[step.id] ?? STEP_LOOK.qiwa;

            return (
              <li key={step.id} className={`lp-step lp-step--${look.state}`}>
                <div className="lp-step__row">
                  <span className="lp-step__marker">
                    {look.marker.icon ? (
                      <Icon
                        name={look.marker.icon}
                        size={look.state === 'locked' ? 16 : 18}
                        strokeWidth={look.state === 'locked' ? 2 : 2.6}
                      />
                    ) : (
                      look.marker.number
                    )}
                  </span>

                  <div className="lp-step__text">
                    <span className="lp-step__title">{step.title}</span>
                    <span className="lp-step__sub">{step.sub}</span>
                  </div>

                  <span className="lp-step__badge">{step.status}</span>
                </div>

                {step.docs && (
                  <div className="lp-step__docs">
                    <div className="lp-step__docs-track">
                      <div className="lp-step__docs-fill" />
                    </div>
                    <span>{step.docs}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
