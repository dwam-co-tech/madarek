// Spelling-insensitive Arabic matching. Mirrors app/Support/ArabicText.php in the API.

export function arabicKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/(^| )عبد /g, '$1عبد');
}

const TITLES = /^(?:(?:ا|د|م|دكتور|دكتوره|الدكتور|الدكتوره|استاذ|الاستاذ|الاستاذه|الشيخ|المهندس) )+/;

/** Same as arabicKey, but ignores titles such as «د.» and «الشيخ». */
export function personKey(name: string): string {
  const key = arabicKey(name);
  return key.replace(TITLES, '') || key;
}

/** «د. محمد أبو عمر - مصر» → name + country. */
export function splitAuthor(text: string): { name: string; detail: string | null } {
  const [name, ...rest] = text.replace(/\s+/g, ' ').trim().split(/ [-–—] /);
  return { name: name.trim(), detail: rest.join(' - ').trim() || null };
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

type Searchable = { name: string; detail?: string | null; count?: number };

/** Options containing every typed word, best match first. */
export function matchOptions<T extends Searchable>(options: T[], query: string): T[] {
  const key = arabicKey(query);
  if (!key) return options;
  const words = key.split(' ');
  return options
    .map((option) => {
      const name = arabicKey(option.name);
      const haystack = `${name} ${arabicKey(option.detail ?? '')}`;
      if (!words.every((word) => haystack.includes(word))) return null;
      const rank = name.startsWith(key) || personKey(option.name).startsWith(key) ? 0
        : ` ${haystack}`.includes(` ${key}`) ? 1 : 2;
      return { option, rank };
    })
    .filter((entry): entry is { option: T; rank: number } => entry !== null)
    .sort((a, b) => a.rank - b.rank || (b.option.count ?? 0) - (a.option.count ?? 0))
    .map((entry) => entry.option);
}

/** Options that differ from the query only by a small typing mistake. */
export function similarOptions<T extends Searchable>(options: T[], query: string): T[] {
  const key = personKey(query);
  if (key.length < 4) return [];
  const limit = key.length > 6 ? 2 : 1;
  return options.filter((option) => {
    const other = personKey(option.name);
    return Math.abs(other.length - key.length) <= limit && distance(key, other) <= limit;
  });
}

/** Known values mentioned as whole words in a text, allowing «و، ف، ب، ل، ك» prefixes. */
export function mentionedOptions<T extends Searchable>(options: T[], text: string): T[] {
  const haystack = ` ${arabicKey(text)} `;
  return options.filter((option) => {
    const key = arabicKey(option.name);
    return key.length >= 3 && new RegExp(` [وف]?[بلك]?${key} `).test(haystack);
  });
}

/** «مقال واحد، مقالان، 5 مقالات، 12 مقالًا» */
export function articlesLabel(count: number): string {
  if (count === 1) return 'مقال واحد';
  if (count === 2) return 'مقالان';
  return count <= 10 ? `${count} مقالات` : `${count} مقالًا`;
}
