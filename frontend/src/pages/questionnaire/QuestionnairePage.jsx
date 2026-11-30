import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import { useLocalize } from '../../utils/localize';
import {
  getQuestionnaire,
  saveQuestionnaireDraft,
  submitQuestionnaire,
  isNotConnected,
} from '../../services/establishmentService';
import { createBusiness } from '../../services/businessService';
import { SUMMARY_FIELDS } from '../../mocks/establishment/questionnaireSchema';
import {
  buildSubmission,
  evaluateCondition,
  getProgress,
  getSectionErrors,
  getSectionQuestions,
  pruneAnswers,
} from './questionLogic';
import QuestionnaireHero from './components/QuestionnaireHero';
import SectionStepper from './components/SectionStepper';
import QuestionnaireAside from './components/QuestionnaireAside';
import QuestionCard from './components/QuestionCard';
import ReviewAnswers from './components/ReviewAnswers';
import { useAnswerText } from './useAnswerText';
import '../../styles/direction.css';
import './QuestionnairePage.css';

// the sample business that has a mock pathway (see mocks/establishment/pathwayMock.js)
const SAMPLE_PATHWAY_URL = '/businesses/12/pathway?demo=sample';

/* /questionnaire               → a new business (empty answers)
   /questionnaire?business=12   → continue a saved draft */
