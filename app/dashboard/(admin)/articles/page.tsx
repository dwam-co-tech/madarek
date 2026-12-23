'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeftRight, CheckCircle2, CircleAlert, LoaderCircle, Plus, Undo2, X } from 'lucide-react';
import styles from '../articles.module.css';
import LoadingOverlay from '@/components/LoadingOverlay';
import { getAdminIssue, getAdminIssueSections, getAdminSectionArticles } from '@/app/lib/issues.service';
import type { ArticleDTO, IssueSection } from '@/app/lib/issues.model';
import RichTextEditor from '@/components/RichTextEditor/RichTextEditor';
import { updateArticle, deleteArticle } from '@/app/lib/articles.service';
import SectionMenu from './SectionMenu';
import MoveFlight, { visibleArticle, type Flight } from './MoveFlight';
import move from './move.module.css';

type Article = {
  id: string;
  title: string;
  className?: string;
  issueId: string;
  issueTitle?: string;
  views: number;
  content?: string | null;
  issue_section_id?: number | null;
};

type Move = { article: Article; from: number; to: number; toSectionId: number | null };
type Notice = { ok: boolean; message: string; undo?: Move };

const ARTICLES_PER_PAGE = 10;
const UNCLASSIFIED = -1;
const byId = (a: Article, b: Article) => Number(a.id) - Number(b.id); // the order the API returns

function ArticlesAdminPageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const issueIdParam = params.get('id');
  const [isLoading, setIsLoading] = React.useState(false);
  const [articles, setArticles] = React.useState<Article[]>([]);
  const [sections, setSections] = React.useState<(Omit<IssueSection, 'articles'> & { articles: Article[] })[]>([]);
  const [hasSections, setHasSections] = React.useState(false);
  const [issueTitle, setIssueTitle] = React.useState<string | null>(null);
  const [isEditorOpen, setIsEditorOpen] = React.useState(false);
  const [editorArticle, setEditorArticle] = React.useState<Article | null>(null);
  const [editorContent, setEditorContent] = React.useState('');
  const [sectionPages, setSectionPages] = React.useState<Record<number, number>>({});

  const [menu, setMenu] = React.useState<{ article: Article; from: number; anchor: HTMLElement } | null>(null);
  const [movingId, setMovingId] = React.useState<string | null>(null);
  const [flight, setFlight] = React.useState<Flight | null>(null);
  const [landedId, setLandedId] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<Notice | null>(null);
  const closeMenu = React.useCallback(() => setMenu(null), []);

  React.useEffect(() => {
    if (!notice?.ok) return;
    const timer = setTimeout(() => setNotice(null), 9000);
    return () => clearTimeout(timer);
  }, [notice]);

  // The page changes only after the server has saved the move.
  const moveArticle = async ({ article, from, to, toSectionId }: Move, undoing = false) => {
    if (movingId) return;
    setMenu(null);
    setNotice(null);
    setLandedId(null);
    setMovingId(article.id);
    try {
      await updateArticle(article.id, { issue_section_id: toSectionId });
      const rect = visibleArticle(article.id)?.getBoundingClientRect();
      const moved = { ...article, issue_section_id: toSectionId };
      const target = [...(sections.find((sec) => sec.id === to)?.articles ?? []), moved].sort(byId);
      setSections((previous) => previous.map((sec) => {
        const others = sec.articles.filter((item) => item.id !== article.id);
        return { ...sec, articles: sec.id === to ? [...others, moved].sort(byId) : others };
      }));
      setArticles((previous) => previous.map((item) => (item.id === article.id ? { ...item, issue_section_id: toSectionId } : item)));
      setSectionPages((previous) => ({ ...previous, [to]: Math.floor(target.indexOf(moved) / ARTICLES_PER_PAGE) + 1 }));
      if (rect) {
        // An undo can start far from the row, so begin just outside the screen at most.
        const top = Math.max(-rect.height, Math.min(rect.top, window.innerHeight));
        setFlight({ articleId: article.id, title: article.title, from: { top, left: rect.left, width: rect.width, height: rect.height } });
      }
      const name = sections.find((sec) => sec.id === to)?.title ?? '';
      setNotice(undoing
        ? { ok: true, message: `رجع المقال إلى «${name}».` }
        : { ok: true, message: `تم نقل المقال إلى «${name}».`, undo: { article: moved, from: to, to: from, toSectionId: article.issue_section_id ?? null } });
    } catch (error) {
      const offline = !(error instanceof Error) || error instanceof TypeError;
      setNotice({ ok: false, message: `لم يُنقل المقال. ${offline ? 'تعذر الاتصال بالخادم، حاول مرة أخرى.' : error.message}` });
    } finally {
      setMovingId(null);
    }
  };

  const land = () => {
    if (!flight) return;
    setFlight(null);
    setLandedId(flight.articleId);
  };
  // The button that opened the menu is gone, so keyboard users continue from the new row.
  React.useEffect(() => {
    if (landedId) visibleArticle(landedId)?.querySelector<HTMLElement>('[data-move]')?.focus({ preventScroll: true });
  }, [landedId]);
  const moveClass = (id: string) => (flight?.articleId === id ? move.flying : landedId === id ? move.landed : '');
  const moveButton = (article: Article, from: number) => {
    if (!sections.some((sec) => sec.id !== UNCLASSIFIED && sec.id !== from)) return null;
    const open = menu?.article.id === article.id;
    return (
      <button type="button" data-move className={move.moveBtn} disabled={movingId !== null || flight !== null}
        aria-haspopup="dialog" aria-expanded={open} aria-label={`نقل ${article.title} إلى قسم آخر`}
        onClick={(event) => setMenu(open ? null : { article, from, anchor: event.currentTarget })}>
        {movingId === article.id ? <LoaderCircle size={15} className={move.spin} /> : <ArrowLeftRight size={15} />} نقل
      </button>
    );
  };

  const pageInfo = (items: Article[], sectionId: number) => {
    const lastPage = Math.max(1, Math.ceil(items.length / ARTICLES_PER_PAGE));
    const page = Math.min(Math.max(1, sectionPages[sectionId] ?? 1), lastPage);
    return { page, lastPage, visible: items.slice((page - 1) * ARTICLES_PER_PAGE, page * ARTICLES_PER_PAGE) };
  };

  const articlePager = (items: Article[], sectionId: number, sectionTitle: string) => {
    if (items.length <= ARTICLES_PER_PAGE) return null;
    const { page, lastPage } = pageInfo(items, sectionId);
    return (
      <nav aria-label={`صفحات ${sectionTitle}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '0.75rem' }}>
        <button type="button" className={styles.actionBtn} disabled={page === 1}
          onClick={() => setSectionPages((previous) => ({ ...previous, [sectionId]: page - 1 }))}
          aria-label={`الصفحة السابقة في ${sectionTitle}`}>السابق</button>
        <span>الصفحة {page} من {lastPage} — إجمالي المقالات: {items.length}</span>
        <button type="button" className={styles.actionBtn} disabled={page === lastPage}
          onClick={() => setSectionPages((previous) => ({ ...previous, [sectionId]: page + 1 }))}
          aria-label={`الصفحة التالية في ${sectionTitle}`}>التالي</button>
      </nav>
    );
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا المقال؟')) return;
    setIsLoading(true);
    try {
      await deleteArticle(id);
      setNotice(null);
      setArticles((prev) => prev.filter((a) => a.id !== id));
      setSections((prev) =>
        prev.map((sec) => ({
          ...sec,
          articles: sec.articles.filter((a) => a.id !== id),
        }))
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : 'فشل حذف المقال');
    } finally {
      setIsLoading(false);
    }
  };

  const noIssueId = !issueIdParam;
  React.useEffect(() => {
    if (noIssueId) {
      router.replace('/md-dash/issues?from=articles');
    }
  }, [noIssueId, router]);

  React.useEffect(() => {
    setSectionPages({});
    setMenu(null);
    setNotice(null);
  }, [issueIdParam]);

  React.useEffect(() => {
    let alive = true;
    const load = async () => {
      if (!issueIdParam) return;
      setIsLoading(true);
      try {
        const issueIdNum = Number(issueIdParam);
        const det = await getAdminIssue(issueIdNum);
        
        let sectionsList: IssueSection[] = [];
        try {
          sectionsList = det.sections && Array.isArray(det.sections) ? det.sections : await getAdminIssueSections(issueIdNum);
        } catch (e) {
          console.error("Failed to load sections", e);
        }

        const mapped: Article[] = det.articles.map((a: ArticleDTO) => ({
          id: String(a.id),
          title: a.title,
          className: a.className ?? undefined,
          issueId: String(det.id),
          issueTitle: det.title,
          views: (a.views_count ?? 0) as number,
          content: a.content ?? null,
          issue_section_id: a.issue_section_id ?? null,
        }));

        if (!alive) return;
        setIssueTitle(det.title);
        setArticles(mapped);

        if (sectionsList && sectionsList.length > 0) {
          sectionsList.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
          
          const articlesSec = sectionsList.find(s => s.title === 'مقالات' || s.key === 'articles' || s.slug === 'articles');
          
          const grouped: (Omit<IssueSection, 'articles'> & { articles: Article[] })[] = await Promise.all(
            sectionsList.map(async (sec) => {
              let secArticles: Article[] = [];
              try {
                const fetched = await getAdminSectionArticles(issueIdNum, sec.id);
                secArticles = fetched.map((a: ArticleDTO) => ({
                  id: String(a.id),
                  title: a.title,
                  className: a.className ?? undefined,
                  issueId: String(issueIdNum),
                  issueTitle: det.title,
                  views: (a.views_count ?? 0) as number,
                  content: a.content ?? null,
                  issue_section_id: a.issue_section_id ?? null,
                }));
              } catch (err) {
                console.error(`Failed to fetch articles for section ${sec.id}, falling back`, err);
                secArticles = mapped.filter(art => art.issue_section_id === sec.id);
              }

              if (sec.id === articlesSec?.id) {
                const unclassified = mapped.filter(art => !art.issue_section_id);
                const unclassifiedFiltered = unclassified.filter(u => !secArticles.some(a => a.id === u.id));
                secArticles = [...secArticles, ...unclassifiedFiltered];
              }

              const secWithoutArticles = { ...sec };
              delete secWithoutArticles.articles;
              return {
                ...secWithoutArticles,
                articles: secArticles
              };
            })
          );
          
          if (!articlesSec) {
            const unclassified = mapped.filter(art => !art.issue_section_id);
            if (unclassified.length > 0) {
              grouped.push({
                id: UNCLASSIFIED,
                issue_id: Number(issueIdNum),
                title: "مقالات غير مصنفة",
                slug: "unclassified",
                key: "unclassified",
                sort_order: 999,
                is_active: true,
                articles: unclassified
              });
            }
          }
          
          grouped.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
          setSections(grouped);
          setHasSections(true);
        } else {
          setHasSections(false);
        }
      } catch (err) {
        console.error(err);
        if (!alive) return;
        setArticles([]);
        setSections([]);
        setHasSections(false);
      } finally {
        if (alive) setIsLoading(false);
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, [issueIdParam]);

  if (noIssueId) return null;
  return (
    <div>
      <LoadingOverlay open={isLoading} label="جاري التحميل..." ariaLabel="جاري التحميل" />
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>إدارة المقالات</h1>
        <div className={styles.headerActions}>
          <Link href="/md-dash/issues" className={styles.backBtn}>
            العودة للأعداد
          </Link>
        </div>
      </div>

      <div className={styles.issueMeta}>
        <div className={styles.issueName}>
          {issueTitle ? `العدد: ${issueTitle}` : 'جميع المقالات المنشورة'}
        </div>
        <div className={styles.hint}>إجمالي: {articles.length}</div>
      </div>

      {hasSections ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {sections.filter((sec) => sec.id !== UNCLASSIFIED || sec.articles.length > 0).map((sec) => (
            <div className={styles.sectionCard} key={sec.id}>
              <div className={styles.sectionHeader}>
                <div className={styles.sectionMeta}>
                  <h2 className={styles.sectionTitle}>{sec.title}</h2>
                  <span className={styles.sectionCount}>عدد المقالات: {sec.articles.length}</span>
                </div>
                {sec.id !== UNCLASSIFIED && (
                  <Link
                    href={`/md-dash/articles/manage?issue_id=${encodeURIComponent(issueIdParam || '')}&issue_section_id=${encodeURIComponent(String(sec.id))}`}
                    className={styles.addArticleBtn}
                  >
                    <Plus size={16} />
                    <span>إضافة مقال</span>
                  </Link>
                )}
              </div>

              {sec.articles.length > 0 ? (
                <>
                  <div className={styles.tableWrapper}>
                    <table className={styles.table}>
                      <thead className={styles.thead}>
                        <tr>
                          <th className={`${styles.th} ${styles.titleCol}`.trim()}>العنوان</th>
                          <th className={styles.th}>المشاهدات</th>
                          <th className={`${styles.th} ${styles.actionsCol}`.trim()}>تعديل المقال</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageInfo(sec.articles, sec.id).visible.map((a) => (
                          <tr key={a.id} data-article-id={a.id} className={`${styles.row} ${moveClass(a.id)}`}>
                            <td className={`${styles.td} ${styles.titleCol}`.trim()}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                <span>{a.title}</span>
                              </div>
                            </td>
                            <td className={styles.td}>{a.views}</td>
                            <td className={`${styles.td} ${styles.actionsCol}`.trim()}>
                              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                <Link
                                  href={`/md-dash/articles/manage?id=${encodeURIComponent(a.id)}&issue_id=${encodeURIComponent(a.issueId)}`}
                                  className={styles.actionBtn}
                                >
                                  تعديل المقال
                                </Link>
                                {moveButton(a, sec.id)}
                                <button
                                  type="button"
                                  onClick={() => handleDelete(a.id)}
                                  className={styles.deleteBtn}
                                >
                                  حذف
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className={styles.cards}>
                    {pageInfo(sec.articles, sec.id).visible.map((a) => (
                      <div key={a.id} data-article-id={a.id} className={`${styles.card} ${moveClass(a.id)}`}>
                        <div className={styles.cardTitle}>{a.title}</div>
                        <div className={styles.cardMeta}>
                          <span>المشاهدات: {a.views}</span>
                        </div>
                        <div className={styles.cardActions} style={{ display: 'flex', gap: '0.5rem' }}>
                          <Link
                            href={`/md-dash/articles/manage?id=${encodeURIComponent(a.id)}&issue_id=${encodeURIComponent(a.issueId)}`}
                            className={styles.cardActionBtn}
                          >
                            تعديل المقال
                          </Link>
                          {moveButton(a, sec.id)}
                          <button
                            type="button"
                            onClick={() => handleDelete(a.id)}
                            className={styles.deleteBtn}
                          >
                            حذف
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  {articlePager(sec.articles, sec.id, sec.title)}
                </>
              ) : (
                <div className={styles.emptySectionState}>
                  لا توجد مقالات داخل هذا القسم
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead className={styles.thead}>
                <tr>
                  <th className={`${styles.th} ${styles.titleCol}`.trim()}>العنوان</th>
                  <th className={styles.th}>المشاهدات</th>
                  <th className={`${styles.th} ${styles.actionsCol}`.trim()}>إدارة المحتوى</th>
                </tr>
              </thead>
              <tbody>
                {pageInfo(articles, -1).visible.map((a) => (
                  <tr key={a.id} className={styles.row}>
                    <td className={`${styles.td} ${styles.titleCol}`.trim()}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span>{a.title}</span>
                      </div>
                    </td>
                    <td className={styles.td}>{a.views}</td>
                    <td className={`${styles.td} ${styles.actionsCol}`.trim()}>
                      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                        <Link
                          href={`/md-dash/articles/manage?id=${encodeURIComponent(a.id)}&issue_id=${encodeURIComponent(a.issueId)}`}
                          className={styles.actionBtn}
                        >
                          إدارة المحتوى
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDelete(a.id)}
                          className={styles.deleteBtn}
                        >
                          حذف
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={styles.cards}>
            {pageInfo(articles, -1).visible.map((a) => (
              <div key={a.id} className={styles.card}>
                <div className={styles.cardTitle}>{a.title}</div>
                <div className={styles.cardMeta}>
                  <span>المشاهدات: {a.views}</span>
                </div>
                <div className={styles.cardActions} style={{ display: 'flex', gap: '0.5rem' }}>
                  <Link
                    href={`/md-dash/articles/manage?id=${encodeURIComponent(a.id)}&issue_id=${encodeURIComponent(a.issueId)}`}
                    className={styles.cardActionBtn}
                  >
                    إدارة المحتوى
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDelete(a.id)}
                    className={styles.deleteBtn}
                  >
                    حذف
                  </button>
                </div>
              </div>
            ))}
          </div>
          {articlePager(articles, -1, 'المقالات')}
        </>
      )}

      {menu && (
        <SectionMenu
          key={menu.article.id}
          anchor={menu.anchor}
          articleTitle={menu.article.title}
          sections={sections.filter((sec) => sec.id !== UNCLASSIFIED).map((sec) => ({ id: sec.id, title: sec.title, hidden: sec.is_active === false }))}
          currentId={menu.from}
          onPick={(to) => void moveArticle({ article: menu.article, from: menu.from, to, toSectionId: to })}
          onClose={closeMenu}
        />
      )}
      {flight && <MoveFlight flight={flight} onLanded={land} />}
      {notice && (
        <div className={`${move.notice} ${notice.ok ? '' : move.failed}`} dir="rtl" role={notice.ok ? 'status' : 'alert'}>
          {notice.ok ? <CheckCircle2 size={19} /> : <CircleAlert size={19} />}
          <span>{notice.message}</span>
          {notice.undo && <button type="button" disabled={flight !== null} onClick={() => void moveArticle(notice.undo!, true)}><Undo2 size={15} /> تراجع</button>}
          <button type="button" className={move.close} aria-label="إغلاق الرسالة" onClick={() => setNotice(null)}><X size={16} /></button>
        </div>
      )}

      {isEditorOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modal}>
            <div className={styles.modalTitle}>إدارة المحتوى: {editorArticle?.title ?? ''}</div>
            <div className={styles.editorContainer}>
              <RichTextEditor content={editorContent} onChange={(html) => setEditorContent(html)} />
            </div>
            <div className={styles.modalActions}>
              <button
                className={styles.saveBtn}
                onClick={async () => {
                  if (!editorArticle) return;
                  setIsLoading(true);
                  try {
                    const resp = await updateArticle(editorArticle.id, { content: editorContent });
                    const updated = resp.article;
                    setArticles((prev) =>
                      prev.map((x) =>
                        x.id === String(updated.id)
                          ? {
                              ...x,
                              title: updated.title ?? x.title,
                              views: (updated.views_count ?? x.views) as number,
                              content: updated.content ?? editorContent,
                              issueId: String(updated.issue_id ?? x.issueId),
                            }
                          : x
                      )
                    );
                  } catch {
                  } finally {
                    setIsLoading(false);
                    setIsEditorOpen(false);
                    setEditorArticle(null);
                  }
                }}
              >
                حفظ
              </button>
              <button
                className={styles.cancelBtn}
                onClick={() => {
                  setIsEditorOpen(false);
                  setEditorArticle(null);
                }}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ArticlesAdminPage() {
  return (
    <React.Suspense
      fallback={
        <div>
          <LoadingOverlay open={true} label="جاري التحميل..." ariaLabel="جاري التحميل" />
        </div>
      }
    >
      <ArticlesAdminPageInner />
    </React.Suspense>
  );
}
