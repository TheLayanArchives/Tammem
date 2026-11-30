import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import AppHeader from './AppHeader';
import AppFooter from './AppFooter';
import { getSession } from '../../services/authService';
import './AppLayout.css';

const PROTOTYPE_DEMO_KEY = 'tammem-prototype-demo';

function getStoredPrototypeMode() {
  if (!import.meta.env.DEV) return false;
  try {
    return window.sessionStorage.getItem(PROTOTYPE_DEMO_KEY) === 'true';
  } catch {
    return false;
  }
}

/* The frame shared by every signed-in page: header on top,
   footer at the bottom, and <Outlet /> in the middle.
   React Router puts the current page where <Outlet /> is. */
export default function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const hasDemoQuery = new URLSearchParams(location.search).get('demo') === 'sample';
  const prototypeMode = import.meta.env.DEV && (hasDemoQuery || getStoredPrototypeMode());
  const [session, setSession] = useState(() => prototypeMode
    ? { status: 'ready', user: { fullName: 'Prototype visitor' } }
    : { status: 'loading', user: null });

  useEffect(() => {
    if (prototypeMode) {
      try {
        window.sessionStorage.setItem(PROTOTYPE_DEMO_KEY, 'true');
      } catch {
        // The URL flag still keeps the current page in prototype mode.
      }
      return undefined;
    }

    let active = true;
    getSession()
      .then((data) => {
        if (active) setSession({ status: 'ready', user: data.user });
      })
      .catch((error) => {
        if (!active) return;
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location.pathname } });
        } else {
          setSession({ status: 'error', user: null });
        }
      });
    return () => { active = false; };
  }, [location.pathname, location.search, navigate, prototypeMode]);

  // Keep the sample-data flag on internal links, which do not all preserve query strings.
  if (prototypeMode && !hasDemoQuery) {
    const query = new URLSearchParams(location.search);
    query.set('demo', 'sample');
    return <Navigate to={`${location.pathname}?${query.toString()}${location.hash}`} replace />;
  }

  if (session.status === 'loading') return <main aria-busy="true" />;
  if (session.status === 'error') {
    return <main role="alert">Unable to verify your sign-in. Refresh the page to try again.</main>;
  }

  const headerUser = prototypeMode
    ? { name: 'Prototype visitor' }
    : { name: session.user.fullName };

  return (
    <div className="app-shell">
      {prototypeMode && (
        <div className="prototype-preview-banner" role="status">
          <span>
            Prototype preview / معاينة تجريبية — sample data only; changes are temporary and are not sent to the server.
          </span>
          <button
            type="button"
            onClick={() => {
              try {
                window.sessionStorage.removeItem(PROTOTYPE_DEMO_KEY);
              } catch {
                // Navigation still exits the preview if storage is unavailable.
              }
              navigate('/');
            }}
          >
            Exit preview / الخروج من المعاينة
          </button>
        </div>
      )}
      <AppHeader user={headerUser} />
      <main className="app-shell__main">
        <Outlet />
      </main>
      <AppFooter />
    </div>
  );
}
