/** Deterministic pantry parser (FEATURES C6) — used whenever the model is
 * unavailable (no key, quota, timeout) so `/ai/kitchen` always answers.
 *
 * Best-effort by design: strips amounts/units and splits on separators, then
 * leans on the existing exact → alias → trigram resolver for the rest.
 */
const MAX_ITEMS = 15;

const SEPARATOR = /[,;\n\r]+|\s+(?:and|with)\s+|\s*\/\s*/i;

const QUANTITY_WORDS =
  /^\s*(?:a\s+(?:few|little|couple|bit|pinch|dash|handful)|few|some|little|any|lots?\s+of|plenty\s+of|pinch\s+of|dash\s+of|rest\s+of)\s+/i;

const AMOUNT =
  /^\s*(?:\d+(?:[.,]\d+)?|½|¼|¾|⅓|⅔|one|two|three|four)\s*(?:cups?|tablespoons?|teaspoons?|tbsp|tsp|kg|kgs|grams?|g|ml|l|liters?|litres?|pieces?|pcs|cans?|packets?|packs?|bunch(?:es)?|cloves?|slices?|sticks?|bowls?|plates?)?\s*/i;

const PARENTHESES = /[[(].*?[\])]/g;

const LEADING_OF = /^(?:of|from|for)\s+/i;

/** Ingredient names from free text, lowercased, capped at MAX_ITEMS. */
export function fallbackParse(text: string): string[] {
  if (typeof text !== 'string' || text.trim() === '') return [];
  return text
    .split(SEPARATOR)
    .map((part) => part.replace(PARENTHESES, ' '))
    .map((part) => part.replace(QUANTITY_WORDS, ''))
    .map((part) => part.replace(AMOUNT, ''))
    .map((part) => part.replace(LEADING_OF, '').trim().toLowerCase())
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter((name) => name.length >= 2 && name.length <= 60)
    .slice(0, MAX_ITEMS);
}
