import { extractNotes } from './footnotes';

it('matches Word IDs even when the displayed numbering restarts', () => {
    const result = extractNotes(`
        <p>الأول<a href="#_ftn1" name="_ftnref1">[1]</a></p>
        <p>الثاني<a href="#_ftn2" name="_ftnref2">[1]</a></p>
        <div id="_ftn1"><p><a name="_ftn1" href="#_ftnref1">[1]</a>المصدر الأول</p><p>تكملة</p></div>
        <div id="_ftn2"><p><a name="_ftn2" href="#_ftnref2">[1]</a>المصدر الثاني</p></div>`);
    const doc = new DOMParser().parseFromString(result.html, 'text/html');
    expect(Array.from(doc.querySelectorAll('md-footnote'), el => el.getAttribute('data-md-note'))).toEqual(['المصدر الأول\nتكملة', 'المصدر الثاني']);
    expect(doc.body.textContent).not.toContain('المصدر');
    expect(result.missing).toBe(0);
});

it('reports a missing note without guessing from ordinary numbers', () => {
    const result = extractNotes('<p>2026 [1] <a href="#_ftn8">8</a></p>');
    expect(result.missing).toBe(1);
    expect(result.html).toContain('2026 [1]');
});

const notesIn = (html: string) => Array.from(
    new DOMParser().parseFromString(html, 'text/html').querySelectorAll('md-footnote'), el => el.getAttribute('data-md-note'));

it('cleans real Word clipboard markup: wrapped lines, brackets, separators and source links', () => {
    const result = extractNotes(`<body><!--StartFragment-->
        <p class=MsoNormal>النص(<a style='mso-footnote-id:ftn1' href="file:///C:/a.htm#_ftn1" name="_ftnref1"><span class=MsoFootnoteReference>[1]</span></a>) وتكملته</p>
        <div style='mso-element:footnote-list'><br clear=all><hr size=1 width="33%">
        <div style='mso-element:footnote' id=ftn1><p class=MsoFootnoteText><a href="#_ftnref1" name="_ftn1">[1]</a>(<span class=MsoFootnoteReference>1</span>) - مدارج السالكين،
        لابن القيم (2/307). <a href="https://example.com/x">رابط</a></p></div></div><!--EndFragment--></body>`);
    expect(notesIn(result.html)).toEqual(['مدارج السالكين، لابن القيم (2/307). رابط (https://example.com/x)']);
    expect(result.html).toContain('</md-footnote> وتكملته');
    expect(result.html).not.toMatch(/<hr|النص\(/);
});

it.each([
    ['LibreOffice', '<p>نص<a class="sdfootnoteanc" name="sdfootnote1anc" href="#sdfootnote1sym"><sup>1</sup></a></p><div id="sdfootnote1"><p><a name="sdfootnote1sym" href="#sdfootnote1anc">1</a>مصدر</p></div>'],
    ['Google Docs', '<p>نص<sup><a href="#ftnt1" id="ftnt_ref1">[1]</a></sup></p><hr><div><p><a href="#ftnt_ref1" id="ftnt1">[1]</a> مصدر</p></div>'],
    ['DOCX import', '<p>نص<sup><a href="#footnote-1" id="footnote-ref-1">[1]</a></sup></p><ol><li id="footnote-1"><p> مصدر <a href="#footnote-ref-1">↑</a></p></li></ol>'],
])('supports notes from %s', (_, html) => {
    const result = extractNotes(html);
    expect(notesIn(result.html)).toEqual(['مصدر']);
    expect(new DOMParser().parseFromString(result.html, 'text/html').body.textContent?.trim()).toBe('نص[1]');
});

it('keeps text and images that follow the notes', () => {
    const result = extractNotes('<p>نص<a href="#_ftn1">[1]</a></p><p><a name="_ftn1" href="#_ftnref1">[1]</a> مصدر</p><p><img src="x.png"></p><hr>');
    expect(result.html).toContain('<img');
    expect(notesIn(result.html)).toEqual(['مصدر']);
});
