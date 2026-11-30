import Icon from '../../../components/ui/Icon';

/* Small inline message under a form.
   tone="info"  → blue (e.g. "not connected yet")
   tone="error" → red (unexpected failure) */
export default function FormNotice({ tone = 'info', children, role = 'status' }) {
  return (
    <p className={`settings-notice settings-notice--${tone}`} role={role}>
      <Icon name={tone === 'error' ? 'alertCircle' : 'info'} size={18} strokeWidth={2} />
      <span>{children}</span>
    </p>
  );
}
