import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AuthorsPage from './page';
import { createAuthor, deleteAuthor, getAuthors, updateAuthor } from '../../../lib/authors.service';

jest.mock('../../../lib/authors.service', () => ({
  getAuthors: jest.fn(), createAuthor: jest.fn(), updateAuthor: jest.fn(), deleteAuthor: jest.fn(),
}));

const authors = [
  { id: 1, name: 'أسامة شحادة', country: 'الأردن', articles_count: 8 },
  { id: 2, name: 'شريف طه', country: null, articles_count: 0 },
];

describe('Authors dashboard page', () => {
  beforeEach(() => { jest.clearAllMocks(); (getAuthors as jest.Mock).mockResolvedValue(authors); });

  it('filters, blocks duplicates and adds a new author', async () => {
    (createAuthor as jest.Mock).mockResolvedValue({ author: { id: 3, name: 'علاء إسماعيل', country: 'مصر', articles_count: 0 } });
    render(<AuthorsPage />);
    await screen.findByText('أسامة شحادة');
    await userEvent.type(screen.getByLabelText('البحث في المؤلفين'), 'اسامه');
    expect(screen.queryByText('شريف طه')).not.toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('البحث في المؤلفين'));

    await userEvent.type(screen.getByLabelText('اسم المؤلف'), 'اسامة شحاده');
    expect(screen.getByRole('button', { name: 'إضافة مؤلف' })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText('اسم المؤلف'));
    await userEvent.type(screen.getByLabelText('اسم المؤلف'), 'علاء إسماعيل - مصر{Enter}');
    expect(createAuthor).toHaveBeenCalledWith({ name: 'علاء إسماعيل', country: 'مصر' });
    expect(await screen.findByText('علاء إسماعيل')).toBeInTheDocument();
  });

  it('edits in place and deletes only unused authors after confirmation', async () => {
    (updateAuthor as jest.Mock).mockResolvedValue({ author: { ...authors[1], country: 'مصر' } });
    (deleteAuthor as jest.Mock).mockResolvedValue({ message: 'ok' });
    render(<AuthorsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'تعديل شريف طه' }));
    await userEvent.type(screen.getByLabelText('تعديل البلد'), 'مصر{Enter}');
    await waitFor(() => expect(updateAuthor).toHaveBeenCalledWith(2, { name: 'شريف طه', country: 'مصر' }));

    expect(screen.getByRole('button', { name: 'حذف أسامة شحادة' })).toBeDisabled();
    await userEvent.click(await screen.findByRole('button', { name: 'حذف شريف طه' }));
    expect(deleteAuthor).not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole('group')).getByRole('button', { name: 'حذف' }));
    await waitFor(() => expect(screen.queryByText('شريف طه')).not.toBeInTheDocument());
  });
});
