import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize } from '../../../utils/localize';

/* "Depends on: A · completed, B · locked" chips (ServiceDependency).
   compact = pathway card (links jump to the card); otherwise links open the step page. */
export default function StepPrerequisites({ ids, stepsById, statuses, locked, compact = false }) {
  const { t } = useTranslation('pathway');
  const loc = useLocalize();
  const { id: businessId } = useParams();

  const title = locked
    ? t('prereq.unlocksAfter')
    : ids.length === 1 ? t('prereq.dependsOn') : t('prereq.dependsOnAll');

  return (
    <div className={`pw-prereq${locked ? ' is-locked' : ''}${compact ? ' is-compact' : ''}`}>
      <span className="pw-prereq__title">
        <Icon name={locked ? 'lock' : 'link'} size={16} strokeWidth={2} />
        {title}
      </span>
      {ids.map((id) => {
        const dep = stepsById[id];
        if (!dep) return null;
        const status = statuses[id];
        const label = loc(dep.service.shortName || dep.service.name);
        const content = (
          <>
            <span className={`pw-prereq__dot is-${status}`} aria-hidden="true">
              {status === 'completed' && <Icon name="check" size={11} strokeWidth={3} />}
            </span>
            {label}
            <span className="pw-prereq__state">· {t(`statusShort.${status}`)}</span>
          </>
        );
        return compact ? (
          <a key={id} href={`#step-${id}`} className={`pw-prereq__chip is-${status}`}>{content}</a>
        ) : (
          <Link key={id} to={`/businesses/${businessId}/pathway/steps/${id}`} className={`pw-prereq__chip is-${status}`}>{content}</Link>
        );
      })}
    </div>
  );
}
