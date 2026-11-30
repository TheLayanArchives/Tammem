
/* =========================================================
   DEMONSTRATION DATA for the post-establishment Dashboard.
   Nothing here comes from Django or from a government platform.

   One fixture per ESTABLISHED business, keyed by the same id the
   My Businesses records use (data/mockBusinesses.js):
     21 · متجر لمسة للأزياء · established  → default Dashboard
     12 · مقهى الواحة                      → used ONLY by the
          ?demo=alWahaEstablished preview (in My Businesses it is
          still in_progress, and that record is never edited)

   PROVISIONAL SHAPE — field names will be aligned with the real
   Django models (Business, …) once we review them together.

   Rules followed here:
   - license status and "days left" are NOT stored; the page works
     them out from expiryDate (pages/dashboard/dashboardLogic.js)
   - authorityCode points to AUTHORITIES in
     mocks/establishment/pathwayMock.js (no invented platform URLs)
   - serviceCode points to SERVICES in the same file (null when the
     sample has no matching service, e.g. the signage permit)
   - `today` is fixed so day counts match the approved designs
   ========================================================= */

export const DASHBOARD_FIXTURES = {
  21: {
    today: '2026-11-08',
    business: {
      id: 21,
      legalEntity: { ar: 'مؤسسة فردية', en: 'Sole proprietorship' },
      crNumber: '2050187421',
    },
    licenses: [
      { id: 'chamber', serviceCode: 'chamber_membership', authorityCode: 'chambers', expiryDate: '2026-10-28', reminderEnabled: false,
        title: { ar: 'اشتراك الغرفة التجارية', en: 'Chamber of Commerce membership' } },
      { id: 'civil', serviceCode: 'civil_defense_certificate', authorityCode: 'civil_defense', expiryDate: '2026-11-15', reminderEnabled: true,
        title: { ar: 'شهادة سلامة الدفاع المدني', en: 'Civil Defense safety certificate' } },
      { id: 'license', serviceCode: 'municipal_license', authorityCode: 'momah', expiryDate: '2027-01-02', reminderEnabled: true,
        title: { ar: 'الرخصة التجارية', en: 'Municipal commercial license' } },
      { id: 'signage', serviceCode: null, authorityCode: 'momah', expiryDate: '2027-01-27', reminderEnabled: false,
        title: { ar: 'ترخيص اللوحة التجارية', en: 'Shop signage permit' } },
      { id: 'cr', serviceCode: 'commercial_registration', authorityCode: 'moc', expiryDate: '2027-09-21', reminderEnabled: false,
        title: { ar: 'السجل التجاري', en: 'Commercial Registration' } },
    ],
    deadlines: [
      { id: 'vat', authorityCode: 'zatca', date: '2026-11-30',
        title: { ar: 'آخر موعد لإقرار ضريبة القيمة المضافة', en: 'VAT return deadline' } },
    ],
    events: [
      { id: 'e1', date: '2026-11-10', title: 'اجتماع مع المحاسب', note: '' },
      { id: 'e2', date: '2026-11-12', title: 'تجهيز مستندات الدفاع المدني', note: '' },
      { id: 'e3', date: '2026-11-24', title: 'جرد المخزون الشهري', note: '' },
    ],
    updates: [
      { id: 'u1', authorityCode: 'hrsd', publishedAt: '2026-10-25', requiresAction: true, isRead: false, isReviewed: false, sourceUrl: null,
        category: { ar: 'التوظيف', en: 'Employment' },
        title: { ar: 'تعديلات على لائحة ساعات العمل والإجازات', en: 'Amendments to working hours and leave rules' },
        body: { ar: 'تسري من 01-01-2027، وقد تتطلب تحديث عقود الموظفين في منصة قوى.', en: 'Effective 01-01-2027; employee contracts on Qiwa may need updating.' } },
      { id: 'u2', authorityCode: 'momah', publishedAt: '2026-10-19', requiresAction: false, isRead: false, isReviewed: false, sourceUrl: null,
        category: { ar: 'البلدية', en: 'Municipal' },
        title: { ar: 'اشتراطات محدّثة للوحات المحلات التجارية', en: 'Updated requirements for shop signage' },
        body: { ar: 'مقاسات وإضاءة اللوحات، وتسري عند تجديد ترخيص اللوحة.', en: 'Sign size and lighting rules, applied when the signage permit is renewed.' } },
      { id: 'u3', authorityCode: 'zatca', publishedAt: '2026-10-01', requiresAction: false, isRead: true, isReviewed: false, sourceUrl: null,
        category: { ar: 'الضرائب', en: 'Tax' },
        title: { ar: 'موعد تقديم إقرار ضريبة القيمة المضافة', en: 'VAT return filing deadline' },
        body: { ar: 'آخر موعد لتقديم الإقرار القادم عبر بوابة الهيئة هو 30-11-2026.', en: 'The next return is due on the ZATCA portal by 30-11-2026.' } },
    ],
  },

  12: {
    today: '2026-11-08',
    business: {
      id: 12,
      legalEntity: { ar: 'شركة ذات مسؤولية محدودة', en: 'Limited liability company' },
      crNumber: '4030512345',
    },
    licenses: [
      { id: 'chamber', serviceCode: 'chamber_membership', authorityCode: 'chambers', expiryDate: '2026-10-20', reminderEnabled: false,
        title: { ar: 'اشتراك الغرفة التجارية', en: 'Chamber of Commerce membership' } },
      { id: 'civil', serviceCode: 'civil_defense_certificate', authorityCode: 'civil_defense', expiryDate: '2026-11-10', reminderEnabled: false,
        title: { ar: 'شهادة سلامة الدفاع المدني', en: 'Civil Defense safety certificate' } },
      { id: 'license', serviceCode: 'municipal_license', authorityCode: 'momah', expiryDate: '2026-12-25', reminderEnabled: true,
        title: { ar: 'الرخصة التجارية', en: 'Municipal commercial license' } },
      { id: 'health', serviceCode: 'staff_health_certificates', authorityCode: 'momah', expiryDate: '2027-01-20', reminderEnabled: false,
        title: { ar: 'الشهادات الصحية للعاملين (4)', en: 'Staff health certificates (4)' } },
      { id: 'cr', serviceCode: 'commercial_registration', authorityCode: 'moc', expiryDate: '2027-10-12', reminderEnabled: false,
        title: { ar: 'السجل التجاري', en: 'Commercial Registration' } },
    ],
    deadlines: [
      { id: 'vat', authorityCode: 'zatca', date: '2026-11-30',
        title: { ar: 'آخر موعد لإقرار ضريبة القيمة المضافة', en: 'VAT return deadline' } },
    ],
    events: [
      { id: 'e1', date: '2026-11-18', title: 'صيانة أجهزة التكييف', note: '' },
    ],
    updates: [
      { id: 'u1', authorityCode: 'momah', publishedAt: '2026-10-10', requiresAction: false, isRead: false, isReviewed: false, sourceUrl: null,
        category: { ar: 'البلدية', en: 'Municipal' },
        title: { ar: 'اشتراطات جديدة للجلسات الخارجية في المقاهي', en: 'New rules for outdoor seating at cafés' },
        body: { ar: 'تحديد مساحات الجلسات الخارجية ومتطلبات التظليل والممرات.', en: 'Outdoor seating areas, shading and walkway requirements.' } },
    ],
  },
};

