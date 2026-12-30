import { useEffect } from 'react';
import { canonicalUrl, shareImageUrl, type PageSeo } from '../lib/seo';

const DEFAULT_IMAGE_ALT = 'RecipeHub — Cook with what you have.';

function setMeta(attribute: 'name' | 'property', key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function removeMeta(attribute: 'name' | 'property', key: string) {
  document.head.querySelector(`meta[${attribute}="${key}"]`)?.remove();
}

function setCanonical(href: string) {
  let element = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', 'canonical');
    document.head.appendChild(element);
  }
  element.setAttribute('href', href);
}

export function applyPageMeta(meta: PageSeo) {
  const path = meta.path ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const url = canonicalUrl(path);
  const image = shareImageUrl(meta.image);
  const imageAlt = meta.imageAlt ?? DEFAULT_IMAGE_ALT;
  const usesDefaultImage = image === shareImageUrl();

  document.title = meta.title;
  setMeta('name', 'description', meta.description);
  setMeta('name', 'robots', meta.noIndex ? 'noindex, nofollow' : 'index, follow');
  setCanonical(url);

  setMeta('property', 'og:title', meta.title);
  setMeta('property', 'og:description', meta.description);
  setMeta('property', 'og:url', url);
  setMeta('property', 'og:type', meta.type ?? 'website');
  setMeta('property', 'og:image', image);
  setMeta('property', 'og:image:alt', imageAlt);
  if (usesDefaultImage) {
    setMeta('property', 'og:image:type', 'image/png');
    setMeta('property', 'og:image:width', '1200');
    setMeta('property', 'og:image:height', '630');
  } else {
    removeMeta('property', 'og:image:type');
    removeMeta('property', 'og:image:width');
    removeMeta('property', 'og:image:height');
  }
  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', meta.title);
  setMeta('name', 'twitter:description', meta.description);
  setMeta('name', 'twitter:image', image);
}

/**
 * Keeps the document head in sync with the current page. Pass `null` to leave
 * the head alone (used by the layout route manager on dynamic public routes,
 * where the page itself owns the metadata).
 */
export function usePageMeta(meta: PageSeo | null) {
  const {
    title,
    description,
    path,
    image,
    imageAlt,
    type = 'website',
    noIndex = false,
  } = meta ?? {};

  useEffect(() => {
    if (!title || description === undefined) return;
    applyPageMeta({ title, description, path, image, imageAlt, type, noIndex });
  }, [title, description, path, image, imageAlt, type, noIndex]);
}

export function useJsonLd(id: string, data: Record<string, unknown> | null) {
  const json = data ? JSON.stringify(data) : null;

  useEffect(() => {
    const selector = `script[data-seo-id="${id}"]`;
    if (!json) {
      document.head.querySelector(selector)?.remove();
      return;
    }
    let element = document.head.querySelector<HTMLScriptElement>(selector);
    if (!element) {
      element = document.createElement('script');
      element.type = 'application/ld+json';
      element.dataset.seoId = id;
      document.head.appendChild(element);
    }
    element.textContent = json;

    return () => {
      element?.remove();
    };
  }, [id, json]);
}
