import Icon from '../../../components/ui/Icon';
import { useLocalize } from '../../../utils/localize';

/* Authority logo slot. Shows authority.logoUrl when Django provides it;
   otherwise a dashed placeholder with the short name (approved design). */
export default function AuthorityBadge({ authority, size = 'md', muted = false }) {
  const loc = useLocalize();
  const name = loc(authority.name);

  return (
    <span className={`authority-badge authority-badge--${size}${muted ? ' is-muted' : ''}`}>
      {authority.logoUrl ? (
        <img src={authority.logoUrl} alt={name} />
      ) : (
        <span className="authority-badge__placeholder" role="img" aria-label={name}>
          <Icon name="landmark" size={size === 'lg' ? 22 : 20} />
          <span className="authority-badge__short">{loc(authority.shortName)}</span>
        </span>
      )}
    </span>
  );
}
