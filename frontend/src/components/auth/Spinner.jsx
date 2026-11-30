/* Small spinning circle used inside buttons while a request is running. */
export default function Spinner({ size = 20 }) {
  return (
    <svg className="auth-spinner" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}