/* ---------------------------------------------------------
   VERIFIED RENEWAL LINKS — one entry per SERVICE, not per authority,
   because one authority offers many services.

   Add a URL here ONLY after confirming it opens that specific
   renewal service on the official platform. Never use an
   authority's homepage. While a service has no entry, its Renew
   button stays unavailable and says why; updating the expiry date
   still works.

   Later this comes from Django (e.g. a renewal URL stored on the
   government service), not from this file.
     example shape: municipal_license: 'https://verified-service-url'
   --------------------------------------------------------- */
export const VERIFIED_RENEWAL_URLS = {};

/* Preview scenarios, chosen with ?demo=… on the Dashboard URL.
   They only change the COPY of a fixture handed to the page. */
export const DASHBOARD_SCENARIOS = [
  'nextPriority',
  'allClear',
  'noLicenses',
  'empty',
  'alWahaEstablished',
  'loading',
  'error',
];

/* Moves an ISO date forward by whole days (UTC, so no time-zone shift). */
function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Returns the fixture as the chosen scenario would look. */
export function applyScenario(fixture, scenario) {
  if (scenario === 'nextPriority') {
    fixture.licenses = fixture.licenses.map((l) =>
      l.id === 'chamber'
        ? { ...l, expiryDate: addDays(fixture.today, 365) }
        : l,
    );
  }

  if (scenario === 'allClear') {
    fixture.licenses = fixture.licenses.map((l) => ({
      ...l,
      expiryDate: addDays(l.expiryDate, 330),
    }));
    fixture.updates = fixture.updates.map((u) => ({
      ...u,
      isRead: true,
      isReviewed: true,
    }));
  }

  if (scenario === 'noLicenses') {
    fixture.licenses = [];
  }

  if (scenario === 'empty') {
    fixture.licenses = [];
    fixture.deadlines = [];
    fixture.events = [];
    fixture.updates = [];
  }

  return fixture;
}

/** The My Businesses records as the alWahaEstablished preview sees them. */
export function applyRecordScenario(records, scenario) {
  if (scenario !== 'alWahaEstablished') return records;

  return records.map((record) =>
    record.id === 12
      ? { ...record, status: 'established', progress: null }
      : record,
  );
}
