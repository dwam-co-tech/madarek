'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Image from 'next/image';
import { ArrowDown, ArrowUp, ExternalLink, FolderOpen, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { Dossier, SaveDossierPayload } from '@/app/lib/dossiers.model';
import { createDossier, deleteDossier, DossierRequestError, getDossier, getDossiers, updateDossier } from '@/app/lib/dossiers.service';
import { getAllAdminArticles } from '@/app/lib/topics.service';
import type { TopicArticle } from '@/app/lib/topics.model';
import { arabicKey } from '@/app/lib/arabic-text';
import styles from '../issues.module.css';
import local from './dossiers.module.css';

type FormState = Omit<SaveDossierPayload, 'cover_image'>;
const emptyForm: FormState = { title: '', slug: '', intro: '', status: 'published', article_ids: [] };
const slugPattern = /^[a-z0-9\u0600-\u06FF]+(?:-[a-z0-9\u0600-\u06FF]+)*$/;
const SITE_URL = 'https://mdarek.net';

function errorMessage(error: unknown): string {
  return error instanceof DossierRequestError ? error.message : 'تعذر إتمام الطلب حالياً. حاول مرة أخرى.';
}

function issueLabel(article?: TopicArticle): string {
  const issue = article?.issue;
  if (!issue) return '';
  return issue.issue_number != null ? `العدد ${issue.issue_number}` : issue.title ?? '';
}

export default function DossiersPage() {
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [articles, setArticles] = useState<TopicArticle[]>([]);
  const [articlesState, setArticlesState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [search, setSearch] = useState('');
  const [cover, setCover] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Dossier | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setDossiers(await getDossiers());
    } catch (error) {
      setLoadError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadArticles = useCallback(async () => {
    setArticlesState('loading');
    try {
      setArticles(await getAllAdminArticles());
      setArticlesState('ready');
    } catch {
      setArticlesState('failed');
    }
  }, []);

  useEffect(() => { void load(); void loadArticles(); }, [load, loadArticles]);
  useEffect(() => {
    if (!cover) return;
    const url = URL.createObjectURL(cover);
    setLocalPreview(url);
    return () => { URL.revokeObjectURL(url); setLocalPreview(null); };
  }, [cover]);

  const openForm = (target: number | 'new', values: FormState, currentCover: string | null) => {
    setForm(values);
    setSearch('');
    setCover(null);
    setCoverUrl(currentCover);
    setRemoveCover(false);
    setActionError('');
    setFieldErrors({});
    setEditing(target);
  };

  const closeForm = () => {
    if (busy) return;
    setEditing(null);
    setActionError('');
    setFieldErrors({});
  };

  const startEdit = async (id: number) => {
    setBusy(true);
    setActionError('');
    try {
      const { dossier } = await getDossier(id);
      openForm(id, {
        title: dossier.title, slug: dossier.slug, intro: dossier.intro ?? '',
        status: dossier.status, article_ids: dossier.article_ids,
      }, dossier.cover_image);
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const toggleArticle = (id: number) => {
    setForm((previous) => ({
      ...previous,
      article_ids: previous.article_ids.includes(id)
        ? previous.article_ids.filter((item) => item !== id)
        : [...previous.article_ids, id],
    }));
  };

  const moveArticle = (index: number, direction: -1 | 1) => {
    setForm((previous) => {
      const next = [...previous.article_ids];
      const target = index + direction;
      if (target < 0 || target >= next.length) return previous;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...previous, article_ids: next };
    });
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = form.title.trim();
    const slug = form.slug.trim();
    const errors: Record<string, string[]> = {};
    if (!title || title.length > 255) errors.title = ['يرجى إدخال اسم لا يتجاوز 255 حرفاً.'];
    if (slug && (!slugPattern.test(slug) || slug.length > 255)) errors.slug = ['استخدم أحرفاً وأرقاماً وشرطات فقط في الرابط.'];
    if (cover && !['image/jpeg', 'image/png', 'image/webp'].includes(cover.type)) errors.cover_image = ['اختر صورة JPEG أو PNG أو WebP.'];
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setBusy(true);
    setActionError('');
    try {
      const payload = { ...form, title, slug, cover_image: cover ?? (removeCover ? null : undefined) };
      if (editing === 'new') await createDossier(payload);
      else if (typeof editing === 'number') await updateDossier(editing, payload);
      setEditing(null);
      await load();
    } catch (error) {
      setActionError(errorMessage(error));
      if (error instanceof DossierRequestError) setFieldErrors(error.errors);
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setActionError('');
    try {
      await deleteDossier(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const available = useMemo(() => {
    const query = arabicKey(search);
    return articles.filter((article) => !form.article_ids.includes(article.id)
      && (!query || arabicKey(`${article.title} ${issueLabel(article)}`).includes(query)));
  }, [articles, form.article_ids, search]);

  return (
    <div dir="rtl">
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>إدارة ملفات الأعداد</h1>
          <p className={local.note}>أنشئ الملف هنا أو من حقل «ملف العدد» داخل المقال، ويظهر في الموقع بمقالاته المنشورة.</p>
        </div>
        {!loading && !loadError && <button type="button" className={styles.addButton} onClick={() => openForm('new', { ...emptyForm, article_ids: [] }, null)}><Plus size={18} /> إضافة ملف عدد</button>}
      </div>

      {loading && <p role="status">جارٍ تحميل ملفات الأعداد...</p>}
      {loadError && <div className={local.error} role="alert">{loadError} <button type="button" onClick={() => void load()}>إعادة المحاولة</button></div>}
      {actionError && editing === null && !deleteTarget && <p className={local.error} role="alert">{actionError}</p>}
      {!loading && !loadError && (
        dossiers.length === 0 ? <div className={local.empty}><FolderOpen size={32} /><p>لا توجد ملفات أعداد بعد.</p></div> :
        <div className={`${styles.tableWrapper} ${local.tableWrapper}`}>
          <table className={styles.table}>
            <thead className={styles.thead}><tr><th className={styles.th}>الغلاف</th><th className={styles.th}>اسم الملف</th><th className={styles.th}>الرابط</th><th className={styles.th}>الحالة</th><th className={styles.th}>المقالات</th><th className={styles.th}>الإجراءات</th></tr></thead>
            <tbody>{dossiers.map((dossier) => <tr key={dossier.id} className={styles.row}>
              <td className={styles.td}>{dossier.cover_image ? <Image unoptimized width={48} height={48} className={local.thumbnail} src={dossier.cover_image} alt={`غلاف ${dossier.title}`} /> : '—'}</td>
              <td className={styles.td}>{dossier.title}</td><td className={styles.td} dir="ltr">{dossier.slug}</td>
              <td className={styles.td}><span className={dossier.status === 'published' ? local.published : local.draft}>{dossier.status === 'published' ? 'منشور' : 'مخفي'}</span></td>
              <td className={styles.td}>{dossier.article_ids.length}</td>
              <td className={styles.td}><div className={styles.actions}>
                {dossier.status === 'published' && dossier.article_ids.length > 0 && <a className={styles.iconBtn} href={`${SITE_URL}/dossiers/${encodeURIComponent(dossier.slug)}`} target="_blank" rel="noreferrer" aria-label={`عرض ${dossier.title} في الموقع`} title="عرض في الموقع"><ExternalLink size={18} /></a>}
                <button type="button" className={styles.iconBtn} aria-label={`تعديل ${dossier.title}`} title="تعديل" disabled={busy} onClick={() => void startEdit(dossier.id)}><Pencil size={18} /></button>
                <button type="button" className={styles.iconBtn} aria-label={`حذف ${dossier.title}`} title="حذف" disabled={busy} onClick={() => { setActionError(''); setDeleteTarget(dossier); }}><Trash2 size={18} /></button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
      )}

      {editing !== null && <div className={styles.modalOverlay}>
        <div className={`${styles.modal} ${local.modal}`} role="dialog" aria-modal="true" aria-labelledby="dossier-form-title">
          <h2 id="dossier-form-title" className={styles.modalTitle}>{editing === 'new' ? 'إضافة ملف عدد' : 'تعديل ملف العدد'}</h2>
          <form onSubmit={(event) => void save(event)} className={local.form}>
            <label className={styles.inputGroup}><span className={styles.label}>اسم الملف</span><input className={styles.input} value={form.title} maxLength={255} required onChange={(e) => setForm({ ...form, title: e.target.value })} />{fieldErrors.title && <span className={local.fieldError}>{fieldErrors.title[0]}</span>}</label>
            <label className={styles.inputGroup}><span className={styles.label}>الرابط (اختياري)</span><input className={styles.input} dir="ltr" value={form.slug} maxLength={255} placeholder="يُولَّد من الاسم" onChange={(e) => setForm({ ...form, slug: e.target.value })} />{fieldErrors.slug && <span className={local.fieldError}>{fieldErrors.slug[0]}</span>}</label>
            <label className={styles.inputGroup}><span className={styles.label}>مقدمة الملف (اختياري)</span><textarea className={styles.input} rows={3} value={form.intro} onChange={(e) => setForm({ ...form, intro: e.target.value })} />{fieldErrors.intro && <span className={local.fieldError}>{fieldErrors.intro[0]}</span>}</label>
            <label className={styles.inputGroup}><span className={styles.label}>الحالة</span><select className={styles.input} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as FormState['status'] })}><option value="published">منشور</option><option value="draft">مخفي</option></select></label>
            <div className={styles.inputGroup}><label className={styles.label} htmlFor="dossier-cover">صورة الغلاف (اختياري)</label>
              {(localPreview || (coverUrl && !removeCover && !cover)) && <Image unoptimized width={110} height={80} className={local.preview} src={localPreview ?? coverUrl!} alt="معاينة الغلاف" />}
              <input id="dossier-cover" className={styles.fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { setCover(e.target.files?.[0] ?? null); setRemoveCover(false); }} />
              {(cover || (coverUrl && !removeCover)) && <button type="button" className={styles.cancelBtn} onClick={() => { setCover(null); setRemoveCover(Boolean(coverUrl)); const input = document.getElementById('dossier-cover') as HTMLInputElement | null; if (input) input.value = ''; }}>إزالة الغلاف</button>}
              {fieldErrors.cover_image && <span className={local.fieldError}>{fieldErrors.cover_image[0]}</span>}
            </div>
            <div className={styles.inputGroup}>
              <span className={styles.label}>مقالات الملف</span>
              <div className={local.searchBox}><Search size={16} /><input aria-label="البحث في المقالات" value={search} placeholder="ابحث بعنوان المقال أو العدد..." onChange={(e) => setSearch(e.target.value)} /></div>
              <div className={local.articlePicker}>{articlesState === 'loading' ? <span role="status">جارٍ تحميل المقالات...</span>
                : articlesState === 'failed' ? <span role="alert">تعذر تحميل المقالات. <button type="button" onClick={() => void loadArticles()}>إعادة المحاولة</button></span>
                : available.length ? available.map((article) => <button type="button" key={article.id} className={local.articleOption} onClick={() => toggleArticle(article.id)}><span>{article.title}</span><small>{issueLabel(article)}</small></button>) : <span>لا توجد مقالات مطابقة.</span>}</div>
              {form.article_ids.length > 0 && <>
                <span className={styles.label}>المقالات المختارة بترتيب ظهورها</span>
                <ol className={local.selected}>{form.article_ids.map((id, index) => {
                  const article = articles.find((item) => item.id === id);
                  return <li key={id}><span>{article?.title ?? `#${id}`} <small>{issueLabel(article)}</small></span><div className={styles.actions}>
                    <button type="button" className={styles.iconBtn} aria-label={`تقديم ${article?.title ?? id}`} disabled={index === 0} onClick={() => moveArticle(index, -1)}><ArrowUp size={16} /></button>
                    <button type="button" className={styles.iconBtn} aria-label={`تأخير ${article?.title ?? id}`} disabled={index === form.article_ids.length - 1} onClick={() => moveArticle(index, 1)}><ArrowDown size={16} /></button>
                    <button type="button" className={styles.iconBtn} aria-label={`إزالة ${article?.title ?? id}`} onClick={() => toggleArticle(id)}><Trash2 size={16} /></button>
                  </div></li>;
                })}</ol>
              </>}
              {Object.keys(fieldErrors).filter((field) => field.startsWith('article_ids')).map((field) => <span key={field} className={local.fieldError}>{fieldErrors[field][0]}</span>)}
            </div>
            {actionError && <p className={local.error} role="alert">{actionError}</p>}
            <div className={styles.modalActions}><button type="button" className={styles.cancelBtn} disabled={busy} onClick={closeForm}>إلغاء</button><button type="submit" className={styles.saveBtn} disabled={busy}>{busy ? 'جارٍ الحفظ...' : 'حفظ الملف'}</button></div>
          </form>
        </div>
      </div>}

      {deleteTarget && <div className={styles.modalOverlay}><div className={styles.modal} role="alertdialog" aria-modal="true" aria-labelledby="dossier-delete-title">
        <h2 id="dossier-delete-title" className={styles.modalTitle}>حذف ملف العدد</h2>
        <p className={styles.confirmText}>سيُحذف ملف «{deleteTarget.title}»، وتبقى مقالاته كما هي.</p>
        {actionError && <p className={local.error} role="alert">{actionError}</p>}
        <div className={styles.modalActions}><button type="button" className={styles.cancelBtn} disabled={busy} onClick={() => { setDeleteTarget(null); setActionError(''); }}>إلغاء</button><button type="button" className={styles.saveBtn} disabled={busy} onClick={() => void confirmDelete()}>{busy ? 'جارٍ الحذف...' : 'تأكيد الحذف'}</button></div>
      </div></div>}
    </div>
  );
}
