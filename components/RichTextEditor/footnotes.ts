import { Node } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';

export const Footnote = Node.create({
    name: 'footnote',
    priority: 1100,
    inline: true,
    group: 'inline',
    atom: true,
    addAttributes() {
        return {
            text: { default: '', parseHTML: el => el.getAttribute('data-md-note') },
            number: { default: 1, parseHTML: el => Number(el.textContent?.replace(/\D/g, '')) || 1 },
        };
    },
    parseHTML() { return [{ tag: 'md-footnote[data-md-note]' }]; },
    renderHTML({ node }) {
        return ['md-footnote', { 'data-md-note': node.attrs.text }, '[' + node.attrs.number + ']'];
    },
    addProseMirrorPlugins() {
        return [new Plugin({
            appendTransaction(transactions, _, state) {
                if (!transactions.some(t => t.docChanged)) return null;
                const tr = state.tr;
                let number = 0;
                state.doc.descendants((node, pos) => {
                    if (node.type.name !== 'footnote') return;
                    number++;
                    if (node.attrs.number !== number) tr.setNodeMarkup(pos, undefined, { ...node.attrs, number });
                });
                return tr.docChanged ? tr : null;
            },
        })];
    },
});

// Note targets written by Word, mammoth (DOCX import), LibreOffice and Google Docs.
const NOTE_ID = '_(?:ftn|edn)\\d+|(?:footnote|endnote)-\\d+|sd(?:footnote|endnote)\\d+sym|ftnt\\d+';
const IS_NOTE_ID = new RegExp(`^(?:${NOTE_ID})$`, 'i');
const NOTE_LINK = new RegExp(`#(${NOTE_ID})$`, 'i');
const BACK_LINK = /#(?:_(?:ftn|edn)ref\d+|(?:footnote|endnote)-ref-\d+|sd(?:footnote|endnote)\d+anc|ftnt_ref\d+)$/i;
const NOTE_BLOCK = 'li,div[id^="_ftn"],div[id^="_edn"],div[id^="sdfootnote"],div[id^="sdendnote"],div[style*="mso-element:footnote"],div[style*="mso-element:endnote"]';

function noteText(block: Element) {
    const copy = block.cloneNode(true) as Element;
    copy.querySelectorAll('a').forEach(el => {
        const href = el.getAttribute('href') ?? '';
        const label = el.textContent?.trim() ?? '';
        if (BACK_LINK.test(href) || IS_NOTE_ID.test(el.getAttribute('name') ?? el.id)) el.remove();
        // Notes are plain text, so keep the address of a linked source.
        else if (/^https?:/i.test(href) && label && !/^(https?:|www\.)/i.test(label)) el.after(` (${href})`);
    });
    copy.querySelectorAll('.MsoFootnoteReference,.MsoEndnoteReference').forEach(el => el.remove());
    // Source line wrapping is not content; only paragraphs and <br> break lines.
    const walker = copy.ownerDocument.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) walker.currentNode.nodeValue = walker.currentNode.nodeValue!.replace(/\s+/g, ' ');
    copy.querySelectorAll('p,br').forEach(el => el.after('\n'));
    return (copy.textContent ?? '').replace(/ *\n */g, '\n').replace(/ {2,}/g, ' ').trim()
        .replace(/^(?:\(\s*\)|\[\s*\]|[)\]\-–ـ.]|\s)+/, ''); // «()», «-» typed around the removed number
}

/** Drops the separator lines and blank blocks left after the notes are taken out. */
function trimEnd(root: Element) {
    for (let last = root.lastElementChild; last; last = root.lastElementChild) {
        for (let next = last.nextSibling; next; next = next.nextSibling) {
            if (next.nodeType === 3 && next.nodeValue!.trim()) return;
        }
        if (last.textContent?.trim() || last.matches('img,table') || last.querySelector('img,table')) {
            if (last.matches('div')) trimEnd(last);
            return;
        }
        last.remove();
    }
}

/** «([1])» → «[1]»: the marker already carries its own brackets. */
function unwrapBrackets(note: Element, root: Element) {
    const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const inside = (node: globalThis.Node) => note.contains(node);
    let before: globalThis.Node | null = null;
    let after: globalThis.Node | null = null;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        if (inside(node) || !node.nodeValue) continue;
        if (note.compareDocumentPosition(node) & 2) before = node;
        else { after = node; break; }
    }
    const open = before?.nodeValue?.match(/([([])\s*$/);
    const close = after?.nodeValue?.match(/^\s*([)\]])/);
    if (!before || !after || !open || !close || open[1] + close[1] !== (open[1] === '(' ? '()' : '[]')) return;
    before.nodeValue = before.nodeValue!.slice(0, open.index);
    after.nodeValue = after.nodeValue!.slice(close[0].length);
}

export function extractNotes(html: string) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style,iframe,object,embed,base').forEach(el => el.remove());
    const definitions = new Map<string, Element>();
    for (const el of doc.querySelectorAll('[id],[name]')) {
        const id = [el.id, el.getAttribute('name') ?? ''].find(value => IS_NOTE_ID.test(value));
        if (!id) continue;
        const block = el.closest(NOTE_BLOCK) ?? el.closest('p');
        if (block && !definitions.has(id)) definitions.set(id, block);
    }
    const used = new Set<Element>();
    const notes: Element[] = [];
    let missing = 0;
    for (const link of doc.querySelectorAll('a[href]')) {
        const key = link.getAttribute('href')?.match(NOTE_LINK)?.[1];
        if (!key) continue;
        const block = definitions.get(key);
        let text = '';
        if (block && !block.contains(link)) {
            text = noteText(block);
            if (text) used.add(block);
        }
        if (!text) missing++;
        const note = doc.createElement('md-footnote');
        note.dataset.mdNote = text;
        notes.push(note);
        note.textContent = '[' + notes.length + ']';
        const parent = link.parentElement;
        const target = parent?.matches('sup') && parent.textContent === link.textContent ? parent : link;
        target.replaceWith(note);
    }
    for (const block of used) {
        const list = block.parentElement;
        block.remove();
        if (list?.matches('ol,ul') && !list.children.length) list.remove();
    }
    notes.forEach(note => unwrapBrackets(note, note.closest('p,li,td,h1,h2,h3,h4') ?? doc.body));
    if (used.size) {
        doc.querySelectorAll('div[style*="mso-element"]').forEach(el => { if (!el.textContent?.trim()) el.remove(); });
        trimEnd(doc.body);
    }
    return { html: doc.body.innerHTML, count: notes.length, missing };
}
