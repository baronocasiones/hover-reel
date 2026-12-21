export const STORAGE_KEY = 'hover-reel.v1.clips';

export function cloneSeedClips(seedClips) {
  return seedClips.map((clip) => ({ ...clip }));
}

export function isValidClip(clip) {
  if (!clip || typeof clip !== 'object' || Array.isArray(clip)) return false;

  const hasRequiredStrings =
    typeof clip.id === 'string' &&
    clip.id.length > 0 &&
    typeof clip.url === 'string' &&
    clip.url.length > 0 &&
    typeof clip.title === 'string' &&
    typeof clip.tag === 'string' &&
    clip.tag.length > 0;

  const hasValidFields =
    typeof clip.favorite === 'boolean' &&
    (clip.origin === 'demo' || clip.origin === 'user') &&
    (typeof clip.addedAt === 'string' || typeof clip.addedAt === 'number');

  const validDuration =
    clip.duration === undefined ||
    (typeof clip.duration === 'number' && Number.isFinite(clip.duration) && clip.duration >= 0);

  const validPoster = clip.poster === undefined || typeof clip.poster === 'string';

  return hasRequiredStrings && hasValidFields && validDuration && validPoster;
}

/**
 * Loads the complete clip list or falls back to a fresh copy of the bundled
 * demo set when storage is missing, malformed, or not the expected shape.
 */
export function loadClips(storage, seedClips) {
  const fallback = () => cloneSeedClips(seedClips);

  try {
    if (!storage || typeof storage.getItem !== 'function') return fallback();
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return fallback();

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return fallback();
    if (!parsed.every(isValidClip)) return fallback();

    return parsed.map((clip) => ({ ...clip }));
  } catch {
    return fallback();
  }
}

export function saveClips(storage, clips) {
  try {
    if (!storage || typeof storage.setItem !== 'function') return false;
    storage.setItem(STORAGE_KEY, JSON.stringify(clips));
    return true;
  } catch {
    return false;
  }
}

export function getBrowserStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}
