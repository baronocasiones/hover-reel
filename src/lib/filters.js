export const FACETS = [
  { id: 'tag', label: 'Tag' },
  { id: 'length', label: 'Length' },
  { id: 'text', label: 'Text' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'library', label: 'Library' },
];

export const LENGTH_OPTIONS = [
  { value: 'short', label: 'Under 15s' },
  { value: 'medium', label: '15–60s' },
  { value: 'long', label: 'Over 60s' },
];

export const FACET_LABELS = Object.fromEntries(FACETS.map((facet) => [facet.id, facet.label]));

export function normalizeSearchText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function getDuration(clip) {
  const duration = clip?.duration;
  return typeof duration === 'number' && Number.isFinite(duration) && duration >= 0 ? duration : null;
}

export function lengthBucket(duration) {
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration < 0) return null;
  if (duration < 15) return 'short';
  if (duration <= 60) return 'medium';
  return 'long';
}

export function isInLengthBucket(duration, bucket) {
  const actual = lengthBucket(duration);
  return actual !== null && actual === bucket;
}

export function matchesText(clip, query) {
  const needle = normalizeSearchText(query);
  if (!needle) return true;
  const haystack = normalizeSearchText(`${clip?.title ?? ''} ${clip?.tag ?? ''}`);
  return needle.split(' ').every((token) => haystack.includes(token));
}

export function matchesFilter(clip, filter) {
  if (!filter) return true;

  switch (filter.facet) {
    case 'tag':
      return clip.tag === filter.value;
    case 'length':
      return isInLengthBucket(getDuration(clip), filter.value);
    case 'text':
      return matchesText(clip, filter.value);
    case 'favorites':
      return clip.favorite === true;
    case 'library': {
      const origin = filter.value === 'mine' ? 'user' : filter.value === 'demo' ? 'demo' : null;
      return clip.origin === origin;
    }
    default:
      return true;
  }
}

export function filterClips(clips, filter) {
  if (!filter) return clips;
  return clips.filter((clip) => matchesFilter(clip, filter));
}

export function filterKey(filter) {
  if (!filter) return 'all';
  if (filter.facet === 'text') return `text:${normalizeSearchText(filter.value)}`;
  return `${filter.facet}:${filter.value}`;
}

export function facetOptions(clips, facet) {
  if (facet === 'tag') {
    const counts = new Map();
    for (const clip of clips) {
      counts.set(clip.tag, (counts.get(clip.tag) || 0) + 1);
    }
    return Array.from(counts, ([value, count]) => ({ value, label: value, count })).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label),
    );
  }

  if (facet === 'length') {
    return LENGTH_OPTIONS.map((option) => ({
      ...option,
      count: clips.filter((clip) => isInLengthBucket(getDuration(clip), option.value)).length,
    }));
  }

  if (facet === 'favorites') {
    return [{ value: 'only', label: 'Favorited', count: clips.filter((clip) => clip.favorite).length }];
  }

  if (facet === 'library') {
    return [
      { value: 'demo', label: 'Demo', count: clips.filter((clip) => clip.origin === 'demo').length },
      { value: 'mine', label: 'Mine', count: clips.filter((clip) => clip.origin === 'user').length },
    ];
  }

  return [];
}

export function describeFilter(filter) {
  if (!filter) return null;

  const facetLabel = FACET_LABELS[filter.facet] || filter.facet;
  let valueLabel = filter.value;

  if (filter.facet === 'tag') valueLabel = filter.value;
  if (filter.facet === 'length') {
    valueLabel = LENGTH_OPTIONS.find((option) => option.value === filter.value)?.label || filter.value;
  }
  if (filter.facet === 'text') valueLabel = `“${filter.value.trim()}”`;
  if (filter.facet === 'favorites') valueLabel = 'Favorited';
  if (filter.facet === 'library') valueLabel = filter.value === 'mine' ? 'Mine' : 'Demo';

  return { facetLabel, valueLabel, full: `${facetLabel} / ${valueLabel}` };
}

export function emptyMessage(filter) {
  if (!filter) return 'No plates in the index yet. Add a direct video link to begin.';

  switch (filter.facet) {
    case 'tag':
      return `No plates carry the tag “${filter.value}”.`;
    case 'length':
      return `No plates in the ${describeFilter(filter).valueLabel} band.`;
    case 'text':
      return `No titles or tags match “${filter.value.trim()}”.`;
    case 'favorites':
      return 'No favorites yet. Star a plate to keep it in this cut.';
    case 'library':
      return filter.value === 'mine'
        ? 'No links of your own yet. Paste a direct .mp4 or .webm URL to start.'
        : 'No demo plates remain.';
    default:
      return 'No plates match this filter.';
  }
}

export function formatTimecode(duration) {
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration < 0) return '--:--';
  const totalSeconds = Math.floor(duration + 1e-6);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
