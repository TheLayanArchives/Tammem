import Icon from '../ui/Icon';

/* Message box at the top of a form.
   tone: "error" (red, e.g. wrong password from the server later)
         "info"  (blue, e.g. "not connected to the server yet")
   <AuthAlert tone="info" title="..." text="..." action={<button/>} /> */
export default function AuthAlert({ tone = 'error', title, text, action }) {
  return (
    <div className={`auth-alert auth-alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon name={tone === 'error' ? 'alertCircle' : 'info'} size={20} strokeWidth={2} className="auth-alert__icon" />
      <div className="auth-alert__body">
        <span className="auth-alert__title">{title}</span>
        {text && <span className="auth-alert__text">{text}</span>}
        {action}
      </div>
    </div>
  );
}
