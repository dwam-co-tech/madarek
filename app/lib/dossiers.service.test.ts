import { createDossier, deleteDossier, DossierRequestError, getDossier, getDossiers, updateDossier } from './dossiers.service';

jest.mock('./auth.service', () => ({ getAuthToken: () => 'test-token' }));

const mockFetch = jest.fn();
global.fetch = mockFetch;
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const payload = { title: 'Test', slug: 'test', intro: '', status: 'draft' as const, article_ids: [8, 3] };

beforeEach(() => mockFetch.mockReset());

it('uses the global admin endpoints and sends JSON without a cover file', async () => {
  mockFetch.mockResolvedValue(ok({ dossier: {} }));
  await getDossiers();
  await getDossier(9);
  await createDossier(payload);
  expect(mockFetch.mock.calls.map(([url]) => url)).toEqual([
    expect.stringMatching(/\/api\/admin\/dossiers$/),
    expect.stringContaining('/api/admin/dossiers/9'),
    expect.stringMatching(/\/api\/admin\/dossiers$/),
  ]);
  const init = mockFetch.mock.calls[2][1] as RequestInit;
  expect(init.method).toBe('POST');
  expect(init.headers).toMatchObject({ Authorization: 'Bearer test-token' });
  expect(JSON.parse(init.body as string)).toEqual(payload);
});

it('sends JSON PUT to clear articles and remove an existing cover', async () => {
  mockFetch.mockResolvedValue(ok({ dossier: {} }));
  await updateDossier(9, { ...payload, article_ids: [], cover_image: null });
  const init = mockFetch.mock.calls[0][1] as RequestInit;
  expect(init.method).toBe('PUT');
  expect(JSON.parse(init.body as string)).toMatchObject({ article_ids: [], cover_image: null });
  await deleteDossier(9);
  expect(mockFetch.mock.calls[1][1].method).toBe('DELETE');
});

it('replaces cover through Laravel multipart method spoofing and preserves order', async () => {
  mockFetch.mockResolvedValue(ok({ dossier: {} }));
  const file = new File(['image'], 'cover.png', { type: 'image/png' });
  await updateDossier(9, { ...payload, cover_image: file });
  const init = mockFetch.mock.calls[0][1] as RequestInit;
  expect(init.method).toBe('POST');
  const form = init.body as FormData;
  expect(form.get('_method')).toBe('PUT');
  expect(form.get('cover_image')).toBe(file);
  expect(form.getAll('article_ids[0]')).toEqual(['8']);
  expect(form.getAll('article_ids[1]')).toEqual(['3']);
});

it('surfaces safe validation messages without exposing server internals', async () => {
  mockFetch.mockResolvedValue({ ok: false, status: 422, json: async () => ({ message: 'Exception stack trace', errors: { slug: ['SQL exception'] } }) });
  await expect(createDossier(payload)).rejects.toMatchObject({ status: 422, errors: { slug: [expect.stringContaining('الرابط')] } });
  try { await createDossier(payload); } catch (error) {
    expect(error).toBeInstanceOf(DossierRequestError);
    expect((error as Error).message).not.toContain('SQL');
  }
});

it('reports network failures in Arabic', async () => {
  mockFetch.mockRejectedValue(new TypeError('failed to fetch'));
  await expect(getDossiers()).rejects.toMatchObject({ status: 0, message: expect.stringContaining('الاتصال') });
});
