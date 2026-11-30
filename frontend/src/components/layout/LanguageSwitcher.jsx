import { useTranslation } from 'react-i18next';
import Icon from '../ui/Icon';

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation();

  const nextLanguage = i18n.resolvedLanguage === 'ar' ? 'en' : 'ar';

  function handleClick() {
    i18n.changeLanguage(nextLanguage);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="app-header__btn app-header__btn--lang"
      aria-label={t('language.switchAria')}
      lang={nextLanguage}
    >
      <Icon name="globe" size={18} />
      {t('language.switchLabel')}
    </button>
  );
}