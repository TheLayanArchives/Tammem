
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import PathwayPreview from './PathwayPreview';

export default function LandingHero() {
  const { t } = useTranslation('landing');
  const perks = t('hero.perks', { returnObjects: true });

  return (
    <section id="top" className="lp-hero">
      {/* Decorative shapes */}
      <div className="lp-hero__shape lp-hero__shape--big" aria-hidden="true" />
      <div className="lp-hero__shape lp-hero__shape--outline" aria-hidden="true" />
      <div className="lp-hero__shape lp-hero__shape--glow" aria-hidden="true" />
      <Skyline />

      <div className="lp-hero__inner">
        <div className="lp-hero__text">
          {/* Main title */}
          <h1 className="lp-hero__title">
            {t('hero.titleStart')}
            <span className="lp-hero__highlight">
              {t('hero.titleHighlight')}
            </span>
            {t('hero.titleEnd')}
          </h1>

          {/* Description */}
          <p className="lp-hero__lead">
            {t('hero.text')}
          </p>

          {/* Main CTA */}
          <div className="lp-hero__ctas">
            <Link
              to="/signup"
              className="btn btn--lg btn--white lp-shadow-btn"
            >
              {t('hero.primaryCta')}
              <Icon
                name="arrowForward"
                size={20}
                strokeWidth={2}
                className="icon-dir"
              />
            </Link>
          </div>

          {/* Benefits */}
          <ul className="lp-hero__perks">
            {perks.map((perk) => (
              <li key={perk}>
                <Icon
                  name="check"
                  size={18}
                  strokeWidth={2.4}
                  className="lp-hero__perk-icon"
                />
                {perk}
              </li>
            ))}
          </ul>
        </div>

        <PathwayPreview />
      </div>
    </section>
  );
}

/* Decorative skyline */
function Skyline() {
  return (
    <svg
      className="lp-hero__skyline"
      aria-hidden="true"
      viewBox="0 0 1440 220"
      preserveAspectRatio="xMidYMax slice"
    >
      <g fill="rgba(255,255,255,0.07)">
        <rect x="40" y="110" width="70" height="110" rx="4" />
        <rect x="120" y="70" width="54" height="150" rx="4" />
        <rect x="184" y="130" width="80" height="90" rx="4" />
        <path d="M300 220V60l30-40 30 40v160z" />
        <rect x="380" y="100" width="60" height="120" rx="4" />
        <rect x="450" y="140" width="90" height="80" rx="4" />
        <rect x="880" y="120" width="70" height="100" rx="4" />
        <rect x="960" y="50" width="46" height="170" rx="4" />
        <path d="M1020 220V90q30-50 60 0v130z" />
        <rect x="1100" y="130" width="84" height="90" rx="4" />
        <rect x="1196" y="80" width="56" height="140" rx="4" />
        <rect x="1262" y="140" width="70" height="80" rx="4" />
        <rect x="1342" y="110" width="60" height="110" rx="4" />
      </g>

      <g
        fill="none"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="3"
        strokeLinecap="round"
      >
        <path d="M640 220c2-40 4-70 0-100" />
        <path d="M640 122c-20-12-40-10-54 4M640 122c18-14 40-14 56 0M640 122c-8-20-26-30-44-30M640 122c10-20 28-28 46-26" />
        <path d="M760 220c-2-34-4-60 2-86" />
        <path d="M762 136c-18-10-36-8-48 4M762 136c16-12 34-12 48 0M762 136c-6-18-22-26-38-26M762 136c8-18 24-24 40-22" />
      </g>
    </svg>
  );
}
