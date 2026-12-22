import { buildApiUrl } from './api';
import { getAuthToken } from './auth.service';
import type { ArticleOptions, Author, SaveAuthorPayload } from './authors.model';

export class AuthorRequestError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'AuthorRequestError';
  }
}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = getAuthToken();
  let response: Response;
  try {
    response = await fetch(buildApiUrl(path), {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new AuthorRequestError('تعذر الاتصال بالخادم. تحقق من اتصالك وحاول مرة أخرى.', 0);
  }

  const data = await response.json().catch(() => null) as
    { message?: string; errors?: Record<string, string[]> } | null;
  if (response.ok) return data as T;

  if (response.status === 401 && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('madarek:unauthorized'));
  }
  const message = response.status === 422
    ? Object.values(data?.errors ?? {})[0]?.[0] ?? data?.message
    : response.status === 403 ? 'ليس لديك صلاحية لتنفيذ هذا الإجراء.' : undefined;
  throw new AuthorRequestError(message ?? 'تعذر إتمام الطلب حاليًا. حاول مرة أخرى.', response.status);
}

export const getAuthors = () => request<Author[]>('/api/admin/authors');
export const createAuthor = (payload: SaveAuthorPayload) =>
  request<{ author: Author }>('/api/admin/authors', 'POST', payload);
export const updateAuthor = (id: number, payload: SaveAuthorPayload) =>
  request<{ author: Author }>(`/api/admin/authors/${id}`, 'PUT', payload);
export const deleteAuthor = (id: number) =>
  request<{ message: string }>(`/api/admin/authors/${id}`, 'DELETE');

/** Suggestions for the article form: registered authors and topic values in use. */
export const getArticleOptions = () => request<ArticleOptions>('/api/admin/article-options');
