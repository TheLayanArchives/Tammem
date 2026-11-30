import { useLocalize, formatDate } from '../../utils/localize';
import { getVisibleOptions, isEmpty } from './questionLogic';

/* Turns a stored answer into readable text in the current language. */
export function useAnswerText() {
  const loc = useLocalize();
  return (question, answers) => {
    const value = answers[question.id];
    if (isEmpty(value)) return null;
    const label = (v) => loc(getVisibleOptions(question, answers).find((o) => o.value === v)?.label) || v;
    if (question.type === 'multiple') return value.map(label).join('، ');
    if (question.type === 'single' || question.type === 'boolean') return label(value);
    if (question.type === 'number') return `${value} ${loc(question.unit)}`.trim();
    if (question.type === 'date') return formatDate(value);
    return value;
  };
}
