import { useEffect, useRef, useState } from 'react';

/**
 * Visibilité à l'écran, avec un seul IntersectionObserver partagé par toute la page : sert à
 * mettre en pause les animations des cosmétiques hors écran (aucun coût quand on ne les voit pas).
 */
type Listener = (visible: boolean) => void;
let observer: IntersectionObserver | null = null;
const listeners = new WeakMap<Element, Listener>();

function shared(): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null;
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) listeners.get(e.target)?.(e.isIntersecting);
    },
    { rootMargin: '80px' },
  );
  return observer;
}

export function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    const obs = shared();
    if (!el || !obs) {
      setVisible(true);
      return;
    }
    listeners.set(el, setVisible);
    obs.observe(el);
    return () => {
      obs.unobserve(el);
      listeners.delete(el);
    };
  }, []);
  return [ref, visible] as const;
}
