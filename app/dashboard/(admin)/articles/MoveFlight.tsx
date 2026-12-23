'use client';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FileText } from 'lucide-react';
import styles from './move.module.css';

export type Flight = { articleId: string; title: string; from: { top: number; left: number; width: number; height: number } };

const DURATION = 900;
const LONGEST = 2500;

/** The article is rendered as a table row and as a card; only one is displayed. */
export function visibleArticle(articleId: string): HTMLElement | null {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-article-id]'))
    .find((element) => element.dataset.articleId === articleId && element.getClientRects().length > 0) ?? null;
}

/** Carries a copy of the row from its old place to its new one while the page scrolls there. */
export default function MoveFlight({ flight, onLanded }: { flight: Flight; onLanded: () => void }) {
  const ghost = useRef<HTMLDivElement>(null);
  const landed = useRef(onLanded);
  useEffect(() => { landed.current = onLanded; }, [onLanded]);

  useEffect(() => {
    const target = visibleArticle(flight.articleId);
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    target?.scrollIntoView?.({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
    if (!target || calm) {
      landed.current();
      return;
    }

    let frame = 0;
    let lastTop = NaN;
    const start = performance.now();
    const step = (now: number) => {
      const element = ghost.current;
      const to = target.getBoundingClientRect();
      const elapsed = Math.max(0, now - start);
      const t = Math.min(1, elapsed / DURATION);
      const settled = Math.abs(to.top - lastTop) < 0.5;
      if (!element || !target.isConnected || (t === 1 && settled) || elapsed > LONGEST) {
        landed.current();
        return;
      }
      lastTop = to.top;
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      const mix = (a: number, b: number) => a + (b - a) * eased;
      element.style.width = `${mix(flight.from.width, to.width)}px`;
      element.style.height = `${mix(flight.from.height, to.height)}px`;
      element.style.transform = `translate(${mix(flight.from.left, to.left)}px, ${mix(flight.from.top, to.top)}px) scale(${1 + 0.025 * Math.sin(Math.PI * t)})`;
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [flight]);

  const { top, left, width, height } = flight.from;
  return createPortal(
    <div ref={ghost} className={styles.ghost} dir="rtl" aria-hidden="true" style={{ width, height, transform: `translate(${left}px, ${top}px)` }}>
      <FileText size={18} /><span>{flight.title}</span>
    </div>,
    document.body,
  );
}
