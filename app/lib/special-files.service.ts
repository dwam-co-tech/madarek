import axios from 'axios';
import { buildApiUrl } from './api';
import { getAuthToken } from './auth.service';
import type { DriveInspection, SaveSpecialFilePayload, SpecialFile } from './special-files.model';

export const MAX_PDF_BYTES = 100 * 1024 * 1024;

async function request<T>(
  path: string,
  method: 'GET' | 'POST' | 'DELETE' = 'GET',
  data?: unknown,
  onProgress?: (percent: number) => void,
): Promise<T> {
  const token = getAuthToken();
  try {
    const response = await axios.request<T>({
      url: buildApiUrl(`/api/admin/special-files${path}`),
      method,
      data,
      headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      onUploadProgress: (event) => {
        if (event.total) onProgress?.(Math.round((event.loaded / event.total) * 100));
      },
    });
    return response.data;
  } catch (error) {
    if (!axios.isAxiosError(error) || !error.response) {
      throw new Error('تعذر الاتصال بالخادم. تحقق من اتصالك وحاول مرة أخرى.');
    }
    const { status, data: body } = error.response as
      { status: number; data?: { message?: string; errors?: Record<string, string[]> } };
    if (status === 401) window.dispatchEvent(new Event('madarek:unauthorized'));
    if (status === 422) throw new Error(Object.values(body?.errors ?? {})[0]?.[0] ?? body?.message ?? 'راجع البيانات المدخلة.');
    if (status === 403) throw new Error('ليس لديك صلاحية لتنفيذ هذا الإجراء.');
    if (status === 413) throw new Error('حجم الملف أكبر من المسموح. ارفعه على جوجل درايف وأضف رابطه.');
    throw new Error('تعذر إتمام الطلب حاليًا. حاول مرة أخرى.');
  }
}

function toFormData(payload: SaveSpecialFilePayload): FormData {
  const form = new FormData();
  if (payload.title !== undefined) form.append('title', payload.title);
  if (payload.description !== undefined) form.append('description', payload.description);
  if (payload.source) form.append('source', payload.source);
  if (payload.is_published !== undefined) form.append('is_published', payload.is_published ? '1' : '0');
  if (payload.drive_url) form.append('drive_url', payload.drive_url);
  if (payload.file) form.append('file', payload.file);
  if (payload.cover) form.append('cover', payload.cover, 'cover.jpg');
  return form;
}

export const getSpecialFiles = () => request<SpecialFile[]>('');

/** Creates the file, or updates it when an id is given. */
export function saveSpecialFile(id: number | null, payload: SaveSpecialFilePayload, onProgress?: (percent: number) => void) {
  const form = toFormData(payload);
  // PHP only reads uploaded files from POST bodies.
  if (id) form.append('_method', 'PUT');
  return request<{ file: SpecialFile }>(id ? `/${id}` : '', 'POST', form, onProgress).then(({ file }) => file);
}

export const deleteSpecialFile = (id: number) => request<{ message: string }>(`/${id}`, 'DELETE');

export const inspectDriveLink = (driveUrl: string) =>
  request<DriveInspection>('/inspect-drive', 'POST', { drive_url: driveUrl });
