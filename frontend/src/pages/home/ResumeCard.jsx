
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import StatusBadge from '../../components/ui/StatusBadge';
import ProgressBar from '../../components/ui/ProgressBar';
import { BUSINESS_STATUS } from '../../constants/businessStatus';
import './ResumeCard.css';

/* Displays the most recently accessed business.
   UI text changes based on the selected language.
*/
export default function ResumeCard({ business, businessCount }) {
  const { t, i18n } = useTranslation('home');
  const status = BUSINESS_STATUS[business.status];

  // Get the currently selected language.
  const language = i18n.resolvedLanguage === 'en' ? 'en' : 'ar';

  // Select the correct translation from mockHome.js.
  const activity = business.activity[language];
  const city = business.city[language];
  const lastAction = business.lastAction?.[language] ?? '';

  const metaParts = [activity, city];

  if (business.crNumber) {
    metaParts.push(
      t('resume.crNumber', { number: business.crNumber })
    );
  }

  // Translate progress descriptions.
  const progressLabel = business.progress
    ? business.status === 'draft'
      ? t('resume.questionsProgress', {
          done: business.progress.done,
          total: business.progress.total,
        })
      : t('resume.stepsProgress', {
          done: business.progress.done,
          total: business.progress.total,
        })
    : null;

  return (
    <section className="resume" aria-labelledby="resume-title">
      <div className="resume__head">
        <h2 id="resume-title" className="resume__title">
          {t('resume.title')}
        </h2>

        <Link to="/businesses" className="resume__all">
          {t('resume.viewAll', { count: businessCount })}
          <Icon name="arrowForward" size={16} strokeWidth={2} />
        </Link>
      </div>

      <article className="resume__card">
        <span className="resume__icon" aria-hidden="true">
          <Icon name="coffee" size={26} strokeWidth={1.7} />
        </span>

        <div className="resume__info">
          <div className="resume__name-row">
            <h3 className="resume__name">{business.name}</h3>
            <StatusBadge status={business.status} />
          </div>

          <span className="resume__meta">
            {metaParts.join(' · ')}
          </span>

          <p className="resume__desc">
            {lastAction}
          </p>
        </div>

        {business.progress && (
          <div className="resume__progress">
            <ProgressBar
              value={
                business.progress.total > 0
                  ? (business.progress.done / business.progress.total) * 100
                  : 0
              }
              label={progressLabel}
              color={business.status === 'draft' ? 'purple' : 'teal'}
            />
          </div>
        )}

        <Link
          to={status.route(business.id)}
          className="btn btn--primary resume__cta"
        >
          {t('resume.continue')}
          <Icon name="arrowForward" size={16} strokeWidth={2.2} />
        </Link>
      </article>
    </section>
  );
}
