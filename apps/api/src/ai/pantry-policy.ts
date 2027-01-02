const normalize = (name: string): string => name.trim().toLowerCase().replace(/\s+/g, ' ');

export const PANTRY_VARIANTS: Record<string, readonly string[]> = {
  rice: ['Basmati Rice'],
  'basmati rice': ['Rice'],
};

const NON_BASIC_SPICES = new Set([
  'green chilli',
  'green chili',
  'curry leaves',
  'mint',
  'saffron',
  'basil',
  'parsley',
  'dill',
]);

const BASIC_SPICE_NAMES = new Set([
  'black pepper',
  'red chilli powder',
  'turmeric',
  'cumin',
  'coriander powder',
  'garam masala',
  'paprika',
  'cinnamon',
  'clove',
  'cardamom',
  'bay leaf',
  'mustard seeds',
  'fennel seeds',
  'chilli flakes',
  'nutmeg',
  'asafoetida',
  'dry mango powder',
  'chaat masala',
  'black salt',
  'star anise',
  'sambar powder',
  'coriander seeds',
  'dry red chilli',
  'kasuri methi',
  'fenugreek seeds',
  'nigella seeds',
  'poppy seeds',
  'black cardamom',
  'oregano',
  'thyme',
  'rosemary',
  'sage',
]);

export function isBasicSpice(name: string, category?: string | null): boolean {
  const normalized = normalize(name);
  if (!normalized || NON_BASIC_SPICES.has(normalized)) return false;
  return category?.trim().toLowerCase() === 'spice' || BASIC_SPICE_NAMES.has(normalized);
}
