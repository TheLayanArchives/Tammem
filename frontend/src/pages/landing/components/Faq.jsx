import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import SectionHeading from './SectionHeading';

/* FAQ uses the browser's built-in <details>/<summary>:
   it opens and closes with no JavaScript and works with the keyboard. */
export default function Faq() {
  const { t } = useTranslation('landing');
  const items = t('faq.items', { returnObjects: true });

  return (
    <section id="faq" className="lp-section lp-faq" aria-labelledby="faq-title">
      <div className="lp-container lp-faq__inner">
        <SectionHeading id="faq-title" eyebrow={t('faq.eyebrow')} title={t('faq.title')} align="center" />

        <div className="lp-faq__list">
          {items.map((item, index) => (
            // the first question starts open, like the approved design
            <details key={item.id} className="lp-faq__item" open={index === 0}>
              <summary>
                {item.q}
                <Icon name="chevronDown" size={20} strokeWidth={2} className="lp-faq__chev" />
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
