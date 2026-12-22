'use client';

import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, CircleAlert, FileText, ImageUp, Link2, LoaderCircle, UploadCloud, X } from 'lucide-react';
import { renderPdfCover } from '../../../lib/pdf-cover';
import type { SaveSpecialFilePayload, SpecialFile, SpecialFileSource } from '../../../lib/special-files.model';
import { inspectDriveLink, MAX_PDF_BYTES, saveSpecialFile } from '../../../lib/special-files.service';
import styles from './special-files.module.css';

type DriveState = { status: 'idle' | 'checking' | 'ready' | 'error'; message?: string };

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'تعذر إتمام الطلب حاليًا. حاول مرة أخرى.';

export const formatSize = (bytes: number) => (bytes >= 1024 * 1024
  ? `${(bytes / 1024 / 1024).toFixed(1)} م.ب` : `${Math.max(1, Math.round(bytes / 1024))} ك.ب`);

const nameToTitle = (name: string) => name.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim();

export default function FileForm({ current, onSaved, onClose }: {
  current: SpecialFile | null;
  onSaved: (file: SpecialFile, isNew: boolean) => void;
  onClose: () => void;
}) {
  const [source, setSource] = useState<SpecialFileSource>(current?.source ?? 'upload');
  const [title, setTitle] = useState(current?.title ?? '');
  const [description, setDescription] = useState(current?.description ?? '');
  const [published, setPublished] = useState(current?.is_published ?? true);
  const [file, setFile] = useState<File | null>(null);
  const [driveUrl, setDriveUrl] = useState(current?.drive_url ?? '');
  const [drive, setDrive] = useState<DriveState>({ status: current?.drive_url ? 'ready' : 'idle' });
  const [driveThumb, setDriveThumb] = useState<string | null>(null);
  const [cover, setCover] = useState<{ blob: Blob; url: string; custom: boolean } | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverNote, setCoverNote] = useState('');
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const latest = useRef(0); // ignores answers for a file or link that was replaced
  const autoTitle = useRef(''); // a suggested title may be replaced; a typed one never is
  const saving = progress !== null;

  useEffect(() => () => { if (cover) URL.revokeObjectURL(cover.url); }, [cover]);

  const suggestTitle = (suggestion: string | null) => {
    if (!suggestion) return;
    setTitle((typed) => {
      if (typed.trim() && typed !== autoTitle.current) return typed;
      autoTitle.current = suggestion.slice(0, 200);
      return autoTitle.current;
    });
  };
  const applyCover = (blob: Blob, custom: boolean) => setCover({ blob, custom, url: URL.createObjectURL(blob) });

  const chooseFile = async (chosen?: File) => {
    if (!chosen) return;
    setError('');
    if (chosen.type !== 'application/pdf' && !/\.pdf$/i.test(chosen.name)) {
      setError('الرفع المباشر لملفات PDF فقط. لباقي الصيغ ارفع الملف على جوجل درايف وألصق رابطه.');
      return;
    }
    if (chosen.size > MAX_PDF_BYTES) {
      setError(`حجم الملف ${formatSize(chosen.size)} والحد 100 ميجابايت. ارفعه على جوجل درايف وألصق رابطه.`);
      return;
    }
    const turn = ++latest.current;
    setFile(chosen);
    suggestTitle(nameToTitle(chosen.name));
    if (cover?.custom) return;
    setCover(null);
    setCoverNote('');
    setCoverBusy(true);
    try {
      const blob = await renderPdfCover(chosen);
      if (turn === latest.current) applyCover(blob, false);
    } catch {
      if (turn === latest.current) setCoverNote('تعذر تجهيز الغلاف من الملف. تأكد أنه يفتح بدون كلمة مرور، أو اختر صورة غلاف.');
    } finally {
      if (turn === latest.current) setCoverBusy(false);
    }
  };

  // Check a pasted link shortly after typing stops.
  useEffect(() => {
    const url = driveUrl.trim();
    if (source !== 'drive' || !url || url === current?.drive_url) return;
    const turn = ++latest.current;
    const timer = setTimeout(async () => {
      setDrive({ status: 'checking' });
      setDriveThumb(null);
      try {
        const result = await inspectDriveLink(url);
        if (turn !== latest.current) return;
        setDrive({ status: 'ready' });
        setDriveThumb(result.thumbnail_url);
        suggestTitle(result.name);
      } catch (cause) {
        if (turn === latest.current) setDrive({ status: 'error', message: messageOf(cause) });
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [driveUrl, source, current?.drive_url]);

  const switchSource = (next: SpecialFileSource) => {
    if (next === source) return;
    latest.current++;
    setSource(next);
    setError('');
    setCoverBusy(false);
    if (!cover?.custom) { setCover(null); setFile(null); }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const hasStoredPdf = current?.source === 'upload' && Boolean(current.file_url);
    if (source === 'upload' && !file && !hasStoredPdf) return setError('اختر ملف PDF أولًا.');
    if (source === 'drive' && !driveUrl.trim()) return setError('ألصق رابط الملف من جوجل درايف.');
    if (!title.trim()) return setError('اكتب عنوان الملف.');

    const payload: SaveSpecialFilePayload = {
      title: title.trim(), description: description.trim(), source, is_published: published,
      ...(source === 'upload' ? { file: file ?? undefined } : { drive_url: driveUrl.trim() }),
      cover: cover?.blob,
    };
    setError('');
    setProgress(0);
    try {
      onSaved(await saveSpecialFile(current?.id ?? null, payload, setProgress), !current);
    } catch (cause) {
      setError(messageOf(cause));
      setProgress(null);
    }
  };

  const keepsStoredCover = current?.source === source && !file && (source === 'upload' || driveUrl.trim() === current?.drive_url);
  const coverUrl = cover?.url ?? (source === 'drive' && drive.status === 'ready' ? driveThumb : null)
    ?? (keepsStoredCover ? current?.cover_url : null) ?? null;

  return (
    <form className={styles.composer} onSubmit={submit} aria-label={current ? 'تعديل الملف' : 'إضافة ملف'}>
      <div className={styles.composerHead}>
        <h2>{current ? 'تعديل الملف' : 'إضافة ملف جديد'}</h2>
        <button type="button" className={styles.iconButton} aria-label="إغلاق النموذج" disabled={saving} onClick={onClose}><X size={18} /></button>
      </div>

      <div className={styles.composerBody}>
        <div className={styles.fields}>
          <div className={styles.sources} role="radiogroup" aria-label="مصدر الملف">
            <button type="button" role="radio" aria-checked={source === 'upload'} disabled={saving} onClick={() => switchSource('upload')}><UploadCloud size={18} /> رفع ملف PDF</button>
            <button type="button" role="radio" aria-checked={source === 'drive'} disabled={saving} onClick={() => switchSource('drive')}><Link2 size={18} /> رابط جوجل درايف</button>
          </div>

          {source === 'upload' ? (
            <>
              <button type="button" className={`${styles.drop} ${dragging ? styles.dropActive : ''}`} disabled={saving}
                onClick={() => fileInput.current?.click()}
                onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => { event.preventDefault(); setDragging(false); void chooseFile(event.dataTransfer.files[0]); }}>
                {file ? <FileText size={26} /> : <UploadCloud size={26} />}
                <strong>{file ? file.name : current?.source === 'upload' ? 'الملف الحالي محفوظ' : 'اسحب ملف PDF هنا أو اضغط للاختيار'}</strong>
                <small>{file ? `${formatSize(file.size)} · اضغط لاختيار ملف آخر` : current?.source === 'upload' ? 'اضغط فقط إذا أردت استبداله' : 'حتى 100 ميجابايت'}</small>
              </button>
              <input ref={fileInput} type="file" accept="application/pdf,.pdf" hidden aria-label="ملف PDF"
                onChange={(event) => { void chooseFile(event.target.files?.[0]); event.target.value = ''; }} />
            </>
          ) : (
            <div className={styles.field}>
              <label htmlFor="drive-url">رابط الملف</label>
              <input id="drive-url" dir="ltr" inputMode="url" autoComplete="off" value={driveUrl} maxLength={500} disabled={saving}
                placeholder="https://drive.google.com/file/d/…" aria-invalid={drive.status === 'error'} aria-describedby="drive-state"
                onChange={(event) => { setDriveUrl(event.target.value); setDrive({ status: 'idle' }); setDriveThumb(null); }} />
              <p id="drive-state" role="status" className={drive.status === 'error' ? styles.bad : drive.status === 'ready' ? styles.good : styles.hint}>
                {drive.status === 'checking' && <><LoaderCircle className={styles.spin} size={15} /> جارٍ فحص الرابط…</>}
                {drive.status === 'ready' && <><CheckCircle2 size={15} /> الملف متاح للزوار.</>}
                {drive.status === 'error' && <><CircleAlert size={15} /> {drive.message}</>}
                {drive.status === 'idle' && 'من «مشاركة» في درايف اختر «أي شخص لديه الرابط» ثم انسخ الرابط والصقه هنا.'}
              </p>
            </div>
          )}

          <div className={styles.field}>
            <label htmlFor="file-title">العنوان</label>
            <input id="file-title" value={title} maxLength={200} autoComplete="off" disabled={saving} placeholder="يظهر تحت الغلاف في الموقع" onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div className={styles.field}>
            <label htmlFor="file-description">الوصف <small>اختياري</small></label>
            <textarea id="file-description" rows={3} value={description} maxLength={1000} disabled={saving} placeholder="نبذة قصيرة عن محتوى الملف" onChange={(event) => setDescription(event.target.value)} />
          </div>
          <label className={styles.switch}>
            <input type="checkbox" checked={published} disabled={saving} onChange={(event) => setPublished(event.target.checked)} />
            <span aria-hidden="true" /> {published ? 'ظاهر في الموقع بعد الحفظ' : 'مخفي عن الزوار'}
          </label>
        </div>

        <aside className={styles.preview} aria-label="معاينة الغلاف">
          <div className={styles.previewCover}>
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob or Drive picture */}
            {coverUrl ? <img src={coverUrl} alt="غلاف الملف" referrerPolicy="no-referrer" onError={() => setDriveThumb(null)} />
              : <span>{coverBusy ? <LoaderCircle className={styles.spin} size={26} /> : <FileText size={34} />}{coverBusy ? 'تجهيز الغلاف…' : 'الغلاف هو أول صفحة تلقائيًا'}</span>}
          </div>
          <strong>{title.trim() || 'عنوان الملف'}</strong>
          <button type="button" className={styles.linkButton} disabled={saving} onClick={() => coverInput.current?.click()}><ImageUp size={16} /> {coverUrl ? 'تغيير الغلاف' : 'اختيار صورة'}</button>
          <input ref={coverInput} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="صورة الغلاف"
            onChange={(event) => { const image = event.target.files?.[0]; if (image) { applyCover(image, true); setCoverNote(''); } event.target.value = ''; }} />
          {coverNote && <p className={styles.bad}>{coverNote}</p>}
        </aside>
      </div>

      {error && <p className={styles.formError} role="alert"><CircleAlert size={18} /> {error}</p>}
      <div className={styles.composerFoot}>
        <button type="submit" className={styles.primary} disabled={saving || coverBusy || (source === 'drive' && (drive.status === 'checking' || drive.status === 'error'))}>
          {saving ? <><LoaderCircle className={styles.spin} size={18} /> {file && source === 'upload' && progress < 100 ? `جارٍ الرفع ${progress}%` : 'جارٍ الحفظ…'}</> : current ? 'حفظ التعديلات' : 'إضافة الملف'}
        </button>
        <button type="button" className={styles.secondary} disabled={saving} onClick={onClose}>إلغاء</button>
        {saving && file && <span className={styles.bar} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progress}%` }} /></span>}
      </div>
    </form>
  );
}
