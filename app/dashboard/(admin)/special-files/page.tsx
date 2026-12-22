'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, Download, ExternalLink, Eye, EyeOff, FileText, LoaderCircle, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { arabicKey } from '../../../lib/arabic-text';
import type { SpecialFile } from '../../../lib/special-files.model';
import { deleteSpecialFile, getSpecialFiles, saveSpecialFile } from '../../../lib/special-files.service';
import FileForm, { formatSize, messageOf } from './FileForm';
import styles from './special-files.module.css';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://mdarek.net';

export default function SpecialFilesPage() {
  const [files, setFiles] = useState<SpecialFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [form, setForm] = useState<{ key: number; file: SpecialFile | null } | null>(null);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const loaded = await getSpecialFiles();
      setFiles(loaded);
      if (loaded.length === 0) setForm({ key: 0, file: null });
    } catch (error) {
      setLoadError(messageOf(error));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => {
    const needle = arabicKey(search);
    return needle ? files.filter((file) => arabicKey(`${file.title} ${file.description ?? ''}`).includes(needle)) : files;
  }, [files, search]);

  const openForm = (file: SpecialFile | null) => {
    setNotice(null);
    setConfirmingId(null);
    setForm({ key: Date.now(), file });
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };
  const replace = (file: SpecialFile) => setFiles((previous) => previous.map((item) => (item.id === file.id ? file : item)));

  const run = async (id: number, action: () => Promise<string>) => {
    setBusyId(id);
    setNotice(null);
    try {
      setNotice({ ok: true, message: await action() });
    } catch (error) {
      setNotice({ ok: false, message: messageOf(error) });
    } finally {
      setBusyId(null);
    }
  };
  const toggle = (file: SpecialFile) => run(file.id, async () => {
    replace(await saveSpecialFile(file.id, { is_published: !file.is_published }));
    return file.is_published ? `تم إخفاء «${file.title}» من الموقع.` : `«${file.title}» ظاهر الآن في الموقع.`;
  });
  const remove = (file: SpecialFile) => run(file.id, async () => {
    await deleteSpecialFile(file.id);
    setConfirmingId(null);
    setFiles((previous) => previous.filter((item) => item.id !== file.id));
    if (form?.file?.id === file.id) setForm(null);
    return `تم حذف «${file.title}».`;
  });

  return (
    <div className={styles.page} dir="rtl">
      <header className={styles.header}>
        <div>
          <h1>إدارة الملفات</h1>
          <p>الملفات هنا تظهر في صفحة «ملفات خاصة» بالموقع، مع غلاف وزر مشاهدة وزر تحميل.</p>
        </div>
        {!form && !loading && !loadError && <button type="button" className={styles.primary} onClick={() => openForm(null)}><Plus size={18} /> إضافة ملف</button>}
      </header>

      {notice && (
        <div className={notice.ok ? styles.success : styles.error} role={notice.ok ? 'status' : 'alert'}>
          {notice.ok ? <CheckCircle2 size={19} /> : <CircleAlert size={19} />}<span>{notice.message}</span>
          <button type="button" aria-label="إغلاق الرسالة" onClick={() => setNotice(null)}><X size={16} /></button>
        </div>
      )}

      {form && (
        <div ref={formRef}>
          <FileForm key={form.key} current={form.file} onClose={() => setForm(null)} onSaved={(file, isNew) => {
            if (isNew) setFiles((previous) => [file, ...previous]); else replace(file);
            setForm(null);
            setNotice({ ok: true, message: isNew ? `تمت إضافة «${file.title}».${file.is_published ? ' يظهر في الموقع خلال دقيقة.' : ''}` : `تم حفظ «${file.title}».` });
          }} />
        </div>
      )}

      {loading && <p className={styles.state} role="status"><LoaderCircle className={styles.spin} size={24} /> جارٍ تحميل الملفات…</p>}
      {loadError && <div className={styles.state} role="alert"><CircleAlert size={24} /> {loadError} <button type="button" className={styles.linkButton} onClick={() => void load()}>إعادة المحاولة</button></div>}

      {files.length > 0 && (
        <div className={styles.search}>
          <Search size={18} />
          <input type="search" aria-label="البحث في الملفات" value={search} placeholder="ابحث في العناوين والوصف…" onChange={(event) => setSearch(event.target.value)} />
          <span>{visible.length} من {files.length}</span>
        </div>
      )}
      {!loading && files.length > 0 && visible.length === 0 && <p className={styles.state}>لا يوجد ملف مطابق لبحثك.</p>}

      <ul className={styles.grid}>
        {visible.map((file) => (
          <li key={file.id} className={file.is_published ? '' : styles.hiddenCard} aria-busy={busyId === file.id}>
            <div className={styles.cover}>
              {/* eslint-disable-next-line @next/next/no-img-element -- images are unoptimized in this app */}
              {file.cover_url ? <img src={file.cover_url} alt="" loading="lazy" /> : <FileText size={36} />}
              {!file.is_published && <span className={styles.badge}><EyeOff size={13} /> مخفي</span>}
            </div>
            <div className={styles.info}>
              <strong title={file.title}>{file.title}</strong>
              {file.description && <p>{file.description}</p>}
              <small>{file.source === 'drive' ? 'جوجل درايف' : `PDF${file.file_size ? ` · ${formatSize(file.file_size)}` : ''}`} · <Download size={12} aria-label="مرات التحميل" /> {file.downloads_count}</small>
              {confirmingId === file.id ? (
                <div className={styles.confirm} role="group" aria-label={`تأكيد حذف ${file.title}`}>
                  <span>حذف نهائي؟</span>
                  <button type="button" className={styles.danger} disabled={busyId !== null} onClick={() => void remove(file)}>حذف</button>
                  <button type="button" className={styles.secondary} disabled={busyId !== null} onClick={() => setConfirmingId(null)}>تراجع</button>
                </div>
              ) : (
                <div className={styles.actions}>
                  <button type="button" className={styles.iconButton} aria-label={`تعديل ${file.title}`} title="تعديل" disabled={busyId !== null} onClick={() => openForm(file)}><Pencil size={16} /></button>
                  <button type="button" className={styles.iconButton} aria-label={`${file.is_published ? 'إخفاء' : 'إظهار'} ${file.title}`} title={file.is_published ? 'إخفاء من الموقع' : 'إظهار في الموقع'} disabled={busyId !== null} onClick={() => void toggle(file)}>{file.is_published ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  {file.is_published && <a className={styles.iconButton} aria-label={`مشاهدة ${file.title} في الموقع`} title="مشاهدة في الموقع" href={`${SITE_URL}/dossiers/${file.id}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /></a>}
                  <button type="button" className={`${styles.iconButton} ${styles.remove}`} aria-label={`حذف ${file.title}`} title="حذف" disabled={busyId !== null} onClick={() => setConfirmingId(file.id)}><Trash2 size={16} /></button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
