/**
 * Second check on top of Spoonacular's diet=vegetarian filter: hide any recipe
 * whose title or ingredients mention meat, fish or common hidden animal
 * products. Eggs and dairy are fine (lacto-ovo vegetarian).
 */

const BLOCKED: string[] = [
  // meat and poultry
  'chicken', 'beef', 'pork', 'bacon', 'ham', 'lamb', 'mutton', 'veal', 'turkey', 'duck', 'goose',
  'venison', 'sausage', 'chorizo', 'pepperoni', 'salami', 'prosciutto', 'pancetta', 'guanciale',
  'meatball', 'brisket', 'lard', 'suet', 'tallow', 'bone broth',
  // fish and seafood
  'fish', 'salmon', 'tuna', 'cod', 'tilapia', 'halibut', 'trout', 'sardine', 'anchovy', 'anchovies',
  'mackerel', 'shrimp', 'prawn', 'crab', 'lobster', 'scallop', 'clam', 'mussel', 'oyster', 'squid',
  'calamari', 'octopus', 'caviar', 'roe', 'bonito', 'dashi',
  // hidden animal products
  'gelatin', 'gelatine', 'fish sauce', 'oyster sauce', 'worcestershire', 'chicken stock',
  'chicken broth', 'beef stock', 'beef broth', 'rennet', 'isinglass',
];

// Vegetarian phrases that contain a blocked word; removed before checking.
// ("steak" and "mince" aren't blocked at all: cauliflower steak, mince the garlic.)
const ALLOWED_PHRASES: string[] = [
  'vegetable stock', 'vegetable broth', 'veggie stock', 'vegan worcestershire', 'vegetarian worcestershire',
  'mushroom oyster sauce', 'vegetarian oyster sauce', 'vegan fish sauce', 'vegetarian fish sauce',
  'oyster mushroom', 'chickpea', 'chickpeas', 'hamburger bun', 'graham', 'shamrock', 'codfish-free',
  'vegan sausage', 'vegetarian sausage', 'plant-based sausage', 'veggie sausage', 'meatless', 'no-chicken',
  'vegan gelatin', 'agar',
];

// Longest first, so "fish sauce" is reported rather than "fish".
const blockedRe = new RegExp(`\\b(${[...BLOCKED].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})s?\\b`, 'i');

/** Returns the first blocked term found, or undefined if the text looks vegetarian. */
export function nonVegTerm(text: string): string | undefined {
  let t = ` ${text.toLowerCase()} `;
  for (const phrase of ALLOWED_PHRASES) t = t.split(phrase).join(' ');
  const m = blockedRe.exec(t);
  return m ? m[1].toLowerCase() : undefined;
}

export function firstNonVeg(texts: Iterable<string>): string | undefined {
  for (const text of texts) {
    const hit = nonVegTerm(text);
    if (hit) return hit;
  }
  return undefined;
}
