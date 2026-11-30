import Icon from '../../../components/ui/Icon';

/* Clearly labels mock content so nobody mistakes it for an official pathway. */
export default function SampleDataNotice({ title, text }) {
  return (
    <div className="sample-notice" role="note">
      <Icon name="info" size={20} strokeWidth={2} />
      <div>
        <strong>{title}</strong> {text}
      </div>
    </div>
  );
}
