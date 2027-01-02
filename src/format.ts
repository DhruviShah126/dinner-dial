const FRACTIONS: [number, string][] = [
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
];

/** 1.5 → "1½", 0.333 → "⅓", 400 → "400", 2.4 → "2.4". */
export function formatAmount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 20) return String(Math.round(n));
  const whole = Math.floor(n);
  const rest = n - whole;
  if (rest < 0.04) return String(whole);
  if (rest > 0.96) return String(whole + 1);
  for (const [value, glyph] of FRACTIONS) {
    if (Math.abs(rest - value) < 0.04) return whole ? `${whole}${glyph}` : glyph;
  }
  return String(Math.round(n * 10) / 10);
}

/** Scales an amount from the recipe's servings to the chosen servings. */
export function scaleAmount(amount: number | null, from: number | null, to: number): number | null {
  if (amount === null || !from || from <= 0) return amount;
  return (amount * to) / from;
}
