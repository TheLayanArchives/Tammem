import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { splitMatches } from '../faqSearch';

function Highlighted({ text, query }) {
  return splitMatches(text, query).map((part, index) =>
    part.hit ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>
  );
}

function FAQItem({ item, isOpen, onToggle, query, showCategory }) {
  const { t } = useTranslation('faq');
  const buttonId = `faq-btn-${item.id}`;
  const panelId = `faq-panel-${item.id}`;

  return (
    // the id doubles as the URL hash target (/faq#<id>)
    <div id={item.id} className={`faq-item${isOpen ? ' is-open' : ''}`}>
      <h3 className="faq-item__heading">
        <button
          id={buttonId}
          type="button"
          className="faq-item__toggle"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => onToggle(item.id)}
        >
          <span className="faq-item__titles">
            {showCategory && <span className="faq-item__tag">{t(`categories.${item.category}`)}</span>}
            <span className="faq-item__question">
              <Highlighted text={t(`questions.${item.id}.q`)} query={query} />
            </span>
          </span>
          <span className="faq-item__chevron" aria-hidden="true">
            <Icon name="chevronDown" size={18} strokeWidth={2.2} />
          </span>
        </button>
      </h3>

      {isOpen && (
        <div id={panelId} role="region" aria-labelledby={buttonId} className="faq-item__panel">
          <p>
            <Highlighted text={t(`questions.${item.id}.a`)} query={query} />
          </p>
          {item.links?.length > 0 && (
            <div className="faq-item__links">
              {item.links.map((link) => (
                <Link key={link.to} to={link.to}>
                  {t(link.labelKey)}
                  <Icon name="arrowForward" size={15} strokeWidth={2.2} />
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* groups: [{ key, title, showTitle, items }] */
export default function FAQAccordion({ groups, openIds, onToggle, query, showCategory }) {
  return groups.map((group) => (
    <section key={group.key} className="faq-group" aria-labelledby={`faq-group-${group.key}`}>
      <h2 id={`faq-group-${group.key}`} className={group.showTitle ? 'faq-group__title' : 'sr-only'}>
        {group.title}
      </h2>
      {group.items.map((item) => (
        <FAQItem
          key={item.id}
          item={item}
          isOpen={openIds.includes(item.id)}
          onToggle={onToggle}
          query={query}
          showCategory={showCategory}
        />
      ))}
    </section>
  ));
}
