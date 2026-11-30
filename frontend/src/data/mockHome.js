
/* ---------------------------------------------------------
   TEMPORARY bilingual sample data for the Home page.
   Later, fetchHomeData() will call the Django API.
   --------------------------------------------------------- */

export const currentUser = { name: 'سارة' };

const RECENT_BUSINESSES = {
  in_progress: {
    id: 12,
    name: 'مقهى الواحة',
    activity: {
      ar: 'مقهى',
      en: 'Café',
    },
    city: {
      ar: 'جدة',
      en: 'Jeddah',
    },
    status: 'in_progress',
    lastAction: {
      ar: 'آخر ما قمت به: تجهيز مستندات الرخصة التجارية · منذ يومين',
      en: 'Last action: Preparing commercial license documents · 2 days ago',
    },
    progress: { done: 7, total: 12 },
  },

  established: {
    id: 21,
    name: 'متجر لمسة للأزياء',
    activity: {
      ar: 'متجر ملابس',
      en: 'Clothing Store',
    },
    city: {
      ar: 'الدمام',
      en: 'Dammam',
    },
    crNumber: '2050123456',
    status: 'established',
    lastAction: {
      ar: 'آخر زيارة للوحة النشاط منذ 3 أيام.',
      en: 'Last visited the business dashboard 3 days ago.',
    },
    progress: null,
  },

  draft: {
    id: 15,
    name: 'متجر ورد إلكتروني',
    activity: {
      ar: 'تجارة إلكترونية',
      en: 'E-commerce',
    },
    city: {
      ar: 'الرياض',
      en: 'Riyadh',
    },
    status: 'draft',
    lastAction: {
      ar: 'لم يكتمل الاستبيان بعد. إجاباتك محفوظة ويمكنك المتابعة من حيث توقفت.',
      en: 'Your questionnaire is incomplete. Your answers are saved, and you can continue where you left off.',
    },
    progress: { done: 6, total: 14 },
  },
};

/* Demo modes:
   in_progress | established | draft | new | error
*/
export function fetchHomeData(demo = 'in_progress') {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (demo === 'error') {
        reject(new Error('Network error'));
        return;
      }

      if (demo === 'new') {
        resolve({
          user: currentUser,
          businessCount: 0,
          recentBusiness: null,
        });
        return;
      }

      resolve({
        user: currentUser,
        businessCount: 3,
        recentBusiness:
          RECENT_BUSINESSES[demo] ||
          RECENT_BUSINESSES.in_progress,
      });
    }, 600);
  });
}
