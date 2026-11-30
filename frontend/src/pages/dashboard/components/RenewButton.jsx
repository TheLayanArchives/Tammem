import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize } from '../../../utils/localize';

/* "Renew on <platform>".
   - With a VERIFIED, service-specific link (license.renewalUrl): opens the
     official platform in a new tab. Tammem never renews anything itself.
   - Without one: stays visible but unavailable (aria-disabled, still
     focusable so screen-reader and keyboard users hear why), and the
     reason is shown. No homepage or guessed address is ever used. */
export default function RenewButton({ license, variant = 'row', onOpened }) {
  const { t } = useTranslation('dashboard');
  const loc = useLocalize();
  const reasonId = useId();
  const name = loc(license.title);
  const platform = loc(license.authority?.platformName) || loc(license.authority?.name);
  const label = t('licenses.renewOn', { platform });
  const className = `btn btn--primary dash-renew dash-renew--${variant}`;

  if (license.renewalUrl) {
    return (
      <a
        href={license.renewalUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        aria-label={t('licenses.renewAria', { name, platform })}
        title={t('licenses.renewAria', { name, platform })}
        onClick={() => onOpened?.(license.id)}
      >
        {label}
        <Icon name="externalLink" size={13} strokeWidth={2.2} />
      </a>
    );
  }

  return (
    <span className={`dash-renew-wrap dash-renew-wrap--${variant}`}>
      <button
        type="button"
        className={`${className} is-unavailable`}
        aria-disabled="true"
        aria-describedby={reasonId}
        title={t('licenses.renewUnavailable')}
        onClick={(event) => event.preventDefault()}
      >
        {label}
        <Icon name="externalLink" size={13} strokeWidth={2.2} />
      </button>
      <span id={reasonId} className={variant === 'primary' ? 'dash-renew-reason' : 'sr-only'}>
        {t('licenses.renewUnavailable')}
      </span>
    </span>
  );
}
