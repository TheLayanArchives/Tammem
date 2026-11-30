import { Outlet } from 'react-router-dom';
import PublicHeader from './PublicHeader';
import PublicFooter from './PublicFooter';

/* Frame for public pages (Landing, and later Login / Sign up):
   public header + the page + public footer.
   It is separate from AppLayout, so the signed-in pages are untouched. */
export default function PublicLayout() {
  return (
    <div className="app-shell public-shell">
      <PublicHeader />
      <main className="app-shell__main">
        <Outlet />
      </main>
      <PublicFooter />
    </div>
  );
}
