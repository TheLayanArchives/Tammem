import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize } from '../../../utils/localize';
import { isEmpty } from '../questionLogic';
import QuestionInput from './QuestionInputs';

/* One question: icon, label, required/optional tag, help text, the input, and its error.
   Follow-up questions (shown because of an earlier answer) are indented with a connector. */
export default function QuestionCard({ question, value, answers, error, onChange }) {
  const { t } = useTranslation('questionnaire');
  const loc = useLocalize();

  const isFollowUp = Boolean(question.parent);
  const groupedInput = !['dropdown'].includes(question.display) && ['single', 'boolean', 'multiple'].includes(question.type);
  const ids = {
    label: `q-${question.id}-label`,
    input: `q-${question.id}-input`,
    help: `q-${question.id}-help`,
    error: `q-${question.id}-error`,
  };
  ids.describedBy = [question.help ? ids.help : null, error ? ids.error : null].filter(Boolean).join(' ') || undefined;

  const classes = ['qn-q'];
  if (isFollowUp) classes.push('qn-q--follow');
  if (error) classes.push('has-error');
  else if (!isEmpty(value)) classes.push('is-answered');

  return (
    <div id={`q-${question.id}`} className={classes.join(' ')} role="group" aria-labelledby={ids.label}>
      {isFollowUp && <span className="qn-q__connector" aria-hidden="true" />}

      <div className="qn-q__head">
        <span className="qn-q__icon" aria-hidden="true"><Icon name={question.icon} size={24} /></span>
        <div className="qn-q__head-text">
          {isFollowUp && <span className="qn-q__follow-tag">{t('form.followUp')}</span>}
          <div className="qn-q__title-row">
            <h3 id={ids.label} className="qn-q__title">
              {/* grouped choices are labelled by the group; single inputs by <label for> */}
              {groupedInput || question.catalogIncomplete
                ? loc(question.label)
                : <label htmlFor={ids.input}>{loc(question.label)}</label>}
            </h3>
            <span className={`qn-q__req${question.required ? ' is-required' : ''}`}>
              {question.required ? t('form.required') : t('form.optional')}
            </span>
          </div>
          {question.help && <p id={ids.help} className="qn-q__help">{loc(question.help)}</p>}
        </div>
      </div>

      <QuestionInput question={question} value={value} answers={answers} error={error} onChange={onChange} ids={ids} />

      {error && (
        <span id={ids.error} className="qn-q__error">
          <Icon name="alertCircle" size={18} strokeWidth={2} />
          {t(`errors.${error}`, { min: question.min, max: question.maxLength })}
        </span>
      )}
    </div>
  );
}
