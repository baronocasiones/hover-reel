import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Star, Trash, WarningCircle } from '@phosphor-icons/react';
import { formatTimecode } from '../lib/filters.js';

function padIndex(index) {
  return String(index).padStart(2, '0');
}

function extensionOf(clip) {
  try {
    const path = new URL(clip.url, 'https://local.invalid').pathname;
    const match = /\.(mp4|webm)$/i.exec(path);
    return match ? match[1].toUpperCase() : 'VIDEO';
  } catch {
    return 'VIDEO';
  }
}

function TitleTile({ clip, index }) {
  return (
    <div className="title-tile" aria-hidden="true">
      <span className="tile-top">
        <span>{padIndex(index)}</span>
        <span>{extensionOf(clip)} / DIRECT</span>
      </span>
      <span className="tile-title">{clip.title}</span>
      <span className="tile-foot">Awaiting first frame</span>
    </div>
  );
}

function SideCard({ clip, index, error }) {
  return (
    <article
      className="clip-card clip-card--side"
      data-clip-id={clip.id}
      data-origin={clip.origin}
      aria-hidden="true"
    >
      <div className="card-media">
        {clip.poster ? (
          <img src={clip.poster} alt="" draggable={false} />
        ) : (
          <TitleTile clip={clip} index={index} />
        )}
        {error ? <span className="side-error-mark" aria-hidden="true" /> : null}
      </div>
      <div className="side-meta">
        <span className="side-index">{padIndex(index)}</span>
        <h3 className="side-title">{clip.title}</h3>
        <span className="side-time">{formatTimecode(clip.duration)}</span>
      </div>
    </article>
  );
}

export default function ClipCard({
  clip,
  index,
  hidden = false,
  active = false,
  progress = 0,
  error = null,
  variant = 'grid',
  onVideoRef,
  onVideoError,
  onHoverStart,
  onHoverEnd,
  onToggle,
  onTagClick,
  onToggleFavorite,
  onRemove,
}) {
  const isSide = variant === 'helix-side';
  const interactive = !isSide;
  const videoRef = useRef(null);
  const [hasFrame, setHasFrame] = useState(false);

  useEffect(() => {
    if (!interactive) {
      setHasFrame(false);
      return undefined;
    }

    const video = videoRef.current;
    if (!video) return undefined;

    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.playbackRate = 2;

    onVideoRef(clip.id, video);
    return () => onVideoRef(clip.id, null);
  }, [clip.id, interactive, onVideoRef]);

  if (isSide) {
    return <SideCard clip={clip} index={index} error={error} />;
  }

  const showTitleTile = !clip.poster && !hasFrame;
  const progressPercent = Math.min(100, Math.max(0, progress * 100));

  const handlePointerEnter = (event) => {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    onHoverStart?.(clip.id);
  };

  const handlePointerLeave = (event) => {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    onHoverEnd?.(clip.id);
  };

  return (
    <article
      className={`clip-card${active ? ' is-active' : ''}`}
      data-clip-id={clip.id}
      data-origin={clip.origin}
      hidden={hidden}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      <div className="card-rule">
        <span className="card-index">{padIndex(index)}</span>
        <span className="card-origin">{clip.origin === 'demo' ? 'Demo' : 'Linked'}</span>
      </div>

      <div className="card-media">
        <video
          ref={videoRef}
          src={clip.url}
          poster={clip.poster || undefined}
          preload="metadata"
          muted
          loop
          playsInline
          tabIndex={-1}
          aria-hidden="true"
          disablePictureInPicture
          onLoadedMetadata={(event) => {
            event.currentTarget.playbackRate = 2;
          }}
          onPlaying={() => setHasFrame(true)}
          onError={(event) => onVideoError?.(clip.id, event.currentTarget.error)}
        />

        {showTitleTile ? <TitleTile clip={clip} index={index} /> : null}

        {error ? (
          <div className="media-error" role="status">
            <WarningCircle size={18} weight="bold" aria-hidden="true" />
            <span className="media-error-copy">
              <span className="media-error-label">{error.label}</span>
              <span className="media-error-text">{error.message}</span>
            </span>
          </div>
        ) : null}

        {active ? (
          <div className="preview-progress" aria-hidden="true">
            <span style={{ width: `${progressPercent}%` }} />
          </div>
        ) : null}

        <button
          type="button"
          className="media-toggle"
          aria-label={active ? `Pause preview of ${clip.title}` : `Play preview of ${clip.title}`}
          aria-pressed={active}
          onClick={() => onToggle?.(clip.id)}
        >
          <span className="play-control" aria-hidden="true">
            {active ? <Pause size={14} weight="fill" /> : <Play size={14} weight="fill" />}
            <span>{active ? 'Pause' : 'Play'}</span>
          </span>
        </button>
      </div>

      <div className="card-body">
        <h3 className="card-title" title={clip.title}>
          {clip.title}
        </h3>
        <button
          type="button"
          className="tag-link"
          onClick={() => onTagClick(clip.tag)}
          aria-label={`Filter by tag ${clip.tag}`}
        >
          {clip.tag}
        </button>
      </div>

      <div className="card-foot">
        <div className="card-facts">
          <span className="timecode">{formatTimecode(clip.duration)}</span>
          <span className={`rate-mark${active ? ' is-active' : ''}`} title="Previews play at 2× speed">
            2×
          </span>
        </div>
        <div className="card-actions">
          <button
            type="button"
            className={`icon-button star-button${clip.favorite ? ' is-on' : ''}`}
            aria-label={clip.favorite ? `Remove ${clip.title} from favorites` : `Add ${clip.title} to favorites`}
            aria-pressed={clip.favorite}
            onClick={() => onToggleFavorite(clip.id)}
          >
            <Star size={19} weight={clip.favorite ? 'fill' : 'regular'} aria-hidden="true" />
          </button>
          {clip.origin === 'user' ? (
            <button
              type="button"
              className="icon-button remove-button"
              aria-label={`Remove ${clip.title} from the index`}
              onClick={() => onRemove(clip.id)}
            >
              <Trash size={18} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
