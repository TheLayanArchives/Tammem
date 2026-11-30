import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';

const AppLayout = lazy(() => import('./components/layout/AppLayout'));
const PublicLayout = lazy(() => import('./components/layout/PublicLayout'));
const AuthLayout = lazy(() => import('./components/auth/AuthLayout'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const SignUpPage = lazy(() => import('./pages/auth/SignUpPage'));
const AccountSettingsPage = lazy(() => import('./pages/settings/AccountSettingsPage'));
const FAQPage = lazy(() => import('./pages/faq/FAQPage'));
const HomePage = lazy(() => import('./pages/home/HomePage'));
const BusinessesPage = lazy(() => import('./pages/businesses/BusinessesPage'));
const BusinessGuidePage = lazy(() => import('./pages/guide/BusinessGuidePage'));
const LandingPage = lazy(() => import('./pages/landing/LandingPage'));
const QuestionnairePage = lazy(() => import('./pages/questionnaire/QuestionnairePage'));
const PathwayPage = lazy(() => import('./pages/pathway/PathwayPage'));
const StepDetailsPage = lazy(() => import('./pages/pathway/StepDetailsPage'));
const PolicyPage = lazy(() => import('./pages/policy/PolicyPage'));
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'));
const ComingSoon = lazy(() => import('./pages/ComingSoon'));

// Redirect the old establishment dashboard route to the pathway.
function SetupRedirect() {
  const { id } = useParams();
  return <Navigate to={`/businesses/${id}/pathway`} replace />;
}

export default function App() {
  return (
    <Suspense fallback={<main aria-busy="true" />}>
      <Routes>
        {/* Public pages — before login */}
        <Route element={<PublicLayout />}>

          <Route path="/" element={<LandingPage />} />
          <Route path="/faq" element={<FAQPage />} />
          <Route path="/privacy" element={<PolicyPage doc="privacy" />} />
          <Route path="/terms" element={<PolicyPage doc="terms" />} />

        </Route>

        {/* Authentication Pages */}
        <Route element={<AuthLayout />}>

          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignUpPage />} />

        </Route>

        {/* Internal pages — after login */}
        <Route element={<AppLayout />}>
          <Route path="/home" element={<HomePage />} />

          <Route path="/settings" element={<AccountSettingsPage />} />
          <Route path="/questionnaire" element={<QuestionnairePage />} />
          <Route path="/businesses" element={<BusinessesPage />} />
          <Route path="/businesses/:id/pathway" element={<PathwayPage />} />
          <Route path="/businesses/:id/pathway/steps/:stepId" element={<StepDetailsPage />} />
          <Route path="/businesses/:id/setup" element={<SetupRedirect />} />
          <Route path="/businesses/:id/dashboard" element={<DashboardPage />} />
          <Route path="/businesses/:id/profile" element={<ComingSoon titleKey="pages.businessProfile" />} />
          <Route path="/guide" element={<BusinessGuidePage />} />
          <Route path="/help" element={<FAQPage />} />
          <Route path="*" element={<ComingSoon titleKey="pages.notFound" />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
