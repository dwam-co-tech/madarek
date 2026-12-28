import { buildApiUrl } from './api';
import { getAuthToken } from './auth.service';
import type { DeleteDossierResponse, Dossier, DossierResponse, SaveDossierPayload } from './dossiers.model';

export class DossierRequestError extends Error {
  constructor(message: string, public readonly status: number, public readonly errors: Record<string, string[]> = {}) {
    super(message);
    this.name = 'DossierRequestError';
  }
}

const validationMessages: Record<string, string> = {
  title: 'يرجى إدخال عنوان صالح للملف.',
  slug: 'الرابط غير صالح أو مستخدم في ملف آخر. استخدم أحرفاً وأرقاماً وشرطات فقط.',
  intro: 'يرجى مراجعة مقدمة الملف.',
  status: 'الحالة غير صالحة.',
  article_ids: 'تحقق من المقالات المحددة: يجب أن تكون موجودة وغير محذوفة وألا تتكرر.',
  cover_image: 'صورة الغلاف غير صالحة. اختر صورة JPEG أو PNG أو WebP بالحجم المسموح.',
};

function errorFor(status: number, data: unknown): DossierRequestError {
  const body = data && typeof data === 'object' ? data as { errors?: unknown } : {};
  const errors = body.errors && typeof body.errors === 'object' ? body.errors as Record<string, unknown> : {};
  const fields = Object.keys(errors);
  const safeErrors: Record<string, string[]> = {};
  for (const field of fields) {
    const label = field.startsWith('article_ids.') ? 'article_ids' : field;
    safeErrors[field] = [validationMessages[label] ?? 'يرجى مراجعة البيانات المدخلة.'];
  }
  const message = status === 401 ? 'انتهت جلسة الدخول. يرجى تسجيل الدخول مجدداً.'
    : status === 403 ? 'ليس لديك صلاحية لإدارة ملفات الأعداد.'
    : status === 404 ? 'العنصر المطلوب غير موجود.'
    : status === 422 ? (fields.length ? safeErrors[fields[0]][0] : 'يرجى مراجعة البيانات المدخلة.')
    : 'تعذر إتمام الطلب حالياً. حاول مرة أخرى.';
  if (status === 401 && typeof window !== 'undefined') window.dispatchEvent(new Event('madarek:unauthorized'));
  return new DossierRequestError(message, status, safeErrors);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  let res: Response;
  try {
    res = await fetch(buildApiUrl(path), {
      ...init,
      headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
    });
  } catch {
    throw new DossierRequestError('تعذر الاتصال بالخادم. تحقق من اتصالك وحاول مرة أخرى.', 0);
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) throw errorFor(res.status, data);
  return data as T;
}

// Multipart is only needed to send a cover file; PHP reads it from POST alone,
// so an update spoofs PUT. JSON keeps empty lists and a removed cover intact.
function save<T>(path: string, method: 'POST' | 'PUT', payload: SaveDossierPayload) {
  const { cover_image: cover, ...fields } = payload;
  if (!(cover instanceof File)) {
    return request<T>(path, {
      method, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cover === null ? { ...fields, cover_image: null } : fields),
    });
  }
  const form = new FormData();
  form.append('title', fields.title);
  form.append('slug', fields.slug);
  form.append('intro', fields.intro);
  form.append('status', fields.status);
  fields.article_ids.forEach((id, index) => form.append(`article_ids[${index}]`, String(id)));
  form.append('cover_image', cover);
  if (method === 'PUT') form.append('_method', 'PUT');
  return request<T>(path, { method: 'POST', body: form });
}

export const getDossiers = () => request<Dossier[]>('/api/admin/dossiers');
export const getDossier = (id: number) => request<DossierResponse>(`/api/admin/dossiers/${id}`);
export const createDossier = (payload: SaveDossierPayload) => save<DossierResponse>('/api/admin/dossiers', 'POST', payload);
export const updateDossier = async (id: number, payload: SaveDossierPayload) => {
  const result = await save<DossierResponse>(`/api/admin/dossiers/${id}`, 'PUT', payload);
  // Multipart cannot encode an empty array; clear the articles with a JSON PUT.
  if (payload.cover_image instanceof File && !payload.article_ids.length) {
    return request<DossierResponse>(`/api/admin/dossiers/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ article_ids: [] }),
    });
  }
  return result;
};
export const deleteDossier = (id: number) => request<DeleteDossierResponse>(`/api/admin/dossiers/${id}`, { method: 'DELETE' });
