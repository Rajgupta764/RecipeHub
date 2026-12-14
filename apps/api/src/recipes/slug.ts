/** URL-safe slug from a recipe title: "Veg Pulao" → "veg-pulao". */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 150);
}

/** `veg-pulao` + `-` + 4 hex chars → `veg-pulao-a3f2` (SCHEMA 4.5). */
export function slugWithSuffix(base: string): string {
  const suffix = Math.random().toString(16).slice(2, 6);
  return `${base}-${suffix}`;
}
