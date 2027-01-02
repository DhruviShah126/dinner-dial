import { describe, expect, it } from 'vitest';
import { formatAmount, scaleAmount } from './format';
import { parseRoute } from './router';
import { DEFAULT_STATE, chipsFor, summary, toQuery, withoutFilter } from './search';

describe('toQuery', () => {
  it('only includes settings for the modes that are on', () => {
    const s = { ...DEFAULT_STATE, modes: ['quick' as const], cuisines: ['thai' as const], ingredients: ['tofu'] };
    expect(toQuery(s)).toBe('maxTime=30');
  });

  it('combines modes', () => {
    const s = { ...DEFAULT_STATE, q: ' curry ', modes: ['healthy' as const, 'cuisine' as const], cuisines: ['thai' as const, 'indian' as const] };
    expect(new URLSearchParams(toQuery(s)).get('cuisines')).toBe('thai,indian');
    expect(toQuery(s)).toContain('minProtein=25');
    expect(new URLSearchParams(toQuery(s)).get('q')).toBe('curry');
  });

  it('is empty when nothing is chosen', () => {
    expect(toQuery(DEFAULT_STATE)).toBe('');
    expect(toQuery({ ...DEFAULT_STATE, modes: ['cuisine'] })).toBe('');
  });
});

describe('chips', () => {
  it('labels each filter and removes one at a time', () => {
    const q = 'minProtein=25&maxCalories=600&cuisines=thai,middle%20eastern&maxTime=30';
    expect(chipsFor(q).map((c) => c.label)).toEqual(['Protein ≥ 25 g', '≤ 600 kcal', 'Thai, Middle Eastern', 'Under 30 min']);
    expect(withoutFilter(q, 'maxTime')).not.toContain('maxTime');
  });

  it('summarises the Find button', () => {
    expect(summary({ ...DEFAULT_STATE, modes: ['healthy', 'quick'] })).toBe('Healthy + Quick');
  });
});

describe('parseRoute', () => {
  it.each([
    ['', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/results?q=dal', { name: 'results', query: 'q=dal' }],
    ['#/recipe/123', { name: 'recipe', id: 123 }],
    ['#/recipe/abc', { name: 'home' }],
    ['#/anything', { name: 'home' }],
  ])('%s', (hash, expected) => {
    expect(parseRoute(hash)).toEqual(expected);
  });
});

describe('amounts', () => {
  it.each([
    [1.5, '1½'],
    [0.333, '⅓'],
    [0.25, '¼'],
    [2, '2'],
    [2.4, '2.4'],
    [400, '400'],
    [0, ''],
  ])('%s → %s', (n, out) => {
    expect(formatAmount(n)).toBe(out);
  });

  it('scales from the recipe servings', () => {
    expect(scaleAmount(3, 2, 4)).toBe(6);
    expect(scaleAmount(null, 2, 4)).toBeNull();
    expect(scaleAmount(3, null, 4)).toBe(3);
  });
});
