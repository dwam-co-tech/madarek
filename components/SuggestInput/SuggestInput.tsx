'use client';

import React from 'react';
import { Check, Plus, X } from 'lucide-react';
import { arabicKey, articlesLabel, matchOptions, personKey, similarOptions } from '@/app/lib/arabic-text';
import styles from './SuggestInput.module.css';

export type SuggestItem = { id?: number; name: string; detail?: string | null; count?: number };

type Row = { kind: 'option'; item: SuggestItem } | { kind: 'create'; item: SuggestItem };

type Props = {
  id: string;
  /** Used in accessible names and messages, e.g. «مؤلف». */
  noun: string;
  items: SuggestItem[];
  options: SuggestItem[];
  onChange: (items: SuggestItem[]) => void;
  /** Text typed but not yet chosen or added. */
  onPendingChange?: (text: string) => void;
  placeholder?: string;
  parse?: (text: string) => SuggestItem;
  /** Compare names as people, ignoring titles such as «د.». */
  person?: boolean;
  invalid?: boolean;
};

const plain = (text: string): SuggestItem => ({ name: text.replace(/\s+/g, ' ').trim() });

/** Multi-value field: type to filter known values, or add a new one on the spot. */
export default function SuggestInput({
  id, noun, items, options, onChange, onPendingChange, placeholder, parse = plain, person = false, invalid = false,
}: Props) {
  const [query, setQuery] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);

  const keyOf = person ? personKey : arabicKey;
  const draft = parse(query);
  const draftKey = keyOf(draft.name);
  const selectedKeys = new Set(items.map((item) => keyOf(item.name)));
  const available = options.filter((option) => !selectedKeys.has(keyOf(option.name)));
  const exact = draftKey ? options.find((option) => keyOf(option.name) === draftKey) : undefined;
  const alreadySelected = Boolean(draftKey) && selectedKeys.has(draftKey);

  const matches = matchOptions(available, query);
  const similar = draftKey && matches.length === 0 && !alreadySelected ? similarOptions(available, draft.name) : [];
  const createRow: Row[] = draftKey && !exact && !alreadySelected ? [{ kind: 'create', item: draft }] : [];
  const optionRows = (list: SuggestItem[]): Row[] => list.map((item) => ({ kind: 'option', item }));
  const rows: Row[] = matches.length
    ? [...optionRows(matches), ...createRow]
    : [...createRow, ...optionRows(similar)];

  const updateQuery = (text: string) => {
    setQuery(text);
    setActive(0);
    onPendingChange?.(text.trim());
  };

  const add = (item: SuggestItem) => {
    if (!selectedKeys.has(keyOf(item.name))) onChange([...items, item]);
    updateQuery('');
  };

  const move = (step: number) => {
    if (!rows.length) return;
    const next = (active + step + rows.length) % rows.length;
    setActive(next);
    listRef.current?.children[next]?.scrollIntoView?.({ block: 'nearest' });
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      else move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (open && rows[active]) add(rows[active].item);
    } else if ((event.key === '،' || event.key === ',') && draftKey) {
      event.preventDefault();
      add(exact ?? draft);
    } else if (event.key === 'Escape') {
      setOpen(false);
    } else if (event.key === 'Backspace' && !query && items.length) {
      onChange(items.slice(0, -1));
    }
  };

  // Leaving the field keeps clear input (a known or an unmistakably new value);
  // a partial match stays as text so a half-typed word is never stored.
  const onBlur = () => {
    setOpen(false);
    if (!query.trim()) return;
    if (alreadySelected || !draftKey) updateQuery('');
    else if (exact) add(exact);
    else if (!matches.length && !similar.length) add(draft);
  };

  const listId = `${id}-options`;
  const showList = open && (rows.length > 0 || alreadySelected);

  return (
    <div className={styles.wrap}>
      <div className={`${styles.box} ${invalid ? styles.boxInvalid : ''}`} onMouseDown={(event) => {
        if (event.target === event.currentTarget) { event.preventDefault(); inputRef.current?.focus(); }
      }}>
        {items.map((item, index) => (
          <span key={`${item.id ?? 'new'}-${item.name}`} className={item.id ? styles.chip : styles.chipNew}>
            <span>{item.name}{item.detail ? <>{' '}<small>{item.detail}</small></> : null}</span>
            {!item.id && <em>جديد</em>}
            <button type="button" aria-label={`إزالة ${item.name}`} onClick={() => onChange(items.filter((_, i) => i !== index))}><X size={14} /></button>
          </span>
        ))}
        <input
          ref={inputRef} id={id} value={query} autoComplete="off" maxLength={150}
          role="combobox" aria-expanded={showList} aria-controls={listId} aria-autocomplete="list" aria-invalid={invalid}
          aria-activedescendant={showList && rows[active] ? `${listId}-${active}` : undefined}
          placeholder={items.length ? 'أضف المزيد…' : placeholder}
          onChange={(event) => { updateQuery(event.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={onBlur} onKeyDown={onKeyDown}
        />
      </div>
      {showList && (
        <ul ref={listRef} id={listId} role="listbox" aria-label={`اقتراحات: ${noun}`} className={styles.list}
          // Keep focus in the input so scrolling or choosing never closes the list.
          onMouseDown={(event) => event.preventDefault()}>
          {rows.map((row, index) => (
            <li key={row.kind === 'create' ? 'create' : row.item.id ?? row.item.name} id={`${listId}-${index}`}
              role="option" aria-selected={index === active}
              className={`${row.kind === 'create' ? styles.create : styles.option} ${index === active ? styles.active : ''}`}
              onMouseMove={() => { if (index !== active) setActive(index); }} onClick={() => add(row.item)}>
              {row.kind === 'create'
                ? <><Plus size={16} /><span>إضافة «{row.item.name}»{row.item.detail ? <>{' '}<small>{row.item.detail}</small></> : null}</span></>
                : <>
                  <span>{row.item.name}{row.item.detail ? <>{' '}<small>{row.item.detail}</small></> : null}</span>
                  {similar.length > 0 && <b>هل تقصد هذا؟</b>}
                  {row.item.count ? <i>{articlesLabel(row.item.count)}</i> : null}
                </>}
            </li>
          ))}
          {rows.length === 0 && <li className={styles.note} role="presentation"><Check size={16} /> «{draft.name}» مضاف بالفعل</li>}
        </ul>
      )}
    </div>
  );
}
