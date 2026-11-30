import Icon from '../../../components/ui/Icon';

export default function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <span id={id} className="settings-field__error">
      <Icon name="alertCircle" size={16} strokeWidth={2} />
      {children}
    </span>
  );
}
