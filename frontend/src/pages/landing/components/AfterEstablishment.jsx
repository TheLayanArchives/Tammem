import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import SectionHeading from './SectionHeading';

export default function AfterEstablishment() {
  const { t } = useTranslation('landing');
  const points = t('after.points', { returnObjects: true });

  return (
    <section id="after" className="lp-section lp-after" aria-labelledby="after-title">
      <div className="lp-container lp-after__inner">
        <div className="lp-after__text">
          <SectionHeading id="after-title" eyebrow={t('after.eyebrow')} title={t('after.title')} text={t('after.text')} tone="teal" />
          <ul className="lp-after__points">
            {points.map((point) => (
              <li key={point}>
                <span className="lp-after__check" aria-hidden="true">
                  <Icon name="check" size={16} strokeWidth={2.4} />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>

        <DashboardPreview />
      </div>
    </section>
  );
}

/* Illustrative mini dashboard (sample content). */
function DashboardPreview() {
  const { t } = useTranslation('landing');

  return (
    <div className="lp-after__preview" role="img" aria-label={t('after.preview.ariaLabel')}>
      <div className="lp-after__backdrop" aria-hidden="true" />
      <div className="lp-dash" aria-hidden="true">
        <div className="lp-dash__top">
          <span className="lp-dash__headline">{t('after.preview.headline')}</span>
          <div className="lp-dash__stats">
            <div className="lp-dash__stat">
              <span className="lp-dash__stat-label">{t('after.preview.statusLabel')}</span>
              <span className="lp-dash__stat-value">{t('after.preview.statusValue')}</span>
            </div>
            <div className="lp-dash__stat lp-dash__stat--alert">
              <span className="lp-dash__stat-label">{t('after.preview.attentionLabel')}</span>
              <span className="lp-dash__stat-value">{t('after.preview.attentionValue')}</span>
            </div>
            <div className="lp-dash__stat">
              <span className="lp-dash__stat-label">{t('after.preview.licensesLabel')}</span>
              <span className="lp-dash__bars">
                <span style={{ background: '#EA580C' }} />
                <span style={{ background: '#F59E0B' }} />
                <span style={{ background: '#14B8A6' }} />
                <span style={{ background: '#14B8A6' }} />
              </span>
            </div>
          </div>
        </div>

        <div className="lp-dash__body">
          <div className="lp-dash__row lp-dash__row--warn">
            <span className="lp-dash__row-icon lp-dash__row-icon--warn">
              <Icon name="refresh" size={20} strokeWidth={1.9} />
            </span>
            <div className="lp-dash__row-text">
              <span className="lp-dash__row-title">{t('after.preview.renewTitle')}</span>
              <span className="lp-dash__row-sub">{t('after.preview.renewText')}</span>
            </div>
          </div>
          <div className="lp-dash__row">
            <span className="lp-dash__row-icon lp-dash__row-icon--ok">
              <Icon name="fileCheck" size={20} strokeWidth={1.9} />
            </span>
            <div className="lp-dash__row-text">
              <span className="lp-dash__row-title">{t('after.preview.crTitle')}</span>
              <span className="lp-dash__row-sub">{t('after.preview.crText')}</span>
            </div>
            <span className="lp-dash__badge">{t('after.preview.crBadge')}</span>
          </div>
          <p className="lp-dash__note">{t('after.preview.note')}</p>
        </div>
      </div>
    </div>
  );
}
