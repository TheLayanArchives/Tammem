import './ProgressBar.css';

/* <ProgressBar value={58} label="7 من 12 خطوة إلزامية" color="teal" /> */
export default function ProgressBar({ value, label, color = 'teal' }) {
  // keep the number between 0 and 100 even if the API sends something odd
  const pct = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div className={`progress progress--${color}`}>
      <div className="progress__top">
        <span className="progress__label">{label}</span>
        <span className="progress__pct">{pct}%</span>
      </div>
      <div
        className="progress__track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        {/* width is the only dynamic value, so it is the only inline style */}
        <div className="progress__fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
