/** Canonical public link for a recipe, independent of the current query/hash. */
export function recipeShareUrl(slug: string, origin: string): string {
  return `${origin.replace(/\/+$/, '')}/recipes/${encodeURIComponent(slug)}`;
}

export function recipeShareMessage(title: string, url: string): string {
  return `${title} — ${url}`;
}

/** wa.me accepts a prefilled message and opens the native app on mobile or WhatsApp Web on desktop. */
export function whatsAppShareUrl(title: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(recipeShareMessage(title, url))}`;
}

export async function writeTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Permission denied / insecure context — try the legacy fallback below.
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}
