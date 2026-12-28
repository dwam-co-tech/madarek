const arabicRegions = new Intl.DisplayNames(['ar'], { type: 'region', fallback: 'none' });

/** Never expose an untranslated API label in the chart or table. */
export function countryName(code: string, fallback: string): string {
  const normalized = code?.trim().toUpperCase();
  const name = /^[A-Z]{2}$/.test(normalized) ? arabicRegions.of(normalized) : undefined;
  return name ?? (/[ء-ي]/.test(fallback) ? fallback : 'دولة غير محددة');
}
