/* Eyebrow + title + intro text, used at the top of most Landing sections.
   <SectionHeading id="how-title" eyebrow="..." title="..." text="..." tone="teal" align="center" /> */
export default function SectionHeading({ id, eyebrow, title, text, tone = 'purple', align = 'start' }) {
  return (
    <div className={`lp-heading lp-heading--${align}`}>
      <span className={`lp-eyebrow lp-eyebrow--${tone}`}>{eyebrow}</span>
      <h2 id={id} className="lp-heading__title">{title}</h2>
      {text && <p className="lp-heading__text">{text}</p>}
    </div>
  );
}
