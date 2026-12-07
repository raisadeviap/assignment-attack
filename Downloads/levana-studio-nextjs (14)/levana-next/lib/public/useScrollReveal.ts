"use client";
import { useEffect } from 'react';

/**
 * Scroll motion for the public website (no per-page markup needed).
 *
 * - Blocks & cards: fade + short rise when they enter from below (scrolling down),
 *   fade + short drop when they enter from above (scrolling up). They reset once
 *   fully off-screen, so the motion plays again every time they come back.
 * - Titles (h1/h2): a mask reveal; an <em> inside the title follows with a soft
 *   focus-in. Same direction awareness.
 * - Cards in a grid are staggered per column.
 * - Uses CSS animations (not transitions) so components keep their own hover transitions.
 * - Elements loaded later (API data, quiz bubbles) are picked up by a MutationObserver.
 * - Honours "reduce motion".
 */
const ROOTS = 'main.levana-main, footer.levana-footer';
const BLOCKS = '.container-page > *';
const GRID_ITEMS = '.grid > *';
const TITLES = 'h1, h2';

type Kind = 'block' | 'title';

export default function useScrollReveal(enabled: boolean, key: string) {
  useEffect(() => {
    const roots = [...document.querySelectorAll<HTMLElement>(ROOTS)];
    if (!enabled || !roots.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;

    const html = document.documentElement;
    // direction of the latest scroll: decides whether things rise (down) or drop (up)
    let lastY = window.scrollY;
    let dir: 'down' | 'up' = 'down';
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - lastY) > 2) dir = y > lastY ? 'down' : 'up';
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    const visible = new WeakMap<Element, boolean>();
    const shownAt = new WeakMap<Element, number>();
    const kinds = new WeakMap<Element, Kind>();

    const show = (el: HTMLElement, from: 'below' | 'above' | 'none') => {
      shownAt.set(el, performance.now());
      el.dataset.revealFrom = from;
      // restart the CSS animation
      el.classList.remove('rv-in');
      void el.offsetWidth;
      el.classList.add('rv-in');
    };
    const hide = (el: HTMLElement) => el.classList.remove('rv-in');

    const io = new IntersectionObserver(
      (entries) => {
        onScroll(); // make sure the direction is current even if the scroll event comes later
        for (const e of entries) {
          const el = e.target as HTMLElement;
          const vh = e.rootBounds?.height || window.innerHeight;
          const enough = e.intersectionRatio >= 0.12 || e.intersectionRect.height >= 24;
          if (e.isIntersecting && enough && !visible.get(el)) {
            visible.set(el, true);
            show(el, dir === 'up' ? 'above' : 'below');
          } else if (!e.isIntersecting && visible.get(el)) {
            // The entry animation itself (clip-path / translate) can make the browser
            // report "not intersecting" for a moment — only reset when the element is
            // really off-screen, judged by its box, and not mid-animation.
            const r = el.getBoundingClientRect();
            const animating = performance.now() - (shownAt.get(el) || 0) < 1100;
            const offScreen = r.bottom < -40 || r.top > vh + 40;
            if (!offScreen || (animating && r.bottom > -120 && r.top < vh + 120)) continue;
            visible.set(el, false);
            hide(el);
          }
        }
      },
      { threshold: Array.from({ length: 41 }, (_, i) => i / 40) },
    );

    const skip = (el: HTMLElement) =>
      !!el.closest('[data-no-reveal]') ||
      el.closest('.fixed, [role="dialog"]') !== null ||
      getComputedStyle(el).position === 'fixed';

    const mark = (el: HTMLElement, kind: Kind, delay = 0) => {
      if (kinds.has(el) || skip(el)) return;
      kinds.set(el, kind);
      el.dataset.reveal = kind;
      if (delay) el.style.setProperty('--reveal-delay', `${delay}ms`);
      const r = el.getBoundingClientRect();
      // already on screen: blocks stay put (no flash); titles still play their reveal
      if (r.top < window.innerHeight && r.bottom > 0) {
        visible.set(el, true);
        if (kind === 'title') show(el, 'below');
        else { el.dataset.revealFrom = 'none'; el.classList.add('rv-in'); }
      }
      io.observe(el);
    };

    // a block holding a title: the title gets its own reveal, the text around it follows
    const markAroundTitle = (el: HTMLElement, depth: number) => {
      [...el.children].forEach((child, i) => {
        const c = child as HTMLElement;
        if (c.matches(TITLES)) return;
        if (c.querySelector(TITLES)) {
          if (depth > 0) markAroundTitle(c, depth - 1);
          return;
        }
        if (c.matches('.grid') || c.querySelector('.grid')) return;
        mark(c, 'block', 120 + Math.min(i, 3) * 60);
      });
    };

    // React may reuse a DOM node and rewrite its className (e.g. a "loading…" box that
    // becomes the real content). That wipes `rv-in` and would leave the element
    // invisible — put it back (and replay the entry) for anything currently on screen.
    const repair = (el: HTMLElement) => {
      if (!kinds.has(el) || el.classList.contains('rv-in')) return;
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) {
        visible.set(el, true);
        show(el, 'below');
      } else {
        visible.set(el, false);
      }
    };

    const scan = () => {
      for (const root of roots) {
        root.querySelectorAll<HTMLElement>('[data-reveal]').forEach(repair);
        root.querySelectorAll<HTMLElement>(GRID_ITEMS).forEach((el) => {
          if (el.closest('.grid > * .grid')) return;
          const grid = el.parentElement as HTMLElement;
          const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length || 1;
          const idx = [...grid.children].indexOf(el);
          mark(el, 'block', Math.min(idx % cols, 4) * 70);
        });
        root.querySelectorAll<HTMLElement>(BLOCKS).forEach((el) => {
          if (el.matches('.grid') || el.querySelector('.grid')) return;
          if (el.matches(TITLES)) return;
          if (el.querySelector(TITLES)) markAroundTitle(el, 2);
          else mark(el, 'block');
        });
        root.querySelectorAll<HTMLElement>(TITLES).forEach((el) => mark(el, 'title'));
      }
    };

    let raf = 0;
    const mo = new MutationObserver((records) => {
      for (const rec of records) {
        if (rec.type === 'attributes' && (rec.target as HTMLElement).dataset?.reveal) repair(rec.target as HTMLElement);
      }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(scan);
    });
    // Start only after hydration, so React never sees attributes it did not render.
    let timer = 0;
    const start = () => {
      timer = window.setTimeout(() => {
        html.classList.add('reveal-ready');
        scan();
        roots.forEach((r) => mo.observe(r, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }));
      }, 40);
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('load', start);
      window.removeEventListener('scroll', onScroll);
      mo.disconnect();
      io.disconnect();
      cancelAnimationFrame(raf);
      html.classList.remove('reveal-ready');
      for (const root of roots) {
        root.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
          el.removeAttribute('data-reveal');
          el.removeAttribute('data-reveal-from');
          el.classList.remove('rv-in');
          el.style.removeProperty('--reveal-delay');
        });
      }
    };
  }, [enabled, key]);
}
