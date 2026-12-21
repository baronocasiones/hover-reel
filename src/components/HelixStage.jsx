import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, GridFour } from '@phosphor-icons/react';
import ClipCard from './ClipCard.jsx';

const STEP_DEGREES = 38;
const RADIUS_X = 330;
const RADIUS_Z = 255;
const VERTICAL_STEP = 64;
const DRAG_PIXELS_PER_CARD = 150;
const SNAP_MS = 330;
const WINDOW_RADIUS = 3;

function mod(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

function pad(value) {
  return String(value).padStart(2, '0');
}

/**
 * Returns at most seven cards around the active slot. When there are seven
 * or fewer clips every clip is present; with more, a seven-neighbour window
 * wraps around both ends of the collection.
 */
function windowItems(clips, phase) {
  const n = clips.length;
  if (n === 0) return [];
  const center = Math.round(phase);
  const frontIndex = mod(center, n);

  if (n === 1) {
    return [{ clip: clips[0], index: 0, offset: 0, isFront: true }];
  }

  if (n <= 7) {
    const half = Math.floor(n / 2);
    return clips
      .map((clip, index) => {
        const relative = mod(index - center + half, n) - half;
        const offset = relative + (center - phase);
        return { clip, index, offset, isFront: index === frontIndex };
      })
      .sort((a, b) => a.offset - b.offset);
  }

  return Array.from({ length: WINDOW_RADIUS * 2 + 1 }, (_, position) => {
    const slot = position - WINDOW_RADIUS;
    const rawIndex = center + slot;
    const index = mod(rawIndex, n);
    const offset = rawIndex - phase;
    return { clip: clips[index], index, offset, isFront: index === frontIndex };
  }).sort((a, b) => a.offset - b.offset);
}

function slotGeometry(offset) {
  const angle = offset * STEP_DEGREES;
  const radians = (angle * Math.PI) / 180;
  const x = Math.sin(radians) * RADIUS_X;
  const y = offset * VERTICAL_STEP;
  const z = (Math.cos(radians) - 1) * RADIUS_Z;
  const absolute = Math.abs(offset);
  const depthScale = 1 - Math.min(0.15, absolute * 0.032);
  const opacity = 1 - Math.min(0.24, absolute * 0.06);
  const yaw = -offset * 4.5;

  return {
    transform: `translate(-50%, -50%) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) rotateY(${yaw.toFixed(2)}deg) scale(${depthScale.toFixed(4)})`,
    opacity: Number(opacity.toFixed(3)),
    zIndex: Math.round(100 - absolute * 10),
  };
}

export default function HelixStage({
  clips,
  filterKey,
  indexLookup,
  activeId,
  progress,
  errors,
  onVideoRef,
  onVideoError,
  onHoverStart,
  onHoverEnd,
  onTogglePreview,
  onTagClick,
  onToggleFavorite,
  onRemove,
  onStopPreview,
  onExit,
}) {
  const [phase, setPhase] = useState(0);
  const [snapping, setSnapping] = useState(false);
  const phaseRef = useRef(0);
  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const snapTimerRef = useRef(0);
  const wheelLockRef = useRef(0);
  const rotateByRef = useRef(null);
  const n = clips.length;
  const nRef = useRef(n);
  nRef.current = n;
  phaseRef.current = phase;

  const listKey = clips.map((clip) => clip.id).join('|');
  const resetKey = `${filterKey}|${listKey}`;

  useEffect(() => {
    window.clearTimeout(snapTimerRef.current);
    dragRef.current = null;
    setSnapping(false);
    phaseRef.current = 0;
    setPhase(0);
  }, [resetKey]);

  useEffect(() => {
    return () => window.clearTimeout(snapTimerRef.current);
  }, []);

  const items = useMemo(() => windowItems(clips, phase), [clips, phase]);

  const frontIndex = n > 0 ? mod(Math.round(phase), n) : -1;
  const activeClip = frontIndex >= 0 ? clips[frontIndex] : null;
  const activePosition = frontIndex + 1;

  const snapPhase = (target, { keepStageFocus = false } = {}) => {
    const changed = phaseRef.current !== target;
    phaseRef.current = target;
    if (!changed) return;

    setSnapping(true);
    setPhase(target);
    window.clearTimeout(snapTimerRef.current);
    snapTimerRef.current = window.setTimeout(() => setSnapping(false), SNAP_MS + 20);

    if (keepStageFocus) {
      window.requestAnimationFrame(() => stageRef.current?.focus({ preventScroll: true }));
    }
  };

  const rotateBy = (delta, keepStageFocus = false) => {
    if (nRef.current <= 1) return;
    onStopPreview?.();
    const base = Math.round(phaseRef.current);
    snapPhase(base + delta, { keepStageFocus });
  };
  rotateByRef.current = rotateBy;

  const bringToFront = (clipId) => {
    if (n <= 1) return;
    const targetIndex = clips.findIndex((clip) => clip.id === clipId);
    if (targetIndex < 0) return;

    const base = Math.round(phaseRef.current);
    const current = mod(base, n);
    const half = Math.floor(n / 2);
    const delta = mod(targetIndex - current + half, n) - half;
    onStopPreview?.();
    if (delta === 0) return;
    snapPhase(base + delta);
  };

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;

    const handleWheel = (event) => {
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const shiftVertical = event.shiftKey && event.deltaY !== 0;
      if (!horizontal && !shiftVertical) return;

      event.preventDefault();
      if (nRef.current <= 1 || dragRef.current) return;

      const delta = horizontal ? event.deltaX : event.deltaY;
      if (Math.abs(delta) < 1) return;

      const now = performance.now();
      if (now < wheelLockRef.current) return;
      wheelLockRef.current = now + 280;
      rotateByRef.current?.(delta > 0 ? 1 : -1);
    };

    stage.addEventListener('wheel', handleWheel, { passive: false });
    return () => stage.removeEventListener('wheel', handleWheel);
  }, []);

  const handlePointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('button, a, input, textarea, select')) return;

    onStopPreview?.();
    setSnapping(false);
    window.clearTimeout(snapTimerRef.current);

    const sideCard = target?.closest('.clip-card--side');
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startPhase: phaseRef.current,
      sideId: sideCard?.getAttribute('data-clip-id') ?? null,
      moved: false,
    };

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is an enhancement; the drag still works without it.
    }
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(deltaX) > 4) drag.moved = true;
    if (!drag.moved) return;

    const next = drag.startPhase - deltaX / DRAG_PIXELS_PER_CARD;
    phaseRef.current = next;
    setPhase(next);
  };

  const finishPointer = (event, cancelled) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    dragRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore capture teardown errors.
    }

    if (drag.moved || cancelled) {
      snapPhase(Math.round(phaseRef.current));
    } else if (drag.sideId) {
      bringToFront(drag.sideId);
    }
  };

  const handleKeyDown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      rotateBy(-1, true);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      rotateBy(1, true);
    }
  };

  const ticks = Array.from({ length: 25 }, (_, index) => 60 + index * 45);

  return (
    <section className="helix-shell" aria-label="Spiral view">
      <header className="helix-topline">
        <div className="helix-heading-wrap">
          <p className="helix-kicker">View 02 / Full rotating helix</p>
          <h2 className="helix-heading">{activeClip ? activeClip.title : 'No plates'}</h2>
        </div>
        <div className="helix-counter" aria-hidden="true">
          <span className="red-notch" />
          <strong>{pad(activePosition)}</strong>
          <span className="counter-slash">/</span>
          <span>{pad(n)}</span>
        </div>
      </header>

      <div
        ref={stageRef}
        className="helix-viewport"
        tabIndex={0}
        role="group"
        aria-roledescription="carousel"
        aria-label="Spiral clip carousel. Use the left and right arrow keys to move between plates."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishPointer(event, false)}
        onPointerCancel={(event) => finishPointer(event, true)}
        onKeyDown={handleKeyDown}
        onDragStart={(event) => event.preventDefault()}
      >
        <div className="helix-figure-labels" aria-hidden="true">
          <span>Fig. 02 — Helix</span>
          <span>7-plate window / Δ 38° / no auto-rotation</span>
          <span className={snapping ? 'is-live' : ''}>{snapping ? 'Snap / 300 ms' : 'Hold / drag'}</span>
        </div>

        <svg
          className="helix-drawing"
          viewBox="0 0 1200 660"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <g fill="none" stroke="rgba(18,18,15,0.2)" strokeWidth="1" vectorEffect="non-scaling-stroke">
            <line x1="48" y1="330" x2="1152" y2="330" vectorEffect="non-scaling-stroke" />
            <line x1="600" y1="24" x2="600" y2="636" vectorEffect="non-scaling-stroke" />
            <ellipse cx="600" cy="330" rx="330" ry="108" vectorEffect="non-scaling-stroke" />
            <ellipse cx="600" cy="330" rx="225" ry="72" vectorEffect="non-scaling-stroke" />
            <line x1="380" y1="50" x2="820" y2="610" vectorEffect="non-scaling-stroke" opacity="0.45" />
            <line x1="820" y1="50" x2="380" y2="610" vectorEffect="non-scaling-stroke" opacity="0.45" />
          </g>
          <g stroke="rgba(18,18,15,0.42)" strokeWidth="1" vectorEffect="non-scaling-stroke">
            {ticks.map((x, index) => (
              <line
                key={x}
                x1={x}
                y1="328"
                x2={x}
                y2={index % 5 === 0 ? 344 : 336}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
          <g fill="none" stroke="#C92519" strokeWidth="2" vectorEffect="non-scaling-stroke">
            <circle cx="600" cy="330" r="4" fill="#C92519" />
            <line x1="600" y1="438" x2="600" y2="464" vectorEffect="non-scaling-stroke" />
            <line x1="592" y1="438" x2="608" y2="438" vectorEffect="non-scaling-stroke" />
          </g>
        </svg>

        <div className={`helix-cards${snapping ? ' is-snapping' : ''}`}>
          {items.map((item) => {
            const { clip, index, offset, isFront } = item;
            const active = isFront && activeId === clip.id;
            return (
              <div key={clip.id} className="helix-slot" style={slotGeometry(offset)}>
                <ClipCard
                  clip={clip}
                  index={indexLookup.get(clip.id) || index + 1}
                  active={active}
                  progress={active ? progress : 0}
                  error={errors[clip.id] || null}
                  variant={isFront ? 'helix-front' : 'helix-side'}
                  onVideoRef={onVideoRef}
                  onVideoError={onVideoError}
                  onHoverStart={onHoverStart}
                  onHoverEnd={onHoverEnd}
                  onToggle={onTogglePreview}
                  onTagClick={onTagClick}
                  onToggleFavorite={onToggleFavorite}
                  onRemove={onRemove}
                />
              </div>
            );
          })}
        </div>
      </div>

      <footer className="helix-controls">
        <div className="helix-nav" role="group" aria-label="Rotate spiral">
          <button
            type="button"
            className="helix-nav-button"
            onClick={() => rotateBy(-1)}
            disabled={n <= 1}
            aria-label="Previous plate"
          >
            <ArrowLeft size={15} weight="regular" aria-hidden="true" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            className="helix-nav-button"
            onClick={() => rotateBy(1)}
            disabled={n <= 1}
            aria-label="Next plate"
          >
            <span>Next</span>
            <ArrowRight size={15} weight="regular" aria-hidden="true" />
          </button>
        </div>

        <p className="helix-hint">
          Drag the stage · <kbd>←</kbd> <kbd>→</kbd> · horizontal or <kbd>Shift</kbd> + wheel
        </p>

        <button type="button" className="helix-exit" onClick={onExit}>
          <GridFour size={15} weight="regular" aria-hidden="true" />
          <span>Back to grid</span>
        </button>
      </footer>

      <p className="sr-only" role="status" aria-live="polite">
        {activeClip ? `${activeClip.title}. Plate ${activePosition} of ${n}.` : 'No plates.'}
      </p>
    </section>
  );
}
