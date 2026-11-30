import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize, formatDate } from '../../../utils/localize';

const todayIso = () => new Date().toISOString().slice(0, 10);

/* "Did you finish this step?" — the user confirms what happened on the official
   platform. Tammem never marks a government service as done by itself.
   onConfirm(values) must return a Promise; a rejection shows `errorText`. */
export default function StepCompletion({ step, status, docsReady, docsRequired, pathwayUrl, dependents, onConfirm }) {
  const { t } = useTranslation('pathway');
  const loc = useLocalize();
  const completion = step.service.completion || {};
  const platformName = loc(step.authority.platform?.name);

  const [values, setValues] = useState({ reference: '', expiry: '', confirmed: false });
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { tone, key } — translated when shown, so it follows the language

  const formEnabled = status === 'in_progress' && !saving;
  const errors = {};
  if (tried && completion.tracksExpiry) {
    if (!values.expiry) errors.expiry = t('completion.expiryRequired');
    else if (values.expiry <= todayIso()) errors.expiry = t('completion.expiryFuture');
  }
  if (tried && !values.confirmed) errors.confirmed = t('completion.confirmRequired');

  async function handleSubmit(event) {
    event.preventDefault();
    setTried(true);
    setMessage(null);
    const invalid = (completion.tracksExpiry && (!values.expiry || values.expiry <= todayIso())) || !values.confirmed;
    if (invalid) return;
    setSaving(true);
    try {
      await onConfirm({ referenceNumber: values.reference.trim() || null, expiryDate: values.expiry || null });
    } catch (error) {
      setMessage(error.code === 'not_connected' ? { tone: 'info', key: 'completion.notConnected' } : { tone: 'error', key: 'actions.failed' });
    } finally {
      setSaving(false);
    }
  }

  if (status === 'completed') {
    return (
      <section className="sd-complete is-done" aria-labelledby="sd-done-title">
        <div className="sd-complete__done" role="status">
          <span className="sd-complete__check" aria-hidden="true"><Icon name="check" size={30} strokeWidth={2.6} /></span>
          <div className="sd-complete__done-text">
            <h2 id="sd-done-title">{t('completion.doneTitle')}</h2>
            <span>{t('card.doneOn', { date: formatDate(step.progress?.completedAt) })}</span>
            {dependents.length > 0 && (
              <span className="sd-complete__unlocked">{t('completion.unlocked', { names: dependents.map((d) => loc(d.service.name)).join('، ') })}</span>
            )}
          </div>
          <Link to={pathwayUrl} className="btn btn--primary sd-btn">
            {t('details.backToPathway')}
            <Icon name="arrowForward" size={18} strokeWidth={2} />
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section id="complete" className="sd-complete" aria-labelledby="sd-done-title">
      <div className="sd-complete__note" role="note">
        <Icon name="info" size={20} />
        <span>
          {platformName
            ? t('completion.officialNote', { ready: docsReady, total: docsRequired, platform: platformName })
            : t('completion.officialNoteGeneric', { ready: docsReady, total: docsRequired })}
        </span>
      </div>

      <div className="sd-complete__intro">
        <h2 id="sd-done-title">{loc(completion.question) || t('completion.question')}</h2>
        <p>{loc(completion.help) || t('completion.help')}</p>
      </div>

      {status !== 'in_progress' && <p className="sd-complete__hint">{status === 'locked' ? t('completion.lockedHint') : t('completion.startHint')}</p>}

      {status === 'in_progress' && docsRequired > 0 && docsReady < docsRequired && (
        <p className="sd-complete__warn" role="status"><Icon name="alertTriangle" size={18} />{t('completion.docsWarn')}</p>
      )}

      <form className="sd-complete__form" onSubmit={handleSubmit} noValidate>
        <div className="sd-complete__fields">
          <div className="sd-input-group">
            <label htmlFor="sd-ref">
              {loc(completion.referenceLabel) || t('completion.reference')} <span className="sd-optional">{t('completion.optional')}</span>
            </label>
            <div className={`sd-input${formEnabled ? '' : ' is-disabled'}`}>
              <input id="sd-ref" type="text" inputMode="numeric" value={values.reference} disabled={!formEnabled}
                onChange={(e) => setValues((v) => ({ ...v, reference: e.target.value }))} />
            </div>
          </div>

          {completion.tracksExpiry && (
            <div className="sd-input-group">
              <label htmlFor="sd-exp">
                {t('completion.expiry')} <span className="sd-required">{t('completion.required')}</span>
              </label>
              <div className={`sd-input${errors.expiry ? ' has-error' : ''}${formEnabled ? '' : ' is-disabled'}`}>
                <input id="sd-exp" type="date" value={values.expiry} disabled={!formEnabled}
                  aria-invalid={errors.expiry ? 'true' : 'false'} aria-describedby={errors.expiry ? 'sd-exp-err' : undefined}
                  onChange={(e) => setValues((v) => ({ ...v, expiry: e.target.value }))} />
              </div>
              {errors.expiry && <span id="sd-exp-err" className="sd-error"><Icon name="alertCircle" size={16} strokeWidth={2} />{errors.expiry}</span>}
            </div>
          )}
        </div>

        <div className="sd-input-group">
          <label className="sd-confirm">
            <input type="checkbox" checked={values.confirmed} disabled={!formEnabled}
              aria-invalid={errors.confirmed ? 'true' : 'false'} aria-describedby={errors.confirmed ? 'sd-conf-err' : undefined}
              onChange={(e) => setValues((v) => ({ ...v, confirmed: e.target.checked }))} />
            <span>{loc(completion.confirmText) || t('completion.confirmText', { platform: platformName })}</span>
          </label>
          {errors.confirmed && <span id="sd-conf-err" className="sd-error sd-error--indent">{errors.confirmed}</span>}
        </div>

        {message && (
          <p className={`sd-complete__msg sd-complete__msg--${message.tone}`} role="status">
            <Icon name={message.tone === 'error' ? 'alertTriangle' : 'info'} size={18} />
            {t(message.key)}
          </p>
        )}

        <div className="sd-complete__actions">
          <button type="submit" className="btn btn--primary sd-submit" disabled={!formEnabled} aria-busy={saving}>
            <Icon name="check" size={20} strokeWidth={2.4} />
            {saving ? t('completion.saving') : t('completion.submit')}
          </button>
          <span className="sd-complete__submit-hint">{t('completion.submitHint')}</span>
        </div>
      </form>
    </section>
  );
}
