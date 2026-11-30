import { Link } from 'react-router-dom';
import Icon from '../../components/ui/Icon';
import './ActionCard.css';

/* One reusable card. The three Home cards are the same component
   with different props — only the "variant" changes the colours.

   <ActionCard
     to="/questionnaire" icon="rocket" variant="teal" featured
     title="..." description="..." meta="..." cta="ابدأ الآن"
     badge="ابدأ من هنا"   // optional
   /> */
export default function ActionCard({
  to,
  icon,
  variant = 'purple',
  featured = false,
  badge,
  title,
  description,
  meta,
  cta,
}) {
  // build the class list: e.g. "action-card action-card--teal action-card--featured"
  const classes = ['action-card', `action-card--${variant}`];
  if (featured) classes.push('action-card--featured');

  // ids connect the link to its title + description for screen readers
  const titleId = `card-${icon}-title`;
  const descId = `card-${icon}-desc`;

  return (
    <Link to={to} className={classes.join(' ')} aria-labelledby={titleId} aria-describedby={descId}>
      <div className="action-card__band">
        <Icon name={icon} size={170} strokeWidth={1.1} className="action-card__deco" />
        <span className="action-card__tile">
          <Icon name={icon} size={32} />
        </span>
        {/* && = "only render this if badge has a value" */}
        {badge && <span className="action-card__badge">{badge}</span>}
      </div>

      <div className="action-card__body">
        <h3 id={titleId} className="action-card__title">{title}</h3>
        <p id={descId} className="action-card__desc">{description}</p>
        <span className="action-card__meta">
          <span className="action-card__meta-dot" aria-hidden="true" />
          {meta}
        </span>
        {/* looks like a button, but the whole card is the link */}
        <span className="action-card__cta">
          {cta}
          <Icon name="arrowForward" size={18} strokeWidth={2.2} className="action-card__arrow" />
        </span>
      </div>
    </Link>
  );
}
