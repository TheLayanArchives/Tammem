import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import SectionHeading from './SectionHeading';

// icon + colour for each stage, matched by the id in landing.json
const STAGE_LOOK = {
  answer: { icon: 'clipboardList', tone: 'purple' },
  pathway: { icon: 'route', tone: 'blue' },
  execute: { icon: 'externalLink', tone: 'teal' },
  follow: { icon: 'bell', tone: 'amber' },
};

export default function HowItWorks() {
  const { t } = useTranslation('landing');
  const steps = t('how.steps', { returnObjects: true });

  return (
    <section id="how" className="lp-section lp-how" aria-labelledby="how-title">
      <div className="lp-container lp-how__inner">
        <SectionHeading
          id="how-title"
          eyebrow={t('how.eyebrow')}
          title={t('how.title')}
          text={t('how.text')}
          tone="teal"
          align="center"
        />

        <ol className="lp-how__steps">
          <li className="lp-how__line" aria-hidden="true" />
          {steps.map((step, index) => {
            const look = STAGE_LOOK[step.id] ?? STAGE_LOOK.answer;
            return (
              <li key={step.id} className={`lp-how__step lp-tone--${look.tone}`}>
                <span className="lp-how__icon" aria-hidden="true">
                  <Icon name={look.icon} size={36} strokeWidth={1.7} />
                  <span className="lp-how__number">{index + 1}</span>
                </span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
