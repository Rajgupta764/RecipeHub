import { Outlet } from 'react-router-dom';
import { EmailVerificationBanner } from './EmailVerificationBanner';
import { Footer } from './Footer';
import { NavBar } from './NavBar';
import { ScrollToTop } from './ScrollToTop';

export function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-cream-warm">
      <ScrollToTop />
      <NavBar />
      <EmailVerificationBanner />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
