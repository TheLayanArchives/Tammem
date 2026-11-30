import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';

/* Side list of sections. items: [{ key, title, subtitle, state: 'current'|'done'|'todo', reachable, onSelect }] */
export default function SectionStepper({ items }) {
  const { t } = useTranslation('questionnaire');

  return (
    <nav className="qn-stepper" aria-label={t('stepper.aria')}>
      <ol>
        {items.map((item, index) => (
          <li key={item.key} className={`qn-stepper__item is-${item.state}`}>
            {index < items.length - 1 && <span className="qn-stepper__line" aria-hidden="true" />}
            <button
              type="button"
              className="qn-stepper__btn"
              onClick={item.onSelect}
              disabled={!item.reachable}
              aria-current={item.state === 'current' ? 'step' : undefined}
            >
              <span className="qn-stepper__dot" aria-hidden="true">
                {item.state === 'done' ? <Icon name="check" size={20} strokeWidth={2.6} /> : index + 1}
              </span>
              <span className="qn-stepper__text">
                <span className="qn-stepper__title">{item.title}</span>
                <span className="qn-stepper__sub">
                  {item.state === 'current' ? t('stepper.current') : item.state === 'done' ? t('stepper.done') : item.subtitle}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
