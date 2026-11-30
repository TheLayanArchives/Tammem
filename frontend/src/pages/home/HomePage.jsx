
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import WelcomeHero from './WelcomeHero';
import ActionCard from './ActionCard';
import ResumeCard from './ResumeCard';
import { fetchHomeData as fetchDemoHomeData } from '../../data/mockHome';
import { fetchBusinesses } from '../../services/businessService';
import { getSession } from '../../services/authService';

import './HomePage.css';

export default function HomePage() {
  // Access translations for the Home page.
  const { t } = useTranslation('home');

  // Demo modes for testing different business states.
  const [searchParams] = useSearchParams();
  const demo = searchParams.get('demo');

  const [result, setResult] = useState({
    demo: null,
    data: null,
    error: false,
  });

  // Fetch the page data when the selected demo changes.
  useEffect(() => {
    let ignore = false;

    const load = demo
      ? fetchDemoHomeData(demo)
      : Promise.all([fetchBusinesses(), getSession()]).then(([businesses, session]) => ({
          businessCount: businesses.length,
          recentBusiness: businesses[0] ?? null,
          user: { name: session.user.fullName.split(' ')[0] },
        }));

    load
      .then((data) => {
        if (!ignore) {
          setResult({ demo, data, error: false });
        }
      })
      .catch(() => {
        if (!ignore) {
          setResult({ demo, data: null, error: true });
        }
      });

    return () => {
      ignore = true;
    };
  }, [demo]);

  const isLoading = result.demo !== demo;
  const hasError = !isLoading && result.error;
  const data = isLoading ? null : result.data;

  const businessCount = data?.businessCount ?? 0;
  const recentBusiness = data?.recentBusiness ?? null;

  const isNewUser =
    !isLoading && !hasError && businessCount === 0;

  // Cards use translated text while keeping their original design.
  const cards = [
    {
      to: '/questionnaire',
      icon: 'rocket',
      variant: 'teal',
      featured: true,
      badge: isNewUser ? t('actions.start.badge') : null,
      title: t('actions.start.title'),
      description: t('actions.start.description'),
      meta: t('actions.start.meta'),
      cta: t('actions.start.cta'),
    },
    {
      to: '/businesses',
      icon: 'briefcase',
      variant: 'purple',
      title: t('actions.businesses.title'),
      description: t('actions.businesses.description'),
      meta: isLoading
        ? t('actions.businesses.loading')
        : businessCount === 0
          ? t('actions.businesses.empty')
          : t('actions.businesses.count', {
              count: businessCount,
            }),
      cta: t('actions.businesses.cta'),
    },
    {
      to: '/guide',
      icon: 'book',
      variant: 'blue',
      title: t('actions.guide.title'),
      description: t('actions.guide.description'),
      meta: t('actions.guide.meta'),
      cta: t('actions.guide.cta'),
    },
  ];

  return (
    <>
      {/* Welcome section */}
      <WelcomeHero
        userName={data?.user.name ?? ''}
        isNewUser={isNewUser}
      />

      <div className="container home">
        {/* Main action cards */}
        <section
          className="home__actions"
          aria-labelledby="actions-title"
        >
          <div className="home__section-head">
            <h2
              id="actions-title"
              className="home__section-title"
            >
              {t('actions.sectionTitle')}
            </h2>

            <p className="home__section-sub">
              {t('actions.sectionSubtitle')}
            </p>
          </div>

          <div className="home__grid">
            {cards.map((card) => (
              <ActionCard
                key={card.to}
                {...card}
              />
            ))}
          </div>
        </section>

        {/* Loading state */}
        {isLoading && (
          <div
            className="home__skeleton"
            role="status"
            aria-label={t('actions.loadingRecent')}
          >
            <div className="skeleton home__skeleton-title" />
            <div className="skeleton home__skeleton-card" />
          </div>
        )}

        {/* Error state */}
        {hasError && (
          <p className="home__error" role="alert">
            {t('actions.errorRecent')}
          </p>
        )}

        {/* Recently accessed business */}
        {!isLoading && recentBusiness && (
          <ResumeCard
            business={recentBusiness}
            businessCount={businessCount}
          />
        )}
      </div>
    </>
  );
}