export default function QuestionnairePage() {
  const { t } = useTranslation('questionnaire');
  const loc = useLocalize();
  const answerText = useAnswerText();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const businessId = searchParams.get('business');
  const demo = searchParams.get('demo');
  const isNewBusiness = !businessId && demo !== 'sample';

  const [load, setLoad] = useState({ status: 'loading', schema: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [answers, setAnswers] = useState({});
  const [index, setIndex] = useState(0); // section index; sections.length = review
  const [attempted, setAttempted] = useState({}); // sections where "Next" was pressed with errors
  const [restored, setRestored] = useState(false);
  const [submitState, setSubmitState] = useState(null); // null | 'submitting' | 'notConnected' | 'error'
  const [newBusinessName, setNewBusinessName] = useState('');
  const [creatingBusiness, setCreatingBusiness] = useState(false);
  const [createBusinessError, setCreateBusinessError] = useState(false);
  const saveQueueRef = useRef(Promise.resolve());

  const cardRef = useRef(null);
  const errorSummaryRef = useRef(null);

  /* load the schema + any saved draft */
  useEffect(() => {
    let ignore = false;
    if (isNewBusiness) {
      return () => { ignore = true; };
    }
    getQuestionnaire({ businessId, demo })
      .then(({ schema, draft, incomplete_catalog }) => {
        if (ignore) return;
        const sectionIndex = draft ? schema.sections.findIndex((s) => s.id === draft.sectionId) : 0;
        setAnswers(draft ? pruneAnswers(schema, draft.answers) : {});
        setIndex(Math.max(0, sectionIndex));
        setRestored(Boolean(draft));
        setLoad({ status: 'ready', schema, incompleteCatalog: incomplete_catalog || [] });
      })
      .catch((error) => {
        if (!ignore) setLoad({ status: isNotConnected(error) ? 'notConnected' : 'error', schema: null });
      });
    return () => {
      ignore = true;
    };
  }, [businessId, demo, isNewBusiness, reloadKey]);

  const { schema } = load;
  const blockingIncompleteCatalog = (load.incompleteCatalog || []).filter((item) =>
    schema?.questions.some((question) => question.code === item.question && question.required),
  );

  if (!isNewBusiness && load.status !== 'ready') {
    return (
      <div className="qn-page">
        <div className="qn-container">
          <QuestionnaireHero percent={0} answered={0} total={0} sectionLabel={t('hero.loading')} />
          <section className="qn-card">
            {load.status === 'loading' ? <LoadingState /> : (
              <div className="qn-state" role="alert">
                <span className="qn-state__icon qn-state__icon--error" aria-hidden="true"><Icon name="alertTriangle" size={32} /></span>
                <h2>{load.status === 'notConnected' ? t('submit.notConnectedTitle') : t('states.errorTitle')}</h2>
                <p>{load.status === 'notConnected' ? t('submit.notConnectedText') : t('states.errorText')}</p>
                <button type="button" className="btn btn--primary qn-btn-lg" onClick={() => { setLoad({ status: 'loading', schema: null }); setReloadKey((k) => k + 1); }}>
                  <Icon name="refresh" size={20} />
                  {t('states.retry')}
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  if (isNewBusiness) {
    return (
      <div className="qn-page">
        <div className="qn-container">
          <QuestionnaireHero percent={0} answered={0} total={0} sectionLabel={t('hero.loading')} />
          <section className="qn-card">
            <div className="qn-section-head">
              <span className="qn-section-head__shape" aria-hidden="true" />
              <span className="qn-section-head__icon" aria-hidden="true"><Icon name="briefcase" size={28} /></span>
              <div className="qn-section-head__text">
                <h2>{t('newBusiness.title')}</h2>
                <p>{t('newBusiness.description')}</p>
              </div>
            </div>
            <form className="qn-body" onSubmit={handleCreateBusiness}>
              <label className="qn-field">
                <span>{t('newBusiness.nameLabel')}</span>
                <input
                  className="qn-field__input"
                  type="text"
                  maxLength={200}
                  required
                  value={newBusinessName}
                  onChange={(event) => setNewBusinessName(event.target.value)}
                  placeholder={t('newBusiness.namePlaceholder')}
                />
              </label>
              {createBusinessError && <p className="qn-q__error" role="alert">{t('newBusiness.error')}</p>}
              <button type="submit" className="btn btn--primary qn-btn-lg" disabled={creatingBusiness}>
                {creatingBusiness ? t('newBusiness.creating') : t('newBusiness.create')}
              </button>
            </form>
          </section>
        </div>
      </div>
    );
  }

  /* ---------- derived values ---------- */
  const sections = schema.sections;
  const reviewIndex = sections.length;
  const isReview = index === reviewIndex;
  const section = sections[index];
  const questions = isReview ? [] : getSectionQuestions(schema, section.id, answers);
  const sectionErrors = (i) => getSectionErrors(schema, sections[i].id, answers);
  const visibleErrors = !isReview && attempted[section.id] ? sectionErrors(index) : [];
  const errorMap = Object.fromEntries(visibleErrors.map((e) => [e.question.id, e.error]));
  const { answered, total } = getProgress(schema, answers);
  const percent = total ? Math.round((answered / total) * 100) : 0;
  const totalSteps = sections.length + 1;
  const firstInvalid = sections.findIndex((_, i) => sectionErrors(i).length > 0);
  const canReach = (i) => i <= index || firstInvalid === -1 || i <= firstInvalid;

  function setAnswer(questionId, value) {
    const nextAnswers = pruneAnswers(schema, { ...answers, [questionId]: value });
    setAnswers(nextAnswers);
    setRestored(false);
    setSubmitState(null);
    if (businessId && demo !== 'sample') {
      saveQueueRef.current = saveQueueRef.current
        .catch(() => {})
        .then(() => saveQuestionnaireDraft({ businessId, answers: nextAnswers, demo }))
        .then((data) => {
          setLoad((prev) => ({
            ...prev,
            schema: data.schema,
            incompleteCatalog: data.incomplete_catalog || [],
          }));
          setAnswers((prev) => pruneAnswers(data.schema, prev));
        })
        .catch(() => setSubmitState('error'));
    }
  }

  async function goTo(nextIndex) {
    const sectionId = sections[Math.min(nextIndex, sections.length - 1)].id;
    try {
      await saveQueueRef.current.catch(() => {});
      const data = await saveQuestionnaireDraft({ businessId, answers, sectionId, demo });
      if (data?.schema) {
        setLoad((prev) => ({
          ...prev,
          schema: data.schema,
          incompleteCatalog: data.incomplete_catalog || [],
        }));
        setAnswers((prev) => pruneAnswers(data.schema, prev));
      }
    } catch {
      setSubmitState('error');
      return;
    }
    setIndex(nextIndex);
    setSubmitState(null);
    requestAnimationFrame(() => {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      cardRef.current?.querySelector('h2')?.focus();
    });
  }

  function handleNext() {
    if (sectionErrors(index).length) {
      setAttempted((prev) => ({ ...prev, [section.id]: true }));
      requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }
    goTo(index + 1);
  }

  async function handleSubmit() {
    setSubmitState('submitting');
    try {
      await submitQuestionnaire({ businessId, answers: buildSubmission(schema, answers), demo });
      navigate(`/businesses/${businessId}/pathway`);
    } catch (error) {
      setSubmitState(isNotConnected(error) ? 'notConnected' : 'error');
    }
  }

  const stepperItems = [...sections, null].map((s, i) => ({
    key: s ? s.id : 'review',
    title: s ? loc(s.title) : t('review.title'),
    subtitle: s ? loc(s.subtitle) : t('review.subtitle'),
    state: i === index ? 'current' : i < index && (s ? sectionErrors(i).length === 0 : false) ? 'done' : 'todo',
    reachable: canReach(i),
    onSelect: () => canReach(i) && goTo(i),
  }));

  const summary = SUMMARY_FIELDS.map((field) => {
    const question = schema.questions.find((q) => q.id === field.question);
    if (!question || !evaluateCondition(question.visibleWhen, answers)) return null;
    const value = answerText(question, answers);
    return value ? { label: t(field.labelKey), value, icon: field.icon } : null;
  }).filter(Boolean);

  const submitting = submitState === 'submitting';

  async function handleCreateBusiness(event) {
    event.preventDefault();
    const name = newBusinessName.trim();
    if (!name) return;
    setCreatingBusiness(true);
    setCreateBusinessError(false);
    try {
      const business = await createBusiness({ name });
      navigate(`/questionnaire?business=${business.id}`, { replace: true });
    } catch {
      setCreateBusinessError(true);
      setCreatingBusiness(false);
    }
  }

  return (
    <div className="qn-page">
      <div className="qn-container">
        <QuestionnaireHero
          percent={percent}
          answered={answered}
          total={total}
          sectionLabel={t('section.kicker', { current: index + 1, total: totalSteps })}
        />
        {blockingIncompleteCatalog.length > 0 && (
          <div className="qn-error-summary" role="status">
            <Icon name="info" size={22} />
            <span>
              {t('form.catalogIncompleteNotice', {
                codes: blockingIncompleteCatalog.map((item) => item.question).join(', '),
              })}
            </span>
          </div>
        )}

        <div className="qn-layout">
          <QuestionnaireAside stepper={<SectionStepper items={stepperItems} />} summary={summary} />

          <section ref={cardRef} className="qn-card" aria-labelledby="qn-section-title">
            {submitState === 'notConnected' ? (
              <div className="qn-state" role="status">
                <span className="qn-state__icon qn-state__icon--info" aria-hidden="true"><Icon name="info" size={32} /></span>
                <h2 id="qn-section-title" tabIndex={-1}>{t('submit.notConnectedTitle')}</h2>
                <p>{t('submit.notConnectedText')}</p>
                <div className="qn-state__actions">
                  <Link to={SAMPLE_PATHWAY_URL} className="btn btn--primary qn-btn-lg">
                    {t('submit.viewSample')}
                    <Icon name="arrowForward" size={20} strokeWidth={2} />
                  </Link>
                  <button type="button" className="btn btn--secondary qn-btn-lg" onClick={() => setSubmitState(null)}>
                    {t('submit.backToReview')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="qn-section-head">
                  <span className="qn-section-head__shape" aria-hidden="true" />
                  <span className="qn-section-head__icon" aria-hidden="true">
                    <Icon name={isReview ? 'clipboardCheck' : section.icon} size={28} />
                  </span>
                  <div className="qn-section-head__text">
                    <span className="qn-section-head__kicker">{t('section.kicker', { current: index + 1, total: totalSteps })}</span>
                    <h2 id="qn-section-title" tabIndex={-1}>{isReview ? t('review.title') : loc(section.title)}</h2>
                    <p>{isReview ? t('review.description') : loc(section.description)}</p>
                  </div>
                </div>

                <div className="qn-body">
                  {restored && (
                    <p className="qn-restored" role="status">
                      <Icon name="check" size={18} strokeWidth={2.4} />
                      {t('states.restored')}
                    </p>
                  )}

                  {visibleErrors.length > 0 && (
                    <div ref={errorSummaryRef} tabIndex={-1} className="qn-error-summary" role="alert">
                      <Icon name="alertTriangle" size={22} />
                      <div>
                        <span className="qn-error-summary__title">{t('errors.summary', { count: visibleErrors.length })}</span>
                        <ul>
                          {visibleErrors.map(({ question }) => (
                            <li key={question.id}><a href={`#q-${question.id}`}>{loc(question.label)}</a></li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  {submitState === 'error' && (
                    <div className="qn-error-summary" role="alert">
                      <Icon name="alertTriangle" size={22} />
                      <span className="qn-error-summary__title">{t('submit.error')}</span>
                    </div>
                  )}

                  {!isReview && questions.length === 0 && (
                    <div className="qn-empty">
                      <span className="qn-empty__icon" aria-hidden="true"><Icon name="check" size={28} /></span>
                      <h3>{t('states.emptyTitle')}</h3>
                      <p>{t('states.emptyText')}</p>
                    </div>
                  )}

                  {questions.map((question) => (
                    <QuestionCard
                      key={question.id}
                      question={question}
                      value={answers[question.id]}
                      answers={answers}
                      error={errorMap[question.id]}
                      onChange={(value) => setAnswer(question.id, value)}
                    />
                  ))}

                  {isReview && <ReviewAnswers schema={schema} answers={answers} onEdit={goTo} />}
                </div>

                <div className="qn-footer">
                  <button
                    type="button"
                    className="btn btn--primary qn-footer__next"
                    onClick={isReview ? handleSubmit : handleNext}
                    disabled={submitting}
                    aria-busy={submitting}
                  >
                    {submitting ? (
                      <>
                        <span className="qn-spinner" aria-hidden="true" />
                        {t('footer.submitting')}
                      </>
                    ) : (
                      <>
                        {isReview ? t('footer.submit') : t('footer.next')}
                        <Icon name="arrowForward" size={20} strokeWidth={2} />
                      </>
                    )}
                  </button>
                  <div className="qn-footer__end">
                    <span className="qn-footer__hint">
                      {isReview ? t('footer.lastStep') : t('footer.questionCount', { count: questions.length })}
                    </span>
                    {index > 0 && (
                      <button type="button" className="btn btn--secondary qn-footer__prev" onClick={() => goTo(index - 1)} disabled={submitting}>
                        <span className="flip-back" aria-hidden="true"><Icon name="arrowForward" size={18} strokeWidth={2} /></span>
                        {t('footer.previous')}
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function LoadingState() {
  const { t } = useTranslation('questionnaire');
  return (
    <div className="qn-loading" role="status" aria-label={t('states.loading')}>
      <div className="qn-loading__row">
        <div className="skeleton" style={{ width: 60, height: 60, borderRadius: 18 }} />
        <div className="qn-loading__lines">
          <div className="skeleton" style={{ width: '30%', height: 14 }} />
          <div className="skeleton" style={{ width: '50%', height: 24 }} />
        </div>
      </div>
      <div className="skeleton" style={{ height: 180, borderRadius: 22 }} />
      <div className="skeleton" style={{ height: 120, borderRadius: 22 }} />
    </div>
  );
}
