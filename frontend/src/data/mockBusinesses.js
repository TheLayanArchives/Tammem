/* ---------------------------------------------------------
   DEMONSTRATION DATA for the My Businesses page.
   Nothing here comes from Django.

   Kept consistent with data/mockHome.js:
     id 12 · مقهى الواحة · in_progress · 7 of 12 mandatory steps
     id 15 · متجر ورد إلكتروني · draft · 6 of 14 answered questions
     Home's "established" demo uses id 21 (Lamsa Fashion Store),
   matching the established business in this list.
   Al Waha Café (id 12) remains in_progress.
   Home's count of 3 businesses still matches.

   Later, fetchBusinesses() will call the Django list endpoint
   (e.g. GET /api/businesses/ — not built yet) and return the same shape.
   --------------------------------------------------------- */

export const MOCK_BUSINESSES = [
  {
    id: 12,
    name: { ar: 'مقهى الواحة', en: 'Al Waha Café' },
    activity: { ar: 'مقهى', en: 'Café' },
    city: { ar: 'جدة', en: 'Jeddah' },
    status: 'in_progress',
    progress: { done: 7, total: 12 }, // mandatory pathway steps
    lastActivity: { kind: 'active', daysAgo: 2 },
  },
  {
    id: 21,
    name: { ar: 'متجر لمسة للأزياء', en: 'Lamsa Fashion Store' },
    activity: { ar: 'محل بيع ملابس', en: 'Clothing shop' },
    city: { ar: 'الدمام', en: 'Dammam' },
    status: 'established',
    progress: null, // established businesses have no establishment progress
    lastActivity: { kind: 'visited', daysAgo: 3 },
  },
  {
    id: 15,
    name: { ar: 'متجر ورد إلكتروني', en: 'Ward Online Store' },
    activity: { ar: 'تجارة إلكترونية', en: 'E-commerce' },
    city: { ar: 'الرياض', en: 'Riyadh' },
    status: 'draft',
    progress: { done: 6, total: 14 }, // answered questionnaire questions
    lastActivity: { kind: 'edited', daysAgo: 5 },
  },
];

/* demo (from ?demo=… in the URL, for testing only):
     (none)   → the 3 sample businesses
     empty    → a user with no businesses
     error    → loading fails
     loading  → stays loading for a long time (to inspect the skeleton)
     single   → only the in-progress business (try the Draft filter → filtered-empty) */
export function fetchBusinesses(demo) {
  return new Promise((resolve, reject) => {
    const delay = demo === 'loading' ? 60000 : 500;
    setTimeout(() => {
      if (demo === 'error') return reject(new Error('Demo: failed to load businesses'));
      if (demo === 'empty') return resolve([]);
      if (demo === 'single') return resolve(MOCK_BUSINESSES.filter((b) => b.status === 'in_progress'));
      return resolve(MOCK_BUSINESSES);
    }, delay);
  });
}
