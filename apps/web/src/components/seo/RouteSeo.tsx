import { useLocation } from 'react-router-dom';
import { usePageMeta } from '../../hooks/usePageMeta';
import { getStaticRouteSeo } from '../../lib/seo';

/**
 * Applies metadata for static, private, auth and unknown routes. Dynamic
 * public routes (/recipes/:slug, /kitchens/:slug, /profile/:username) return
 * null here so their pages can publish richer, data-driven metadata.
 */
export function RouteSeo() {
  const { pathname } = useLocation();
  const seo = getStaticRouteSeo(pathname);
  usePageMeta(seo ? { ...seo, path: pathname } : null);
  return null;
}
