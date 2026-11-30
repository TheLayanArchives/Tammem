import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Each language's text files. Every new page adds its own two imports here.
import arCommon from '../locales/ar/common.json';
import enCommon from '../locales/en/common.json';
//Landing page
import arLanding from '../locales/ar/landing.json';
import enLanding from '../locales/en/landing.json';
//Authentication Page
import arAuth from '../locales/ar/auth.json';
import enAuth from '../locales/en/auth.json';
//Account setting page
import arSettings from '../locales/ar/settings.json';
import enSettings from '../locales/en/settings.json';
// Frequently Asked Questions Pgae
import arFaq from '../locales/ar/faq.json';
import enFaq from '../locales/en/faq.json';

// Home Page Translations
import arHome from '../locales/ar/home.json';
import enHome from '../locales/en/home.json';
// My business Page
import arBusinesses from '../locales/ar/businesses.json';
import enBusinesses from '../locales/en/businesses.json';
// setup business guide page
import arGuide from '../locales/ar/guide.json';
import enGuide from '../locales/en/guide.json';

import arQuestionnaire from '../locales/ar/questionnaire.json';
import enQuestionnaire from '../locales/en/questionnaire.json';

import arPathway from '../locales/ar/pathway.json';
import enPathway from '../locales/en/pathway.json';

// Post-establishment Dashboard
import arDashboard from '../locales/ar/dashboard.json';
import enDashboard from '../locales/en/dashboard.json';

import arPolicy from '../locales/ar/policy.json';
import enPolicy from '../locales/en/policy.json';

import arPrivacy from '../locales/ar/privacy.json';
import enPrivacy from '../locales/en/privacy.json';

import arTerms from '../locales/ar/terms.json';
import enTerms from '../locales/en/terms.json';

export const SUPPORTED_LANGUAGES = ['ar', 'en'];
const DEFAULT_LANGUAGE = 'ar';
const STORAGE_KEY = 'tammem.language'; // the name we save the choice under

// Read the saved language. If there's nothing saved, or something unexpected, use Arabic.
// try/catch: some private-browsing modes block localStorage.
function getSavedLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return SUPPORTED_LANGUAGES.includes(saved) ? saved : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

// Sets <html lang="ar" dir="rtl"> or <html lang="en" dir="ltr">.
// The whole layout and our CSS font rule react to these two attributes.
function applyLanguageToPage(language) {
  document.documentElement.lang = language;
  document.documentElement.dir = i18n.dir(language); // i18next knows Arabic is RTL
}

// Runs every time the language changes (including the first load).
i18n.on('languageChanged', (language) => {
  applyLanguageToPage(language);
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // if saving fails, the site still works; it just won't remember
  }
});

i18n.use(initReactI18next).init({
  resources: {
    ar: { 
        common: arCommon,
        home: arHome,
        landing: arLanding,
        auth: arAuth,
        questionnaire: arQuestionnaire,
        pathway: arPathway,
        businesses: arBusinesses,
        guide: arGuide,
        settings: arSettings,
        faq: arFaq,
        policy: arPolicy,
        privacy: arPrivacy,
        terms: arTerms,
        dashboard: arDashboard,

     },
    en: { 
        common: enCommon,
        home: enHome,
        landing: enLanding,
        auth: enAuth,
        questionnaire: enQuestionnaire,
        pathway: enPathway,
        businesses: enBusinesses,
        guide: enGuide,
        settings: enSettings,
        faq: enFaq,
        policy: enPolicy,
        privacy: enPrivacy,
        terms: enTerms,
        dashboard: enDashboard,

     },
  },
  lng: getSavedLanguage(),
  fallbackLng: DEFAULT_LANGUAGE, // if an English key is missing, show the Arabic one
  defaultNS: 'common',           // t('nav.home') looks in common.json unless told otherwise
  interpolation: { escapeValue: false }, // React already protects against unsafe text
});

export default i18n;