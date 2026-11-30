import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize } from '../../../utils/localize';

export default function StepTips({ tips }) {
  const { t } = useTranslation('pathway');
  const loc = useLocalize();
  if (!tips.length) return null;

  return (
    <section className="sd-tips" aria-labelledby="sd-tips-title">
      <div className="sd-tips__head">
        <span className="sd-tips__icon" aria-hidden="true"><Icon name="alertTriangle" size={20} /></span>
        <h2 id="sd-tips-title">{t('details.tipsTitle')}</h2>
      </div>
      <ul>
        {tips.map((tip, i) => (
          <li key={i}>
            <span className="sd-tips__title">{loc(tip.title)}</span>
            <span className="sd-tips__body">{loc(tip.body)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
