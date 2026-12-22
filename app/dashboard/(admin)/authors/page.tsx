'use client';

import React, { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, CircleAlert, LoaderCircle, Pencil, Plus, Search, Trash2, UserRoundPen, X } from 'lucide-react';
import { articlesLabel, matchOptions, personKey, splitAuthor } from '../../../lib/arabic-text';
import type { Author } from '../../../lib/authors.model';
import { createAuthor, deleteAuthor, getAuthors, updateAuthor } from '../../../lib/authors.service';
import styles from './authors.module.css';

type Notice = { type: 'success' | 'error'; message: string } | null;

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'تعذر إتمام الطلب حاليًا. حاول مرة أخرى.';

const initialOf = (name: string) => name.replace(/^(?:(?:[أدم]\.|الشيخ)\s*)+/, '').charAt(0) || '؟';

export default function AuthorsPage() {
  const [authors, setAuthors] = useState<Author[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [editing, setEditing] = useState<{ id: number; name: string; country: string } | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const nameRef = React.useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setAuthors(await getAuthors());
    } catch (error) {
      setLoadError(messageOf(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const countries = useMemo(
    () => [...new Set(authors.map((author) => author.country).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b, 'ar')),
    [authors],
  );
  const visible = useMemo(
    () => (search.trim()
      ? matchOptions(authors.map((author) => ({ name: author.name, detail: author.country, author })), search).map((entry) => entry.author)
      : authors),
    [authors, search],
  );
  const draft = splitAuthor(name);
  const duplicate = draft.name ? authors.find((author) => personKey(author.name) === personKey(draft.name)) : undefined;

  const run = async (action: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      setNotice({ type: 'success', message: await action() });
    } catch (error) {
      setNotice({ type: 'error', message: messageOf(error) });
    } finally {
      setBusy(false);
    }
  };

  const sorted = (list: Author[]) =>
    [...list].sort((a, b) => personKey(a.name).localeCompare(personKey(b.name), 'ar'));

  const submitNew = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.name || duplicate) return;
    void run(async () => {
      const { author } = await createAuthor({ name: draft.name, country: country.trim() || draft.detail });
      setAuthors((previous) => sorted([...previous, author]));
      setName('');
      setCountry('');
      nameRef.current?.focus();
      return `تمت إضافة «${author.name}».`;
    });
  };

  const submitEdit = (event: FormEvent) => {
    event.preventDefault();
    if (!editing?.name.trim()) return;
    void run(async () => {
      const { author } = await updateAuthor(editing.id, { name: editing.name.trim(), country: editing.country.trim() || null });
      setAuthors((previous) => sorted(previous.map((item) => (item.id === author.id ? author : item))));
      setEditing(null);
      return `تم حفظ «${author.name}» وتحديث الاسم في مقالاته.`;
    });
  };

  const remove = (author: Author) => run(async () => {
    setConfirmingId(null);
    await deleteAuthor(author.id);
    setAuthors((previous) => previous.filter((item) => item.id !== author.id));
    return `تم حذف «${author.name}».`;
  });

  return (
    <div className={styles.page} dir="rtl">
      <header className={styles.header}>
        <div>
          <h1>إدارة المؤلفين</h1>
          <p>الأسماء هنا تظهر كاقتراحات أثناء كتابة المقال. تعديل الاسم يحدّثه في كل مقالاته.</p>
        </div>
        {!loading && !loadError && <span className={styles.total}><strong>{authors.length}</strong> مؤلف</span>}
      </header>

      <form className={styles.addCard} onSubmit={submitNew}>
        <div className={styles.field}>
          <label htmlFor="new-author-name">اسم المؤلف</label>
          <input ref={nameRef} id="new-author-name" value={name} maxLength={150} autoComplete="off" placeholder="مثال: د. محمد أبو عمر"
            aria-invalid={Boolean(duplicate)} onChange={(event) => setName(event.target.value)} />
        </div>
        <div className={styles.field}>
          <label htmlFor="new-author-country">البلد <small>اختياري</small></label>
          <input id="new-author-country" value={country} maxLength={100} list="author-countries" placeholder="مثال: مصر" onChange={(event) => setCountry(event.target.value)} />
        </div>
        <button type="submit" className={styles.primary} disabled={busy || !draft.name || Boolean(duplicate)}><Plus size={18} /> إضافة مؤلف</button>
        {duplicate && <p className={styles.fieldError} role="alert">هذا المؤلف مسجل بالفعل باسم «{duplicate.name}».</p>}
        <datalist id="author-countries">{countries.map((value) => <option key={value} value={value} />)}</datalist>
      </form>

      {notice && (
        <div className={notice.type === 'success' ? styles.success : styles.error} role={notice.type === 'error' ? 'alert' : 'status'}>
          {notice.type === 'success' ? <CheckCircle2 size={19} /> : <CircleAlert size={19} />}<span>{notice.message}</span>
          <button type="button" aria-label="إغلاق الرسالة" onClick={() => setNotice(null)}><X size={16} /></button>
        </div>
      )}

      <section className={styles.listCard}>
        <div className={styles.search}>
          <Search size={18} />
          <input type="search" aria-label="البحث في المؤلفين" value={search} placeholder="ابحث بالاسم أو البلد…" onChange={(event) => setSearch(event.target.value)} />
          {search.trim() && <span>{visible.length} نتيجة</span>}
        </div>

        {loading && <p className={styles.state} role="status"><LoaderCircle className={styles.spin} size={24} /> جارٍ تحميل المؤلفين…</p>}
        {loadError && <div className={styles.state} role="alert"><CircleAlert size={24} /> {loadError} <button type="button" onClick={() => void load()}>إعادة المحاولة</button></div>}
        {!loading && !loadError && visible.length === 0 && (
          <p className={styles.state}><UserRoundPen size={26} /> {authors.length ? 'لا يوجد مؤلف مطابق لبحثك.' : 'لا يوجد مؤلفون بعد. أضف أول مؤلف من الأعلى.'}</p>
        )}

        <ul className={styles.list}>
          {visible.map((author) => (
            <li key={author.id}>
              {editing?.id === author.id ? (
                <form className={styles.editRow} onSubmit={submitEdit}>
                  <input aria-label="تعديل الاسم" autoFocus value={editing.name} maxLength={150} required onChange={(event) => setEditing({ ...editing, name: event.target.value })} />
                  <input aria-label="تعديل البلد" value={editing.country} maxLength={100} list="author-countries" placeholder="البلد" onChange={(event) => setEditing({ ...editing, country: event.target.value })} />
                  <button type="submit" className={styles.primary} disabled={busy}>حفظ</button>
                  <button type="button" className={styles.secondary} disabled={busy} onClick={() => setEditing(null)}>إلغاء</button>
                </form>
              ) : (
                <>
                  <span className={styles.avatar} aria-hidden="true">{initialOf(author.name)}</span>
                  <div className={styles.identity}><strong>{author.name}</strong><small>{author.country || 'بدون بلد'}</small></div>
                  <span className={author.articles_count ? styles.count : styles.countEmpty}>{author.articles_count ? articlesLabel(author.articles_count) : 'لا مقالات'}</span>
                  {confirmingId === author.id ? (
                    <div className={styles.confirm} role="group" aria-label={`تأكيد حذف ${author.name}`}>
                      <span>حذف نهائي؟</span>
                      <button type="button" className={styles.danger} disabled={busy} onClick={() => void remove(author)}>حذف</button>
                      <button type="button" className={styles.secondary} disabled={busy} onClick={() => setConfirmingId(null)}>تراجع</button>
                    </div>
                  ) : (
                    <div className={styles.actions}>
                      <button type="button" aria-label={`تعديل ${author.name}`} title="تعديل" disabled={busy} onClick={() => { setConfirmingId(null); setEditing({ id: author.id, name: author.name, country: author.country ?? '' }); }}><Pencil size={17} /></button>
                      <button type="button" aria-label={`حذف ${author.name}`} disabled={busy || Boolean(author.articles_count)}
                        title={author.articles_count ? 'لا يمكن حذف مؤلف له مقالات' : 'حذف'} onClick={() => setConfirmingId(author.id)}><Trash2 size={17} /></button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
