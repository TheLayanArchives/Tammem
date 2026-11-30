import logoDark from '../../assets/logo-dark.png';

/* Purple panel beside the auth forms. The title, text and the
   lower content (sample card / next steps) differ per page.
   <AuthBrandPanel label="..." title="..." text="...">…</AuthBrandPanel> */
export default function AuthBrandPanel({ label, title, text, children }) {
  return (
    <aside className="auth-brand" aria-label={label}>
      <div className="auth-brand__shape auth-brand__shape--fill" aria-hidden="true" />
      <div className="auth-brand__shape auth-brand__shape--soft" aria-hidden="true" />

      <div className="auth-brand__intro">
        <img src={logoDark} alt="" className="auth-brand__logo" />
        <h2 className="auth-brand__title">{title}</h2>
        <p className="auth-brand__text">{text}</p>
      </div>

      {children}
    </aside>
  );
}
