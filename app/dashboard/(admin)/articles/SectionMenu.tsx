'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Search } from 'lucide-react';
import { arabicKey } from '@/app/lib/arabic-text';
import styles from './move.module.css';

export type SectionChoice = { id: number; title: string; hidden: boolean };

const GAP = 8;

/** Searchable list of the issue's sections, attached to the button that opened it. */
export default function SectionMenu({ anchor, articleTitle, sections, currentId, onPick, onClose }: {
  anchor: HTMLElement;
  articleTitle: string;
  sections: SectionChoice[];
  currentId: number;
  onPick: (sectionId: number) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const opensUp = useRef<boolean | null>(null); // decided once, so the menu does not jump while searching

  const visible = useMemo(() => {
    const words = arabicKey(query).split(' ').filter(Boolean);
    return sections.filter((section) => words.every((word) => arabicKey(section.title).includes(word)));
  }, [sections, query]);
  const choices = visible.filter((section) => section.id !== currentId);
  const active = choices.find((section) => section.id === activeId) ?? (query.trim() ? choices[0] : undefined);

  // Follow the button while the page scrolls; open upwards when there is no room below.
  useLayoutEffect(() => {
    const place = () => {
      const menu = box.current;
      if (!menu) return;
      const button = anchor.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = menu;
      const below = button.bottom + GAP;
      opensUp.current ??= below + height > window.innerHeight - GAP && button.top - GAP >= height;
      const top = opensUp.current ? button.top - GAP - height : below;
      menu.style.top = `${Math.max(GAP, Math.min(top, window.innerHeight - height - GAP))}px`;
      menu.style.left = `${Math.max(GAP, Math.min(button.right - width, document.documentElement.clientWidth - width - GAP))}px`;
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor, visible.length]);

  useEffect(() => {
    // On touch screens focusing the search would open the keyboard over the list.
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    (touch ? box.current : input.current)?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !anchor.contains(target)) onClose();
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [anchor, onClose]);

  useEffect(() => {
    if (active) document.getElementById(`move-section-${active.id}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      onClose();
      anchor.focus({ preventScroll: true });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (active && !event.nativeEvent.isComposing) onPick(active.id);
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && choices.length) {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const index = active ? choices.indexOf(active) : step === 1 ? -1 : 0;
      setActiveId(choices[(index + step + choices.length) % choices.length].id);
    }
  };

  return createPortal(
    <div ref={box} className={styles.menu} dir="rtl" role="dialog" aria-label={`نقل «${articleTitle}» إلى قسم آخر`} tabIndex={-1} onKeyDown={onKeyDown}>
      <p className={styles.menuTitle}>نقل إلى قسم</p>
      <div className={styles.search}>
        <Search size={16} aria-hidden="true" />
        <input ref={input} type="text" role="combobox" aria-label="ابحث عن قسم" aria-expanded="true" aria-controls="move-section-list"
          aria-autocomplete="list" aria-activedescendant={active ? `move-section-${active.id}` : undefined}
          autoComplete="off" placeholder="اكتب جزءًا من اسم القسم…" value={query}
          onChange={(event) => { setQuery(event.target.value); setActiveId(null); }} />
      </div>
      <ul id="move-section-list" role="listbox" aria-label="أقسام العدد" className={styles.list}>
        {visible.map((section) => {
          const current = section.id === currentId;
          return (
            <li key={section.id} id={`move-section-${section.id}`} role="option" aria-selected={current} aria-disabled={current}
              className={`${styles.option} ${current ? styles.current : ''} ${active?.id === section.id ? styles.active : ''}`}
              onPointerMove={() => { if (!current && activeId !== section.id) setActiveId(section.id); }}
              onClick={() => { if (!current) onPick(section.id); }}>
              <span>{section.title}</span>
              {current ? <small><Check size={14} aria-hidden="true" /> القسم الحالي</small> : section.hidden && <small>غير ظاهر في الموقع</small>}
            </li>
          );
        })}
      </ul>
      {visible.length === 0 && <p className={styles.empty} role="status">لا يوجد قسم بهذا الاسم في العدد.</p>}
    </div>,
    document.body,
  );
}
