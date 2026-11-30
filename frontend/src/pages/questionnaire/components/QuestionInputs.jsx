import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize } from '../../../utils/localize';
import { getVisibleOptions } from '../questionLogic';

/* Renders the right input for a question based on its `type` (+ `display`).
   Adding a new question in Django needs no new component — only a known type.

   types: single (display: cards | radio | dropdown), boolean, multiple,
          text, number, date */
export default function QuestionInput({ question, value, answers, error, onChange, ids }) {
  if (question.catalogIncomplete) return null;
  const options = getVisibleOptions(question, answers);
  const common = { question, value, error, onChange, ids, options };

  switch (question.type) {
    case 'single':
      if (question.display === 'dropdown') return <DropdownInput {...common} />;
      if (question.display === 'radio') return <ChoiceList {...common} variant="radio" />;
      return <ChoiceList {...common} variant="cards" />;
    case 'boolean':
      return <ChoiceList {...common} variant="boolean" />;
    case 'multiple':
      return <ChoiceList {...common} variant="multiple" />;
    case 'number':
      return <NumberInput {...common} />;
    case 'date':
      return <DateInput {...common} />;
    case 'text':
      return <TextInput {...common} />;
    default:
      return null; // unknown type: render nothing rather than break the page
  }
}

/* cards / radio list / yes-no / checkboxes — all built on real inputs */
function ChoiceList({ question, value, error, onChange, options, variant, ids }) {
  const loc = useLocalize();
  const isMultiple = variant === 'multiple';

  function toggle(optionValue) {
    if (!isMultiple) return onChange(optionValue);
    const current = Array.isArray(value) ? value : [];
    onChange(current.includes(optionValue) ? current.filter((v) => v !== optionValue) : [...current, optionValue]);
  }

  return (
    <div className={`qn-choices qn-choices--${variant}`}>
      {options.map((option) => {
        const checked = isMultiple ? Array.isArray(value) && value.includes(option.value) : value === option.value;
        const classes = ['qn-opt', `qn-opt--${variant}`];
        if (checked) classes.push('is-checked');
        if (error) classes.push('has-error');
        if (variant === 'boolean') classes.push(option.value === 'yes' ? 'is-yes' : 'is-no');

        return (
          <label key={option.value} className={classes.join(' ')}>
            <input
              className="sr-only"
              type={isMultiple ? 'checkbox' : 'radio'}
              name={question.id}
              value={option.value}
              checked={checked}
              onChange={() => toggle(option.value)}
              aria-describedby={ids.describedBy}
            />

            {variant === 'cards' && (
              <>
                <span className="qn-opt__top">
                  <span className="qn-opt__icon" aria-hidden="true"><Icon name={option.icon} size={24} /></span>
                  <span className="qn-opt__dot" aria-hidden="true">{checked && <Icon name="check" size={14} strokeWidth={3} />}</span>
                </span>
                <span className="qn-opt__text">
                  <span className="qn-opt__label">{loc(option.label)}</span>
                  {option.description && <span className="qn-opt__desc">{loc(option.description)}</span>}
                </span>
              </>
            )}

            {variant === 'radio' && (
              <>
                <span className="qn-opt__icon qn-opt__icon--sm" aria-hidden="true"><Icon name={option.icon} size={20} /></span>
                <span className="qn-opt__label qn-opt__label--grow">{loc(option.label)}</span>
                <span className="qn-opt__dot" aria-hidden="true">{checked && <Icon name="check" size={13} strokeWidth={3} />}</span>
              </>
            )}

            {variant === 'boolean' && (
              <>
                <Icon name={option.icon} size={20} strokeWidth={2.2} />
                {loc(option.label)}
              </>
            )}

            {variant === 'multiple' && (
              <>
                <span className="qn-opt__box" aria-hidden="true">{checked && <Icon name="check" size={14} strokeWidth={3} />}</span>
                <span className="qn-opt__label qn-opt__label--grow">{loc(option.label)}</span>
                {option.icon && <span className="qn-opt__trail" aria-hidden="true"><Icon name={option.icon} size={20} /></span>}
              </>
            )}
          </label>
        );
      })}
    </div>
  );
}

function DropdownInput({ value, error, onChange, options, ids }) {
  const { t } = useTranslation('questionnaire');
  const loc = useLocalize();
  return (
    <div className="qn-select-wrap">
      <select
        id={ids.input}
        className={`qn-select${error ? ' has-error' : ''}${value ? '' : ' is-placeholder'}`}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || undefined)}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={ids.describedBy}
      >
        <option value="">{t('form.choosePlaceholder')}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{loc(option.label)}</option>
        ))}
      </select>
      <Icon name="chevronDown" size={20} strokeWidth={2} className="qn-select-wrap__chev" />
    </div>
  );
}

function NumberInput({ question, value, error, onChange, ids }) {
  const loc = useLocalize();
  return (
    <div className={`qn-field qn-field--short${error ? ' has-error' : ''}`}>
      <input
        id={ids.input}
        className="qn-field__input qn-field__input--latin"
        type="text"
        inputMode="numeric"
        placeholder="0"
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6) || undefined)}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={ids.describedBy}
      />
      {question.unit && <span className="qn-field__unit">{loc(question.unit)}</span>}
    </div>
  );
}

function DateInput({ value, error, onChange, ids }) {
  return (
    <div className={`qn-field qn-field--short${error ? ' has-error' : ''}`}>
      <input
        id={ids.input}
        className="qn-field__input qn-field__input--latin"
        type="date"
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || undefined)}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={ids.describedBy}
      />
    </div>
  );
}

function TextInput({ question, value, error, onChange, ids }) {
  const loc = useLocalize();
  return (
    <div className={`qn-field${error ? ' has-error' : ''}`}>
      <input
        id={ids.input}
        className="qn-field__input"
        type="text"
        maxLength={question.maxLength}
        placeholder={loc(question.placeholder)}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={ids.describedBy}
      />
    </div>
  );
}
