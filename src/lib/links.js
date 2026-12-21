const EXTENSION_RE = /\.(mp4|webm)$/i;
const DIACRITICS_RE = /\p{Diacritic}/gu;

function decodeSafely(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function splitLinkText(rawText) {
  return String(rawText ?? '')
    .split(/\s+/)
    .filter(Boolean);
}

/** Stable comparison form for URLs. Relative seed paths are returned as-is. */
export function normalizeForMatch(value) {
  try {
    const url = new URL(String(value));
    url.hash = '';
    return url.href;
  } catch {
    return String(value ?? '').trim();
  }
}

export function titleFromUrl(urlString) {
  let pathname = '';
  try {
    pathname = new URL(urlString).pathname;
  } catch {
    pathname = String(urlString ?? '').split(/[?#]/)[0];
  }

  const segment = pathname.split('/').filter(Boolean).pop() || '';
  let title = decodeSafely(segment)
    .replace(EXTENSION_RE, '')
    .replace(/[_+]+/g, ' ')
    .replace(/-+/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title) title = 'Untitled clip';

  return title.replace(/(^|\s)(\p{L})/gu, (_, space, letter) => `${space}${letter.toLocaleUpperCase()}`);
}

export function normalizeTag(rawTag) {
  const normalized = String(rawTag ?? '')
    .normalize('NFD')
    .replace(DIACRITICS_RE, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  const shortened = Array.from(normalized).slice(0, 24).join('').replace(/-+$/g, '');
  return shortened || 'untagged';
}

/**
 * Accepts direct HTTPS MP4/WebM files only. Query strings are allowed;
 * the pathname itself must end in .mp4 or .webm.
 */
export function validateLink(token) {
  const raw = String(token ?? '').trim();
  if (!raw) return { ok: false, reason: 'Enter a direct video URL.' };

  let url;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: 'Not a valid URL.' };
  }

  if (url.protocol !== 'https:') {
    return { ok: false, reason: 'Only HTTPS links are accepted.' };
  }
  if (!url.hostname) {
    return { ok: false, reason: 'The link needs a host name.' };
  }
  if (url.username || url.password) {
    return { ok: false, reason: 'Links with credentials are not accepted.' };
  }
  if (!EXTENSION_RE.test(url.pathname)) {
    return {
      ok: false,
      reason: 'The URL path must end in .mp4 or .webm (query strings are allowed).',
    };
  }

  url.hash = '';
  const normalizedUrl = url.href;

  return {
    ok: true,
    normalizedUrl,
    extension: url.pathname.toLowerCase().endsWith('.webm') ? 'webm' : 'mp4',
    title: titleFromUrl(normalizedUrl),
  };
}

function defaultIdFactory() {
  if (globalThis.crypto?.randomUUID) return `clip-${globalThis.crypto.randomUUID()}`;
  return `clip-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Validates a pasted batch against existing clips. Duplicates are skipped,
 * invalid tokens are rejected and kept in `remainingText`, valid links become
 * user clips sharing one normalized batch tag.
 */
export function processBatch(
  rawText,
  existingClips = [],
  rawTag = '',
  { idFactory = defaultIdFactory, now = () => new Date().toISOString() } = {},
) {
  const tokens = splitLinkText(rawText);
  const tag = normalizeTag(rawTag);

  const known = new Set();
  for (const clip of existingClips) {
    if (clip && typeof clip.url === 'string') known.add(normalizeForMatch(clip.url));
  }

  const accepted = [];
  const outcomes = [];
  const rejectedTokens = [];

  for (const token of tokens) {
    const result = validateLink(token);

    if (!result.ok) {
      const outcome = { token, status: 'rejected', reason: result.reason };
      outcomes.push(outcome);
      rejectedTokens.push(token);
      continue;
    }

    if (known.has(result.normalizedUrl)) {
      outcomes.push({
        token,
        status: 'skipped',
        title: result.title,
        reason: 'Already in the collection.',
      });
      continue;
    }

    known.add(result.normalizedUrl);
    const clip = {
      id: idFactory(),
      url: result.normalizedUrl,
      title: result.title,
      tag,
      favorite: false,
      origin: 'user',
      addedAt: now(),
    };
    accepted.push(clip);
    outcomes.push({
      token,
      status: 'accepted',
      title: clip.title,
      clipId: clip.id,
      reason: `Added as “${clip.title}”.`,
    });
  }

  const counts = outcomes.reduce(
    (totals, outcome) => {
      totals[outcome.status] += 1;
      return totals;
    },
    { accepted: 0, skipped: 0, rejected: 0 },
  );

  return {
    accepted,
    outcomes,
    remainingText: rejectedTokens.join('\n'),
    counts,
    tag,
  };
}
