import React, { useState } from 'react';
import type { Editor } from '@tiptap/react';
import { extractNotes } from './footnotes';
import styles from './RichTextEditor.module.css';

export function FootnotePanel({ editor, message, notify }: {
    editor: Editor;
    message: string;
    notify: (message: string) => void;
}) {
    const [busy, setBusy] = useState(false);
    const notes: { pos: number; text: string }[] = [];
    editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'footnote') notes.push({ pos, text: node.attrs.text });
    });

    async function importFile(file: File) {
        if (!/\.docx$/i.test(file.name) || file.size > 15 * 1024 * 1024) {
            notify('اختر ملف Word بصيغة DOCX حتى 15 ميجابايت.');
            return;
        }
        setBusy(true);
        try {
            const mammoth = await import('mammoth/mammoth.browser');
            const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
            const parsed = extractNotes(result.value);
            if (editor.isDestroyed) return;
            if (!editor.isEmpty && !window.confirm('استبدال محتوى المقال وهوامشه بمحتوى الملف؟ يمكنك التراجع عن الاستيراد.')) return;
            editor.chain().focus().selectAll().insertContent(parsed.html).run();
            const images = result.value.match(/<img\b/g)?.length ?? 0;
            notify('تم استيراد المستند واستخراج ' + (parsed.count - parsed.missing) + ' من ' + parsed.count + ' هامش.'
                + (images ? ' صور الملف (' + images + ') لا تُستورد، أضفها يدويًا.' : '') + ' راجع النص والتنسيق قبل الحفظ.');
        } catch {
            notify('تعذّرت قراءة المستند. تأكد من صيغة الملف وأنه غير محمي بكلمة مرور.');
        } finally {
            setBusy(false);
        }
    }

    return <section className={styles.notes} aria-label="هوامش المقال">
        <div>
            <strong>هوامش المقال ({notes.length})</strong>
            <button type="button" onClick={() => {
                editor.chain().focus().insertContent({ type: 'footnote' }).run();
                requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('textarea[data-empty-note]')?.focus());
            }}>+ إضافة هامش عند المؤشر</button>
            <label>
                {busy ? 'جاري الاستيراد…' : 'استيراد ملف Word'}
                <input type="file" accept=".docx" disabled={busy} onChange={e => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void importFile(file);
                }} />
            </label>
        </div>
        <p role="status">{message || 'الصق النص من Word أو استورد الملف لجمع الهوامش تلقائيًا.'}</p>
        {notes.some(note => !note.text.trim()) && <p role="alert">بعض الهوامش بلا نص. استكملها أو استورد ملف Word الأصلي.</p>}
        {notes.map(({ pos, text }, index) => <div key={pos}>
            <button type="button" title="انتقل إلى الإشارة في المقال" onClick={() => editor.chain().focus().setNodeSelection(pos).scrollIntoView().run()}>
                [{index + 1}] ↗
            </button>
            <textarea aria-label={'الهامش ' + (index + 1)} rows={2} value={text} placeholder="اكتب نص الهامش"
                data-empty-note={text.trim() ? undefined : true}
                onChange={e => {
                    const node = editor.state.doc.nodeAt(pos);
                    if (node?.type.name === 'footnote') editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, {
                        ...node.attrs, text: e.target.value,
                    }));
                }} />
            <button type="button" aria-label={'حذف الهامش ' + (index + 1)} onClick={() => {
                if (!text || window.confirm('حذف الهامش وإشارته من المقال؟')) editor.commands.deleteRange({ from: pos, to: pos + 1 });
            }}>حذف</button>
        </div>)}
    </section>;
}
