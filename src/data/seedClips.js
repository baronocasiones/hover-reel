const BASE_URL = import.meta.env?.BASE_URL || '/';

function seedAsset(file) {
  return `${BASE_URL}seed/${file}`;
}

/**
 * Bundled demo clips. Durations were measured with ffprobe after encoding.
 * Each film is silent, H.264 MP4 with faststart, and has a WebP poster cut
 * from a real frame. Paths follow Vite's base so a subpath deploy works.
 */
export const SEED_CLIPS = [
  {
    id: 'seed-01',
    url: seedAsset('01-cold-pursuit.mp4'),
    poster: seedAsset('01-cold-pursuit.webp'),
    title: 'A Cold Pursuit',
    tag: 'fantasy',
    favorite: false,
    origin: 'demo',
    addedAt: '2026-12-01T09:00:00.000Z',
    duration: 9.3,
  },
  {
    id: 'seed-02',
    url: seedAsset('02-market-below.mp4'),
    poster: seedAsset('02-market-below.webp'),
    title: 'The Market Below',
    tag: 'fantasy',
    favorite: true,
    origin: 'demo',
    addedAt: '2026-12-01T09:01:00.000Z',
    duration: 12,
  },
  {
    id: 'seed-03',
    url: seedAsset('03-the-burrow.mp4'),
    poster: seedAsset('03-the-burrow.webp'),
    title: 'The Burrow',
    tag: 'animation',
    favorite: false,
    origin: 'demo',
    addedAt: '2026-12-01T09:02:00.000Z',
    duration: 10,
  },
  {
    id: 'seed-04',
    url: seedAsset('04-three-rodents.mp4'),
    poster: seedAsset('04-three-rodents.webp'),
    title: 'Three Rodents',
    tag: 'animation',
    favorite: true,
    origin: 'demo',
    addedAt: '2026-12-01T09:03:00.000Z',
    duration: 17.791667,
  },
  {
    id: 'seed-05',
    url: seedAsset('05-drift.mp4'),
    poster: seedAsset('05-drift.webp'),
    title: 'Drift',
    tag: 'nature',
    favorite: false,
    origin: 'demo',
    addedAt: '2026-12-01T09:04:00.000Z',
    duration: 10,
  },
  {
    id: 'seed-06',
    url: seedAsset('06-sintel-open-movie.mp4'),
    poster: seedAsset('06-sintel-open-movie.webp'),
    title: 'Sintel: Open Movie',
    tag: 'cinema',
    favorite: false,
    origin: 'demo',
    addedAt: '2026-12-01T09:05:00.000Z',
    duration: 66,
  },
];

export const SEED_IDS = new Set(SEED_CLIPS.map((clip) => clip.id));
