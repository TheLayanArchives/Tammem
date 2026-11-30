import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize } from '../../../utils/localize';

/* Tammem-side preparation checklist. `ready` = array of document codes marked ready.
   Ticks are local to the page until the Django endpoint for saving them exists. */
export default function DocumentChecklist({ documents, ready, onToggle, disabled, platformName, stepsById, statuses }) {
  const { t } = useTranslation('pathway');
  const loc = useLocalize();
  const required = documents.filter((d) => d.required);
  const readyRequired = required.filter((d) => ready.includes(d.code)).length;
  const percent = required.length ? Math.round((readyRequired / required.length) * 100) : 0;

  return (
    <section className="sd-panel" aria-labelledby="sd-docs-title">
      <div className="sd-panel__head sd-panel__head--stack">
        <div className="sd-panel__head-row">
          <span className="sd-panel__icon sd-panel__icon--teal" aria-hidden="true"><Icon name="fileCheck" size={20} /></span>
          <div>
            <h2 id="sd-docs-title">{t('details.docsTitle')}</h2>
            <span>{t('details.docsSub')}</span>
          </div>
        </div>
        {required.length > 0 && (
          <div className="sd-docs-progress">
            <div className="sd-docs-progress__top">
              <span>{t('card.docsReady', { ready: readyRequired, total: required.length })}</span>
              <span className={percent === 100 ? 'is-complete' : ''}>{percent}%</span>
            </div>
            <div className="sd-docs-progress__track" role="progressbar" aria-label={t('details.docsProgressAria')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
              <div className={`sd-docs-progress__fill${percent === 100 ? ' is-complete' : ''}`} style={{ width: `${percent}%` }} />
            </div>
          </div>
        )}
      </div>

      {documents.length === 0 ? (
        <p className="sd-panel__empty">{t('details.noDocuments')}</p>
      ) : (
        <ul className="sd-docs">
          {documents.map((doc) => {
            const checked = ready.includes(doc.code);
            const from = doc.fromStep && stepsById[doc.fromStep];
            return (
              <li key={doc.code}>
                <label className={`sd-doc${checked ? ' is-checked' : ''}${disabled ? ' is-disabled' : ''}`}>
                  <input className="sr-only" type="checkbox" checked={checked} onChange={() => onToggle(doc.code)} disabled={disabled} />
                  <span className="sd-doc__box" aria-hidden="true">{checked && <Icon name="check" size={15} strokeWidth={3} />}</span>
                  <span className="sd-doc__text">
                    <span className="sd-doc__title">{loc(doc.name)}</span>
                    {doc.hint && <span className="sd-doc__hint">{loc(doc.hint)}</span>}
                    {from && (
                      <span className="sd-doc__from">
                        <Icon name="link" size={14} />
                        {t('details.fromStep', { step: loc(from.service.name), status: t(`statusShort.${statuses[from.id]}`) })}
                      </span>
                    )}
                  </span>
                  <span className={`sd-doc__tag${doc.required ? ' is-required' : ''}`}>{doc.required ? t('details.docRequired') : t('details.docConditional')}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      <p className="sd-panel__note">
        <Icon name="info" size={18} />
        {platformName ? t('details.docsNote', { platform: platformName }) : t('details.docsNoteGeneric')}
      </p>
    </section>
  );
}
