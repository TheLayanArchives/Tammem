import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize } from '../../../utils/localize';
import { getSectionQuestions } from '../questionLogic';
import { useAnswerText } from '../useAnswerText';

/* Final review: every visible answer grouped by section, with an edit button per section. */
export default function ReviewAnswers({ schema, answers, onEdit }) {
  const { t } = useTranslation('questionnaire');
  const loc = useLocalize();
  const answerText = useAnswerText();

  return (
    <>
      {schema.sections.map((section, index) => (
        <div key={section.id} className="qn-review">
          <div className="qn-review__head">
            <div className="qn-review__title-wrap">
              <span className="qn-review__icon" aria-hidden="true"><Icon name={section.icon} size={20} /></span>
              <h3>{loc(section.title)}</h3>
            </div>
            <button type="button" className="btn btn--secondary qn-review__edit" onClick={() => onEdit(index)}>
              <Icon name="pencil" size={16} />
              {t('review.edit')}
            </button>
          </div>
          <dl className="qn-review__list">
            {getSectionQuestions(schema, section.id, answers).map((question) => {
              const text = answerText(question, answers);
              return (
                <div key={question.id} className="qn-review__row">
                  <dt>{loc(question.label)}</dt>
                  <dd className={text ? '' : 'is-empty'}>{text ?? t('review.notAnswered')}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      ))}
      <p className="qn-review__note">
        <Icon name="info" size={18} />
        {t('review.note')}
      </p>
    </>
  );
}
