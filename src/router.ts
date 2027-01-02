import { useEffect, useState } from 'react';

// Hash routes, so the phone's back gesture moves between screens and a
// refresh keeps you where you were. No routing library needed.
//   #/                     home
//   #/results?<search>     results
//   #/recipe/<id>          recipe detail

export type Route =
  | { name: 'home' }
  | { name: 'results'; query: string }
  | { name: 'recipe'; id: number };

export function parseRoute(hash: string): Route {
  const h = hash.replace(/^#/, '');
  const recipe = /^\/recipe\/(\d{1,9})$/.exec(h);
  if (recipe) return { name: 'recipe', id: Number(recipe[1]) };
  if (h.startsWith('/results?')) return { name: 'results', query: h.slice('/results?'.length) };
  return { name: 'home' };
}

export const href = {
  home: () => '#/',
  results: (query: string) => `#/results?${query}`,
  recipe: (id: number) => `#/recipe/${id}`,
};

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseRoute(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

/** Back if there's somewhere to go back to in this app, otherwise home. */
export function goBack() {
  if (window.history.length > 1) window.history.back();
  else window.location.hash = href.home();
}
