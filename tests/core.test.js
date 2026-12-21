import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeTag,
  processBatch,
  normalizeForMatch,
  splitLinkText,
  titleFromUrl,
  validateLink,
} from '../src/lib/links.js';
import {
  describeFilter,
  emptyMessage,
  facetOptions,
  filterClips,
  filterKey,
  formatTimecode,
  lengthBucket,
  matchesText,
  normalizeSearchText,
} from '../src/lib/filters.js';
import {
  STORAGE_KEY,
  isValidClip,
  loadClips,
  saveClips,
} from '../src/lib/storage.js';

class MemoryStorage {
  constructor(initial = {}) {
    this.map = new Map(Object.entries(initial));
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
}

const baseSeed = [
  {
    id: 'seed-01',
    url: '/seed/01.webm',
    poster: '/seed/01.webp',
    title: 'One',
    tag: 'fantasy',
    favorite: false,
    origin: 'demo',
    addedAt: '2026-12-01T09:00:00.000Z',
    duration: 9.3,
  },
  {
    id: 'user-01',
    url: 'https://cdn.example.com/two.mp4',
    title: 'Two',
    tag: 'field-notes',
    favorite: true,
    origin: 'user',
    addedAt: '2026-12-02T09:00:00.000Z',
  },
];

test('splitLinkText splits on any whitespace and drops empties', () => {
  assert.deepEqual(splitLinkText('  one\n\ttwo   three '), ['one', 'two', 'three']);
  assert.deepEqual(splitLinkText('   '), []);
});

test('validateLink accepts direct HTTPS MP4/WebM links and normalizes them', () => {
  const mp4 = validateLink('https://Example.com/My_Clip.MP4?token=abc&v=2#t=4');
  assert.equal(mp4.ok, true);
  assert.equal(mp4.normalizedUrl, 'https://example.com/My_Clip.MP4?token=abc&v=2');
  assert.equal(mp4.extension, 'mp4');
  assert.equal(mp4.title, 'My Clip');

  const webm = validateLink('https://media.example.org/dir/a%20b.webm?x=1');
  assert.equal(webm.ok, true);
  assert.equal(webm.normalizedUrl, 'https://media.example.org/dir/a%20b.webm?x=1');
  assert.equal(webm.extension, 'webm');
  assert.equal(webm.title, 'A B');
});

test('validateLink rejects HTTP, extensionless, non-direct, and malformed links', () => {
  const rejected = [
    'http://example.com/a.mp4',
    'ftp://example.com/a.mp4',
    'https://example.com/watch?v=a.mp4',
    'https://example.com/no-extension',
    'https://example.com/a.mp4/',
    'https://example.com/a.mov',
    'https://example.com/a.mp4.exe',
    '//example.com/a.mp4',
    'not-a-url',
    'https://user:pass@example.com/a.mp4',
  ];

  for (const token of rejected) {
    const result = validateLink(token);
    assert.equal(result.ok, false, `${token} should be rejected`);
    assert.equal(typeof result.reason, 'string');
    assert.ok(result.reason.length > 0);
  }

  assert.equal(validateLink('http://example.com/a.mp4').reason, 'Only HTTPS links are accepted.');
  assert.equal(validateLink('not-a-url').reason, 'Not a valid URL.');
  assert.match(validateLink('https://example.com/no-extension').reason, /must end in \.mp4 or \.webm/);
});

test('titleFromUrl derives readable titles from filenames and decodes them', () => {
  assert.equal(titleFromUrl('https://example.com/my-great_clip.mp4'), 'My Great Clip');
  assert.equal(titleFromUrl('https://example.com/dir/caf%C3%A9+night.webm?x=1'), 'Café Night');
  assert.equal(titleFromUrl('https://example.com/.mp4'), 'Untitled Clip');
  assert.equal(titleFromUrl('/seed/01-cold-pursuit.mp4'), '01 Cold Pursuit');
});

test('normalizeTag lowercases, strips diacritics, hyphenates and defaults blank to untagged', () => {
  assert.equal(normalizeTag('  Sci-Fi & Film  '), 'sci-fi-film');
  assert.equal(normalizeTag('Película Fantástica'), 'pelicula-fantastica');
  assert.equal(normalizeTag('   '), 'untagged');
  assert.equal(normalizeTag('Trailing -- --'), 'trailing');
  assert.equal(normalizeTag('abc_def/ghi'), 'abc-def-ghi');
  assert.equal(normalizeTag('abcdefghijklmnopqrstuvwxyz'), 'abcdefghijklmnopqrstuvwx');
});

test('normalizeForMatch strips hashes and leaves relative seed paths unchanged', () => {
  assert.equal(
    normalizeForMatch('https://EXAMPLE.com/Clips/One.mp4?token=abc#start'),
    'https://example.com/Clips/One.mp4?token=abc',
  );
  assert.equal(normalizeForMatch('/seed/01.mp4'), '/seed/01.mp4');
});

test('processBatch accepts, skips and rejects lines with clear outcomes', () => {
  const existing = [
    {
      id: 'existing',
      url: 'https://CDN.example.com/Clips/One.mp4?token=abc#old',
      title: 'Existing',
      tag: 'x',
      favorite: false,
      origin: 'user',
      addedAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  let nextId = 0;
  const raw = [
    'https://cdn.example.com/Clips/One.mp4?token=abc#new',
    'http://cdn.example.com/two.mp4',
    'https://cdn.example.com/no-extension',
    'https://cdn.example.com/three.webm?download=1#start',
    'https://cdn.example.com/three.webm?download=1',
    'not-a-url',
    'https://user:pass@cdn.example.com/secret.mp4',
  ].join('\n');

  const result = processBatch(raw, existing, '  Field Notes  ', {
    idFactory: () => `test-${++nextId}`,
    now: () => '2026-12-21T10:00:00.000Z',
  });

  assert.equal(result.tag, 'field-notes');
  assert.equal(result.counts.accepted, 1);
  assert.equal(result.counts.skipped, 2);
  assert.equal(result.counts.rejected, 4);

  assert.equal(result.accepted.length, 1);
  assert.deepEqual(result.accepted[0], {
    id: 'test-1',
    url: 'https://cdn.example.com/three.webm?download=1',
    title: 'Three',
    tag: 'field-notes',
    favorite: false,
    origin: 'user',
    addedAt: '2026-12-21T10:00:00.000Z',
  });

  assert.deepEqual(
    result.outcomes.map((outcome) => outcome.status),
    ['skipped', 'rejected', 'rejected', 'accepted', 'skipped', 'rejected', 'rejected'],
  );
  assert.equal(result.remainingText.split('\n').length, 4);
  assert.ok(result.remainingText.includes('https://cdn.example.com/no-extension'));
  assert.ok(!result.remainingText.includes('three.webm'));
});

test('processBatch uses untagged by default and handles empty input', () => {
  const empty = processBatch('   ', [], '');
  assert.equal(empty.accepted.length, 0);
  assert.equal(empty.outcomes.length, 0);
  assert.equal(empty.remainingText, '');
  assert.equal(empty.tag, 'untagged');

  const result = processBatch('https://example.com/a.mp4', [], '', {
    idFactory: () => 'id-1',
    now: () => 'now',
  });
  assert.equal(result.accepted[0].tag, 'untagged');
});

const sampleClips = [
  {
    id: 'a',
    title: 'Película Soñada',
    tag: 'Ciencia Ficción',
    favorite: true,
    origin: 'user',
    duration: 14.99,
  },
  { id: 'b', title: 'Short Stop', tag: 'city', favorite: false, origin: 'demo', duration: 15 },
  { id: 'c', title: 'Hour', tag: 'city', favorite: false, origin: 'demo', duration: 60 },
  { id: 'd', title: 'Feature', tag: 'cinema', favorite: true, origin: 'demo', duration: 60.01 },
  { id: 'e', title: 'Unknown', tag: 'mystery', favorite: false, origin: 'user' },
];

test('normalizeSearchText and matchesText ignore case and diacritics over title + tag', () => {
  assert.equal(normalizeSearchText('  PELÍCULA   Soñada '), 'pelicula sonada');
  assert.equal(matchesText(sampleClips[0], 'PELICULA'), true);
  assert.equal(matchesText(sampleClips[0], 'ficcion'), true);
  assert.equal(matchesText(sampleClips[0], 'soñada'), true);
  assert.equal(matchesText(sampleClips[0], 'short city'), false);
  assert.equal(matchesText(sampleClips[1], 'short city'), true);
  assert.equal(matchesText(sampleClips[0], '   '), true);
});

test('length boundaries are under 15s, 15–60s inclusive, and over 60s', () => {
  assert.equal(lengthBucket(0), 'short');
  assert.equal(lengthBucket(14.999), 'short');
  assert.equal(lengthBucket(15), 'medium');
  assert.equal(lengthBucket(60), 'medium');
  assert.equal(lengthBucket(60.001), 'long');
  assert.equal(lengthBucket(undefined), null);
  assert.equal(lengthBucket(NaN), null);
  assert.equal(lengthBucket(-1), null);
});

test('filterClips applies exactly one facet at a time', () => {
  const ids = (filter) => filterClips(sampleClips, filter).map((clip) => clip.id);

  assert.deepEqual(ids(null), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(ids({ facet: 'tag', value: 'city' }), ['b', 'c']);
  assert.deepEqual(ids({ facet: 'length', value: 'short' }), ['a']);
  assert.deepEqual(ids({ facet: 'length', value: 'medium' }), ['b', 'c']);
  assert.deepEqual(ids({ facet: 'length', value: 'long' }), ['d']);
  assert.deepEqual(ids({ facet: 'text', value: 'PELICULA' }), ['a']);
  assert.deepEqual(ids({ facet: 'text', value: 'city' }), ['b', 'c']);
  assert.deepEqual(ids({ facet: 'text', value: 'zzz' }), []);
  assert.deepEqual(ids({ facet: 'text', value: '   ' }), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(ids({ facet: 'favorites', value: 'only' }), ['a', 'd']);
  assert.deepEqual(ids({ facet: 'library', value: 'mine' }), ['a', 'e']);
  assert.deepEqual(ids({ facet: 'library', value: 'demo' }), ['b', 'c', 'd']);
});

test('facetOptions reports independent counts for all five facets', () => {
  const tagOptions = facetOptions(sampleClips, 'tag');
  assert.equal(tagOptions[0].value, 'city');
  assert.equal(tagOptions[0].count, 2);
  assert.equal(tagOptions.find((item) => item.value === 'cinema').count, 1);

  assert.deepEqual(
    facetOptions(sampleClips, 'length').map(({ value, count }) => [value, count]),
    [
      ['short', 1],
      ['medium', 2],
      ['long', 1],
    ],
  );
  assert.deepEqual(
    facetOptions(sampleClips, 'favorites').map(({ value, count }) => [value, count]),
    [['only', 2]],
  );
  assert.deepEqual(
    facetOptions(sampleClips, 'library').map(({ value, count }) => [value, count]),
    [
      ['demo', 3],
      ['mine', 2],
    ],
  );
  assert.deepEqual(facetOptions(sampleClips, 'text'), []);
});

test('filterKey, describeFilter and emptyMessage describe state clearly', () => {
  assert.equal(filterKey(null), 'all');
  assert.equal(filterKey({ facet: 'tag', value: 'city' }), 'tag:city');
  assert.equal(filterKey({ facet: 'text', value: '  PELÍCULA  ' }), 'text:pelicula');

  assert.equal(describeFilter({ facet: 'length', value: 'medium' }).full, 'Length / 15–60s');
  assert.equal(describeFilter({ facet: 'text', value: '  noir ' }).valueLabel, '“noir”');
  assert.equal(describeFilter({ facet: 'library', value: 'mine' }).full, 'Library / Mine');

  assert.match(emptyMessage({ facet: 'favorites', value: 'only' }), /No favorites yet/);
  assert.match(emptyMessage({ facet: 'text', value: 'noir' }), /“noir”/);
  assert.match(emptyMessage({ facet: 'library', value: 'mine' }), /No links of your own/);
  assert.match(emptyMessage(null), /No plates in the index/);
});

test('formatTimecode renders a compact m:ss timecode or a placeholder', () => {
  assert.equal(formatTimecode(undefined), '--:--');
  assert.equal(formatTimecode(NaN), '--:--');
  assert.equal(formatTimecode(9.3), '0:09');
  assert.equal(formatTimecode(59.9), '0:59');
  assert.equal(formatTimecode(60), '1:00');
  assert.equal(formatTimecode(66), '1:06');
  assert.equal(formatTimecode(3599), '59:59');
});

test('loadClips falls back to fresh seed copies for missing, invalid or corrupt storage', () => {
  const missing = loadClips(new MemoryStorage(), baseSeed);
  assert.deepEqual(missing, baseSeed);
  assert.notEqual(missing, baseSeed);
  assert.notEqual(missing[0], baseSeed[0]);

  const invalidJson = loadClips(new MemoryStorage({ [STORAGE_KEY]: '{bad json' }), baseSeed);
  assert.deepEqual(invalidJson, baseSeed);

  const notArray = loadClips(new MemoryStorage({ [STORAGE_KEY]: '{"clips":[]}' }), baseSeed);
  assert.deepEqual(notArray, baseSeed);

  const empty = loadClips(new MemoryStorage({ [STORAGE_KEY]: '[]' }), baseSeed);
  assert.deepEqual(empty, baseSeed);

  const badClip = loadClips(
    new MemoryStorage({ [STORAGE_KEY]: JSON.stringify([{ ...baseSeed[0], favorite: 'yes' }]) }),
    baseSeed,
  );
  assert.deepEqual(badClip, baseSeed);

  const noStorage = loadClips(null, baseSeed);
  assert.deepEqual(noStorage, baseSeed);

  const throwing = {
    getItem() {
      throw new Error('blocked');
    },
  };
  assert.deepEqual(loadClips(throwing, baseSeed), baseSeed);
});

test('loadClips restores a valid stored list and saveClips reports success/failure', () => {
  const stored = baseSeed.map((clip, index) => ({ ...clip, favorite: index === 1 }));
  const storage = new MemoryStorage({ [STORAGE_KEY]: JSON.stringify(stored) });

  const loaded = loadClips(storage, baseSeed);
  assert.deepEqual(loaded, stored);
  assert.notEqual(loaded, stored);

  const writes = new MemoryStorage();
  assert.equal(saveClips(writes, stored), true);
  assert.deepEqual(loadClips(writes, baseSeed), stored);
  assert.equal(saveClips(null, stored), false);

  const full = {
    setItem() {
      throw new Error('quota');
    },
  };
  assert.equal(saveClips(full, stored), false);
});

test('isValidClip rejects malformed clip entries', () => {
  assert.equal(isValidClip(baseSeed[0]), true);
  assert.equal(isValidClip(null), false);
  assert.equal(isValidClip([]), false);
  assert.equal(isValidClip({ ...baseSeed[0], id: '' }), false);
  assert.equal(isValidClip({ ...baseSeed[0], origin: 'elsewhere' }), false);
  assert.equal(isValidClip({ ...baseSeed[0], duration: -2 }), false);
  assert.equal(isValidClip({ ...baseSeed[0], poster: 4 }), false);
  assert.equal(isValidClip({ ...baseSeed[0], duration: undefined }), true);
});
