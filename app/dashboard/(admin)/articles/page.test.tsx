import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ArticlesAdminPage from './page';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams('id=1'),
}));
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
jest.mock('@/components/LoadingOverlay', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/RichTextEditor/RichTextEditor', () => ({ __esModule: true, default: () => null }));
jest.mock('@/app/lib/articles.service', () => ({
  getArticleById: jest.fn(), updateArticle: jest.fn(), deleteArticle: jest.fn(),
}));
jest.mock('@/app/lib/issues.service', () => ({
  getAdminIssue: jest.fn(), getAdminIssueSections: jest.fn(), getAdminSectionArticles: jest.fn(),
}));

import { getAdminIssue, getAdminSectionArticles } from '@/app/lib/issues.service';
import { updateArticle } from '@/app/lib/articles.service';

it('paginates every article in an issue section without hiding later articles', async () => {
  const articles = Array.from({ length: 12 }, (_, index) => ({
    id: index + 1,
    title: `مقال ${index + 1}`,
    issue_section_id: 4,
    views_count: 0,
  }));
  const section = { id: 4, issue_id: 1, title: 'مقالات', slug: 'articles', key: 'arc-articles', sort_order: 1, is_active: true };
  (getAdminIssue as jest.Mock).mockResolvedValue({ id: 1, title: 'عدد تجريبي', articles, sections: [section] });
  (getAdminSectionArticles as jest.Mock).mockResolvedValue(articles);

  render(<ArticlesAdminPage />);

  await waitFor(() => expect(screen.getByText('الصفحة 1 من 2 — إجمالي المقالات: 12')).toBeInTheDocument());
  expect(screen.queryAllByText('مقال 11')).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'الصفحة التالية في مقالات' }));
  expect(screen.getByText('الصفحة 2 من 2 — إجمالي المقالات: 12')).toBeInTheDocument();
  expect(screen.getAllByText('مقال 11')).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'الصفحة التالية في مقالات' })).toBeDisabled();
});

it('offers article creation in both new sections before they contain any articles', async () => {
  const sections = [
    { id: 11, issue_id: 1, title: 'تزكية القلوب والنفوس', slug: 'tazkiyah', key: 'arc-tazkiyah', sort_order: 11 },
    { id: 12, issue_id: 1, title: 'زاوية واحة الشعر', slug: 'poetry', key: 'arc-poetry', sort_order: 12 },
  ];
  (getAdminIssue as jest.Mock).mockResolvedValue({ id: 1, title: 'عدد تجريبي', articles: [], sections });
  (getAdminSectionArticles as jest.Mock).mockResolvedValue([]);

  render(<ArticlesAdminPage />);

  for (const section of sections) {
    expect(await screen.findByRole('heading', { name: section.title })).toBeInTheDocument();
  }
  expect(screen.getAllByRole('link', { name: 'إضافة مقال' }).map(link => link.getAttribute('href')))
    .toEqual(sections.map(section => `/md-dash/articles/manage?issue_id=1&issue_section_id=${section.id}`));
});

describe('moving an article between sections', () => {
  const sections = [
    { id: 1, issue_id: 1, title: 'أخبار ووثائق', slug: 'news', key: 'arc-news', sort_order: 1, is_active: true },
    { id: 2, issue_id: 1, title: 'تزكية القلوب', slug: 'tazkiyah', key: 'arc-tazkiyah', sort_order: 2, is_active: true },
    { id: 3, issue_id: 1, title: 'المكتبة', slug: 'library', key: 'arc-library', sort_order: 3, is_active: true },
  ];
  const article = { id: 7, title: 'مقال النقل', issue_section_id: 1, views_count: 0 };
  const sectionOf = () => {
    let box: HTMLElement | null = screen.getAllByRole('button', { name: /^نقل مقال النقل/ })[0];
    while (box && !box.querySelector('h2')) box = box.parentElement;
    return box?.querySelector('h2')?.textContent;
  };
  const open = async () => fireEvent.click((await screen.findAllByRole('button', { name: 'نقل مقال النقل إلى قسم آخر' }))[0]);

  beforeEach(() => {
    jest.clearAllMocks();
    (getAdminIssue as jest.Mock).mockResolvedValue({ id: 1, title: 'عدد', articles: [article], sections: sections.map((s) => ({ ...s })) });
    (getAdminSectionArticles as jest.Mock).mockImplementation(async (_issue: number, id: number) => (id === 1 ? [article] : []));
  });

  it('finds a section by part of its name, moves the article, and undoes it', async () => {
    (updateArticle as jest.Mock).mockResolvedValue({});
    render(<ArticlesAdminPage />);
    await open();
    expect(screen.getByRole('option', { name: /أخبار ووثائق/ })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByRole('option', { name: /أخبار ووثائق/ }));
    expect(updateArticle).not.toHaveBeenCalled();

    const search = screen.getByRole('combobox', { name: 'ابحث عن قسم' });
    fireEvent.change(search, { target: { value: 'تزكيه' } });
    expect(screen.getAllByRole('option')).toHaveLength(1);
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(await screen.findByText('تم نقل المقال إلى «تزكية القلوب».')).toBeInTheDocument();
    expect(updateArticle).toHaveBeenLastCalledWith('7', { issue_section_id: 2 });
    expect(sectionOf()).toBe('تزكية القلوب');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'تراجع' }));
    expect(await screen.findByText('رجع المقال إلى «أخبار ووثائق».')).toBeInTheDocument();
    expect(updateArticle).toHaveBeenLastCalledWith('7', { issue_section_id: 1 });
    expect(sectionOf()).toBe('أخبار ووثائق');
  });

  it('keeps the article in place when saving fails', async () => {
    (updateArticle as jest.Mock).mockRejectedValue(new Error('القسم المحدد لا ينتمي إلى هذا العدد.'));
    render(<ArticlesAdminPage />);
    await open();
    fireEvent.click(screen.getByRole('option', { name: 'المكتبة' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('لم يُنقل المقال. القسم المحدد لا ينتمي إلى هذا العدد.');
    expect(sectionOf()).toBe('أخبار ووثائق');
  });

  it('closes on Escape and says when nothing matches', async () => {
    render(<ArticlesAdminPage />);
    await open();
    const search = screen.getByRole('combobox', { name: 'ابحث عن قسم' });
    fireEvent.change(search, { target: { value: 'xyz' } });
    expect(screen.getByText('لا يوجد قسم بهذا الاسم في العدد.')).toBeInTheDocument();
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});
