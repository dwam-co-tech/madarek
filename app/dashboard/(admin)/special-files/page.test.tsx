import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SpecialFilesPage from './page';
import { renderPdfCover } from '../../../lib/pdf-cover';
import { deleteSpecialFile, getSpecialFiles, inspectDriveLink, saveSpecialFile } from '../../../lib/special-files.service';

jest.mock('../../../lib/pdf-cover', () => ({ renderPdfCover: jest.fn() }));
jest.mock('../../../lib/special-files.service', () => ({
  MAX_PDF_BYTES: 100 * 1024 * 1024,
  getSpecialFiles: jest.fn(), saveSpecialFile: jest.fn(), deleteSpecialFile: jest.fn(), inspectDriveLink: jest.fn(),
}));

const file = {
  id: 5, title: 'دليل الباحث', description: null, source: 'upload', cover_url: null, file_url: 'https://x/a.pdf', file_size: 2048,
  drive_url: null, preview_url: null, download_url: '', is_published: true, downloads_count: 3, created_at: null,
};
const pdf = new File(['%PDF'], 'كتاب_التصوف.pdf', { type: 'application/pdf' });
const cover = new Blob(['x'], { type: 'image/jpeg' });

describe('Special files page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Element.prototype.scrollIntoView = jest.fn();
    URL.createObjectURL = jest.fn(() => 'blob:cover');
    URL.revokeObjectURL = jest.fn();
    (getSpecialFiles as jest.Mock).mockResolvedValue([]);
    (renderPdfCover as jest.Mock).mockResolvedValue(cover);
  });

  it('fills the title and cover from a chosen PDF, then saves in one step', async () => {
    (saveSpecialFile as jest.Mock).mockResolvedValue({ ...file, id: 9, title: 'كتاب التصوف' });
    render(<SpecialFilesPage />);
    await userEvent.upload(await screen.findByLabelText('ملف PDF'), pdf);
    expect(screen.getByLabelText('العنوان')).toHaveValue('كتاب التصوف');
    expect(await screen.findByAltText('غلاف الملف')).toHaveAttribute('src', 'blob:cover');

    await userEvent.click(screen.getByRole('button', { name: 'إضافة الملف' }));
    expect(saveSpecialFile).toHaveBeenCalledWith(null, expect.objectContaining({ title: 'كتاب التصوف', source: 'upload', file: pdf, cover }), expect.any(Function));
    expect(await screen.findByText(/تمت إضافة «كتاب التصوف»/)).toBeInTheDocument();
  });

  it('checks a Drive link, keeps a typed title, and blocks links visitors cannot open', async () => {
    (inspectDriveLink as jest.Mock).mockRejectedValueOnce(new Error('الملف غير متاح للزوار.'))
      .mockResolvedValueOnce({ name: 'اسم درايف', thumbnail_url: 'https://drive.google.com/thumbnail?id=1' });
    render(<SpecialFilesPage />);
    await userEvent.click(await screen.findByRole('radio', { name: 'رابط جوجل درايف' }));
    await userEvent.type(screen.getByLabelText('العنوان'), 'عنواني');
    const link = screen.getByLabelText('رابط الملف');
    await userEvent.click(link);
    await userEvent.paste('https://drive.google.com/private');
    expect(await screen.findByText('الملف غير متاح للزوار.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'إضافة الملف' })).toBeDisabled();

    await userEvent.clear(link);
    await userEvent.paste('https://drive.google.com/public');
    expect(await screen.findByText('الملف متاح للزوار.')).toBeInTheDocument();
    expect(screen.getByLabelText('العنوان')).toHaveValue('عنواني');
  });

  it('hides, and deletes only after confirmation', async () => {
    (getSpecialFiles as jest.Mock).mockResolvedValue([file]);
    (saveSpecialFile as jest.Mock).mockResolvedValue({ ...file, is_published: false });
    (deleteSpecialFile as jest.Mock).mockResolvedValue({ message: 'ok' });
    render(<SpecialFilesPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'إخفاء دليل الباحث' }));
    expect(saveSpecialFile).toHaveBeenCalledWith(5, { is_published: false });
    expect(await screen.findByText('مخفي')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'حذف دليل الباحث' }));
    expect(deleteSpecialFile).not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole('group')).getByRole('button', { name: 'حذف' }));
    await waitFor(() => expect(screen.queryByTitle('دليل الباحث')).not.toBeInTheDocument());
  });
});
