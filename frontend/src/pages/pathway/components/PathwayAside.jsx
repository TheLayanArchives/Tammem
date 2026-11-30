import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize, formatDate } from '../../../utils/localize';

/* Business summary (from the pathway's business profile) + status legend. */
export default function PathwayAside({ business, businessId }) {
  const { t } = useTranslation('pathway');
  const loc = useLocalize();
  // Django's pathway API returns activity/city directly on `business`; the
  // sample pathway keeps them under `business.profile`.
  const p = business.profile ?? business;
  const rows = [
    ['legalEntity', loc(p.legalEntity)],
    ['activity', loc(p.activity)],
    ['city', loc(p.city)],
    ['employees', loc(p.employees)],
    ['startDate', formatDate(p.startDate)],
  ].filter(([, value]) => value);

  return (
    <aside className="pw-aside">
      <div className="pw-biz">
        <span className="pw-biz__shape" aria-hidden="true" />
        <div className="pw-biz__head">
          <span className="pw-biz__kicker">{t('business.kicker')}</span>
          <h2>{loc(business.name)}</h2>
        </div>
        <dl className="pw-biz__rows">
          {rows.map(([key, value]) => (
            <div key={key}>
              <dt>{t(`business.${key}`)}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <Link to={`/questionnaire?business=${businessId}`} className="pw-biz__edit">
          <Icon name="pencil" size={18} />
          {t('business.editAnswers')}
        </Link>
        <p className="pw-biz__note">{t('business.editNote')}</p>
      </div>

      <div className="pw-legend">
        <h2>{t('legend.title')}</h2>
        <ul>
          {['completed', 'in_progress', 'available', 'locked'].map((key) => (
            <li key={key}>
              <span className={`pw-badge pw-badge--legend is-${key}`}>{t(`statusShort.${key}`)}</span>
              {t(`legend.${key}`)}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
