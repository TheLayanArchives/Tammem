import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import AuthorityBadge from '../../pathway/components/AuthorityBadge';
import { useLocalize } from '../../../utils/localize';
import RenewButton from './RenewButton';

/* Colour of an action: red when expired or due within 7 days,
   purple for a regulatory update, amber otherwise. */
const toneOf = (action) =>
  action.level === 'expired' || (action.level === 'urgent' && action.days <= 7)
    ? 'danger'
    : action.level === 'update'
      ? 'update'
      : 'warning';

/* "Next best action" — the first section of the Dashboard.
   It only RENDERS what nextBestAction.js decided:
   actions[0] is shown in full, actions[1..2] as the "Then" links.
   With no actions it shows the all-clear (or no-licenses) state. */
export default function NextBestAction({ actions, nextLicense, hasLicenses, busy, onUpdateDate, onMarkReviewed, onRenewOpened }) {
  const { t } = useTranslation('dashboard');
  const loc = useLocalize();
  const [first, ...rest] = actions;
  const more = rest.slice(0, 2);

  // ---------- nothing to do ----------
  if (!first) {
    const tone = hasLicenses ? 'clear' : 'empty';
    return (
      <section id="next-action" className={`dash-nba dash-nba--${tone}`} aria-labelledby="nba-title">
        <span className="dash-nba__icon" aria-hidden="true">
          <Icon name={hasLicenses ? 'check' : 'fileCheck'} size={24} strokeWidth={2} />
        </span>
        <div className="dash-nba__text">
          <h2 id="nba-title" className="dash-nba__kicker" tabIndex={-1}>
            <Icon name="target" size={16} strokeWidth={2} />
            {t('nba.kicker')}
          </h2>
          <p className="dash-nba__title">{hasLicenses ? t('nba.clearTitle') : t('nba.emptyTitle')}</p>
          <p className="dash-nba__why">
            {!hasLicenses
              ? t('nba.emptyWhy')
              : nextLicense
                ? t('nba.clearWhy', { name: loc(nextLicense.title), when: t('licenses.inDays', { count: nextLicense.days }) })
                : t('nba.clearWhyNone')}
          </p>
        </div>
        {hasLicenses && (
          <div className="dash-nba__ctas">
            <a href="#renewals" className="btn btn--primary dash-nba__cta">
              {t('nba.clearCta')}
              <Icon name="arrowForward" size={16} strokeWidth={2.2} />
            </a>
          </div>
        )}
      </section>
    );
  }

  // ---------- one action to do ----------
  const license = first.license;
  const update = first.update;
  const name = license ? loc(license.title) : '';
  const platform = license ? loc(license.authority?.platformName) || loc(license.authority?.name) : '';
  const daysStatus = license
    ? license.days < 0
      ? t('licenses.expiredAgo', { count: -license.days })
      : t('licenses.daysLeft', { count: license.days })
    : '';

  const title =
    first.kind === 'review'
      ? t('nba.titleReview', { title: loc(update.title) })
      : t(first.level === 'expired' ? 'nba.titleExpired' : first.level === 'urgent' ? 'nba.titleUrgent' : 'nba.titleSoon', { name });

  const why =
    first.kind === 'review'
      ? t('nba.whyReview', { authority: loc(update.authorityName) })
      : first.level === 'expired'
        ? t('nba.whyExpired', { status: daysStatus, platform })
        : t('nba.whySoon', { status: daysStatus });

  const tag =
    first.level === 'expired'
      ? t('nba.tagExpired')
      : first.level === 'update'
        ? t('nba.tagUpdate')
        : t('nba.tagDays', { count: first.days });

  const tone = toneOf(first);

  return (
    <section id="next-action" className={`dash-nba dash-nba--${tone}`} aria-labelledby="nba-title">
      {license?.authority ? (
        <AuthorityBadge authority={license.authority} size="lg" />
      ) : (
        <span className="dash-nba__icon" aria-hidden="true">
          <Icon name="scale" size={24} />
        </span>
      )}

      <div className="dash-nba__text">
        <h2 id="nba-title" className="dash-nba__kicker" tabIndex={-1}>
          <Icon name="target" size={16} strokeWidth={2} />
          {t('nba.kicker')}
          <span className={`dash-nba__tag dash-nba__tag--${tone}`}>{tag}</span>
        </h2>
        <p className="dash-nba__title">{title}</p>
        <p className="dash-nba__why">{why}</p>

        {more.length > 0 && (
          <div className="dash-nba__then">
            <span className="dash-nba__then-label">{t('nba.then')}</span>
            {more.map((action) => (
              <a
                key={action.key}
                href={action.license ? `#license-${action.license.id}` : '#updates'}
                className={`dash-nba__chip dash-nba__chip--${toneOf(action)}`}
              >
                <span className="dash-nba__chip-dot" aria-hidden="true" />
                {action.license ? loc(action.license.title) : loc(action.update.title)}
              </a>
            ))}
          </div>
        )}
      </div>

      <div className="dash-nba__ctas">
        {first.kind === 'renew' ? (
          <>
            <RenewButton license={license} variant="primary" onOpened={onRenewOpened} />
            <button type="button" className="dash-nba__secondary" onClick={(e) => onUpdateDate(license, e.currentTarget)}>
              {t('nba.updateDate')}
            </button>
          </>
        ) : (
          <>
            <a href="#updates" className="btn btn--primary dash-nba__cta">
              {t('nba.viewUpdate')}
              <Icon name="arrowForward" size={16} strokeWidth={2.2} />
            </a>
            <button
              type="button"
              className="dash-nba__secondary"
              onClick={() => onMarkReviewed(update)}
              disabled={busy === `update-${update.id}`}
            >
              {t('nba.markReviewed')}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
