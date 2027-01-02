// Search rules shared by the app and the Worker, so they can't drift apart.

export const CUISINES = [
  'indian',
  'thai',
  'mexican',
  'italian',
  'chinese',
  'japanese',
  'korean',
  'mediterranean',
  'middle eastern',
  'greek',
  'french',
  'american',
] as const;

export type Cuisine = (typeof CUISINES)[number];

export const MAX_INGREDIENTS = 10;
export const MAX_INGREDIENT_LENGTH = 40;

/** Letters (any language), spaces, hyphens and apostrophes only. */
export function isValidIngredient(text: string): boolean {
  return text.length <= MAX_INGREDIENT_LENGTH && /^[\p{L}][\p{L} '\-]*$/u.test(text);
}

/** "middle eastern" → "Middle Eastern" */
export const titleCase = (s: string) => s.replace(/\b\w/g, (m) => m.toUpperCase());
