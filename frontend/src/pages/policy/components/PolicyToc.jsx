import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';

/* Table of contents.
   variant="side"    → sticky list beside the document (desktop)
   variant="compact" → collapsible list above the document (tablet / mobile)
   Links are plain #anchors, so the URL always names the section. */
export default function PolicyToc({ sections, activeId, variant }) {
  const { t } = useTranslation('policy');
  const [open, setOpen] = useState(false);

  const list = (
    <ol className="policy-toc__list" id={variant === 'compact' ? 'policy-toc-compact' : undefined}>
      {sections.map((section, index) => {
        const isActive = section.id === activeId;
        return (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              className={`policy-toc__link${isActive ? ' is-active' : ''}`}
              aria-current={isActive ? 'location' : undefined}
              onClick={() => setOpen(false)}
            >
              <span className="policy-num" dir="ltr">{index + 1}.</span>
              {section.title}
            </a>
          </li>
        );
      })}
    </ol>
  );

  if (variant === 'side') {
    return (
      <nav className="policy-toc policy-toc--side" aria-label={t('tocTitle')}>
        <span className="policy-toc__title">{t('tocTitle')}</span>
        {list}
      </nav>
    );
  }

  return (
    <nav className="policy-toc policy-toc--compact" aria-label={t('tocTitle')}>
      <button
        type="button"
        className="policy-toc__toggle"
        aria-expanded={open}
        aria-controls="policy-toc-compact"
        onClick={() => setOpen((value) => !value)}
      >
        {t('tocToggle', { count: sections.length })}
        <Icon name="chevronDown" size={18} strokeWidth={2.2} className="policy-toc__chevron" />
      </button>
      {open && list}
    </nav>
  );
}
