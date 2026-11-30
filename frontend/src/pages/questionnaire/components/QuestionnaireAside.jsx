import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';

/* Live "your business" summary + why-we-ask card. summary: [{ label, value, icon }] */
export default function QuestionnaireAside({ stepper, summary }) {
  const { t } = useTranslation('questionnaire');

  return (
    <aside className="qn-aside">
      {stepper}

      {summary.length > 0 && (
        <div className="qn-summary">
          <span className="qn-summary__shape" aria-hidden="true" />
          <h2 className="qn-summary__title">{t('summary.title')}</h2>
          <dl className="qn-summary__list">
            {summary.map((row) => (
              <div key={row.label} className="qn-summary__row">
                <span className="qn-summary__icon" aria-hidden="true"><Icon name={row.icon} size={18} /></span>
                <div>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="qn-info">
        <div className="qn-info__head">
          <span className="qn-info__icon" aria-hidden="true"><Icon name="lightbulb" size={20} /></span>
          <h2>{t('info.title')}</h2>
        </div>
        <p>{t('info.text')}</p>
      </div>
    </aside>
  );
}
