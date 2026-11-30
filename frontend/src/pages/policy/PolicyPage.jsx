import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import { POLICY_DOCUMENTS } from '../../data/policyDocuments';
import PolicyText from './components/PolicyText';
import { hasPendingPlaceholders } from './policyUtils';
import PolicyToc from './components/PolicyToc';
import './PolicyPage.css';

/* One layout for both legal documents:
     <PolicyPage doc="privacy" />  → /privacy
     <PolicyPage doc="terms" />    → /terms
   All wording comes from the document's translation file. */
export default function PolicyPage({ doc }) {
  const config = POLICY_DOCUMENTS[doc];
  const { t } = useTranslation('policy');
  const { t: td } = useTranslation(config.namespace);
  const location = useLocation();

  const meta = td('meta', { returnObjects: true }) || {};
  const placeholders = td('placeholders', { returnObjects: true }) || {};
  const rawSections = td('sections', { returnObjects: true });
  const sections = Array.isArray(rawSections) ? rawSections : [];
  const isDraft = meta.draft === true || hasPendingPlaceholders(placeholders) || meta.lastUpdated?.pendingReview === true;

  const [activeId, setActiveId] = useState(null);
  const sectionKey = sections.map((s) => s.id).join('|');

  // highlight the section currently being read: the last heading that has
  // passed the top area of the screen (or the last section at the page bottom)
  useEffect(() => {
    const ids = sectionKey ? sectionKey.split('|') : [];
    if (ids.length === 0) return undefined;
    let frame = null;
    const update = () => {
      frame = null;
      let current = ids[0];
      for (const id of ids) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= 140) current = id;
      }
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      setActiveId(atBottom ? ids[ids.length - 1] : current);
    };
    const onScroll = () => {
      if (frame === null) frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [sectionKey]);

  // open at /privacy#rights: scroll once the content exists
  useEffect(() => {
    const id = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (!id) return undefined;
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [location.hash, location.key]);

  const related = POLICY_DOCUMENTS[config.related];
  const text = (value) => <PolicyText text={value} placeholders={placeholders} pendingLabel={t('pendingAria')} />;

  return (
    <div className="policy-page">
      <section className="policy-heading" aria-labelledby="policy-title">
        <div className="container policy-container">
          <nav aria-label={t('breadcrumbAria')} className="policy-heading__crumbs">
            <Link to="/">{t('crumbHome')}</Link>
            <span className="policy-heading__sep" aria-hidden="true">
              <Icon name="arrowForward" size={14} strokeWidth={2} />
            </span>
            <span aria-current="page">{meta.title}</span>
          </nav>
          <h1 id="policy-title" tabIndex={-1}>{meta.title}</h1>
          <p className="policy-heading__intro">{meta.intro}</p>
          <div className="policy-heading__meta">
            <span>
              {t('lastUpdated')}{' '}
              {meta.lastUpdated?.pendingReview ? (
                <mark className="policy-pending">
                  <span className="sr-only">{t('pendingAria')} </span>[{meta.lastUpdated.text}]
                </mark>
              ) : (
                <span className="policy-heading__date">{meta.lastUpdated?.text}</span>
              )}
            </span>
            {isDraft && <span className="policy-heading__draft">{t('draftBadge')}</span>}
          </div>
        </div>
      </section>

      <div className="container policy-container policy-body">
        <PolicyToc sections={sections} activeId={activeId} variant="compact" />

        <div className="policy-layout">
          <PolicyToc sections={sections} activeId={activeId} variant="side" />

          <article className="policy-article" aria-labelledby="policy-title">
            {isDraft && (
              <p className="policy-draft-note">
                <Icon name="info" size={18} strokeWidth={2} />
                <span>{t('draftNote')}</span>
              </p>
            )}

            {sections.map((section, index) => (
              <section key={section.id} id={section.id} className="policy-section" aria-labelledby={`${section.id}-title`}>
                <h2 id={`${section.id}-title`}>
                  <span className="policy-num" dir="ltr">{index + 1}.</span>
                  {section.title}
                </h2>
                {(section.blocks || []).map((block, blockIndex) =>
                  block.type === 'list' ? (
                    <ul key={blockIndex}>
                      {(block.items || []).map((item, itemIndex) => (
                        <li key={itemIndex}>{text(item)}</li>
                      ))}
                    </ul>
                  ) : (
                    <p key={blockIndex}>{text(block.text)}</p>
                  )
                )}
              </section>
            ))}

            <div className="policy-article__footer">
              <Link to={related.path}>
                {t('seeAlso', { title: t(`titles.${config.related}`) })}
                <Icon name="arrowForward" size={15} strokeWidth={2.2} />
              </Link>
              <a href="#policy-title" className="policy-top-link">
                <Icon name="chevronDown" size={15} strokeWidth={2.2} className="policy-top-link__icon" />
                {t('backToTop')}
              </a>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
