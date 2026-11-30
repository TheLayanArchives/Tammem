import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';

function PointList({ items, tone }) {
  const list = Array.isArray(items) ? items : [];
  return (
    <ul className={`guide-compare__points guide-compare__points--${tone}`}>
      {list.map((text) => (
        <li key={text}>{text}</li>
      ))}
    </ul>
  );
}

/* "General guide vs personalized pathway" + the step that leads into the
   questionnaire. It only links to /questionnaire — no pathway is built here. */
export default function GuidePathwayCta() {
  const { t } = useTranslation('guide');

  return (
    <section className="guide-compare" aria-labelledby="guide-compare-title">
      <div className="guide-compare__intro">
        <h2 id="guide-compare-title">{t('compare.title')}</h2>
        <p>{t('compare.text')}</p>
      </div>

      <div className="guide-compare__cards">
        <div className="guide-compare__card guide-compare__card--general">
          <div className="guide-compare__card-head">
            <h3>{t('compare.general.name')}</h3>
            <span className="guide-compare__here">{t('compare.general.youAreHere')}</span>
          </div>
          <PointList items={t('compare.general.points', { returnObjects: true })} tone="general" />
        </div>

        <div className="guide-compare__card guide-compare__card--pathway">
          <div className="guide-compare__card-head">
            <h3>{t('compare.pathway.name')}</h3>
          </div>
          <PointList items={t('compare.pathway.points', { returnObjects: true })} tone="pathway" />
        </div>
      </div>

      <div className="guide-next">
        <div className="guide-next__text">
          <h3>{t('next.title')}</h3>
          <p>{t('next.text')}</p>
        </div>
        <Link to="/questionnaire" className="btn btn--primary guide-next__cta">
          {t('next.cta')}
          <Icon name="arrowForward" size={16} strokeWidth={2.2} />
        </Link>
      </div>
    </section>
  );
}
