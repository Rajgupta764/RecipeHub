import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Smooth scroll-to-top on every route change (instant when reduced motion). */
export function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, left: 0, behavior: reduced ? 'auto' : 'smooth' });
  }, [pathname]);

  return null;
}
