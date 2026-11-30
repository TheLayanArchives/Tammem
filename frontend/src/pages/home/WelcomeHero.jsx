import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import './WelcomeHero.css';

/* Formats today's date in Arabic, e.g. "السبت، 31 أكتوبر 2026".
   Intl is built into the browser, so no library is needed.
   'ar-SA-u-ca-gregory-nu-latn' = Arabic, Gregorian calendar, 0-9 digits. */

/* Format today's date based on the selected language. */
function formatToday(language) {
  const locale = language === 'ar'
    ? 'ar-SA-u-ca-gregory-nu-latn'
    : 'en-US';

  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}


  
export default function WelcomeHero({ userName }) {
  const { t, i18n } = useTranslation('home');

  const greeting = t('hero.greeting', { name: userName });
  const subline = t('hero.subtitle');

  return (
    <section className="hero" aria-labelledby="welcome-title">

      <div className="hero__dots" aria-hidden="true" />

      <div className="container hero__inner">
        <div className="hero__text">
          <span className="hero__date">
            <Icon name="calendar" size={16} strokeWidth={2} className="hero__date-icon" />
            {formatToday(i18n.resolvedLanguage)}
          </span>
          <h1 id="welcome-title" className="hero__title">{greeting}</h1>
          <p className="hero__subline">{subline}</p>
        </div>

        <JourneyArt />
      </div>
    </section>
  );
}

/* Decorative drawing: فكرة → مسار مخصّص → نشاط قائم (right to left).
   aria-hidden because it repeats nothing the user needs to read. */
function JourneyArt() {
  const { t, i18n } = useTranslation('home');
  return (
    <div className="hero__art" aria-hidden="true">
      <svg width="440" height="230" viewBox="0 0 440 230" fill="none">
        <circle cx="220" cy="118" r="150" stroke="rgba(125,211,252,0.10)" strokeWidth="1.5" />
        <circle cx="220" cy="118" r="104" stroke="rgba(125,211,252,0.08)" strokeWidth="1.5" />
        <path
          d="M392 150 C 330 150, 300 70, 222 78 S 108 168, 50 92"
          stroke="rgba(255,255,255,0.38)"
          strokeWidth="2.5"
          strokeDasharray="2 9"
          strokeLinecap="round"
        />

        {/* 1 · idea (done) */}
        <circle cx="392" cy="150" r="30" fill="#14B8A6" />
        <circle cx="392" cy="150" r="38" stroke="rgba(94,234,212,0.35)" strokeWidth="2" />
        <path d="M381 150 l7 7 l14 -14" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <text x="392" y="208" className="hero__art-label" textAnchor="middle">{t('hero.journey.idea')}</text>

        {/* 2 · personalised pathway (current) */}
        <circle cx="222" cy="78" r="30" fill="#3B82F6" />
        <circle cx="222" cy="78" r="38" stroke="rgba(125,211,252,0.40)" strokeWidth="2" />
        <path d="M210 70 h24 M210 78 h18 M210 86 h12" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
        <text x="222" y="137" className="hero__art-label" textAnchor="middle">{t('hero.journey.pathway')}</text>

        {/* 3 · established business (goal) */}
        <circle cx="50" cy="92" r="30" fill="rgba(255,255,255,0.10)" stroke="#7DD3FC" strokeWidth="2.5" />
        <path d="M42 106 V78 M42 79 h17 l-4 6 l4 6 h-17" stroke="#7DD3FC" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <text x="50" y="151" className="hero__art-label" textAnchor="middle">
          {i18n.resolvedLanguage === 'en' ? (
            <>
            <tspan x="50" dy="0">Established</tspan>
            <tspan x="50" dy="24">Business</tspan>
            </>
        ) : (
          t('hero.journey.established')
             )}
        </text>
      </svg>
    </div>
  );
}

