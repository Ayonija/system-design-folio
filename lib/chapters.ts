// Published chapters in reading order.
export const CHAPTERS: { num: number; slug: string }[] = [
  { num: 1, slug: 'scaling-from-zero' },
  { num: 2, slug: 'back-of-the-envelope' },
  { num: 3, slug: 'system-design-interview-framework' },
  { num: 4, slug: 'rate-limiter' },
  { num: 5, slug: 'consistent-hashing' },
  { num: 6, slug: 'key-value-store' },
  { num: 7, slug: 'unique-id-generator' },
  { num: 8, slug: 'url-shortener' },
  { num: 9, slug: 'web-crawler' },
  { num: 10, slug: 'notification-system' },
  { num: 11, slug: 'news-feed' },
  { num: 12, slug: 'chat-system' },
  { num: 13, slug: 'search-autocomplete' },
  { num: 14, slug: 'youtube' },
  { num: 15, slug: 'google-drive' },
  { num: 16, slug: 'database-decisions' },
];

export const chapterHref = (slug: string) => `/chapters/${slug}`;

const indexOf = (pathname: string) => CHAPTERS.findIndex(c => pathname.replace(/\/$/, '') === chapterHref(c.slug));

/** The chapter after the one at `pathname`, or undefined on the last chapter. */
export function nextChapter(pathname: string) {
  const k = indexOf(pathname);
  return k >= 0 ? CHAPTERS[k + 1] : undefined;
}

/** The chapter before the one at `pathname`, or undefined on the first chapter. */
export function prevChapter(pathname: string) {
  const k = indexOf(pathname);
  return k > 0 ? CHAPTERS[k - 1] : undefined;
}
