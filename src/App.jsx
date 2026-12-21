import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, X } from '@phosphor-icons/react';

import { SEED_CLIPS } from './data/seedClips.js';
import { emptyMessage, filterClips, filterKey } from './lib/filters.js';
import { getBrowserStorage, loadClips, saveClips } from './lib/storage.js';
import AddDialog from './components/AddDialog.jsx';
import FilterBar from './components/FilterBar.jsx';
import GridStage from './components/GridStage.jsx';
import HelixStage from './components/HelixStage.jsx';

const QUERY_FINE_POINTER = '(hover: hover) and (pointer: fine)';
const QUERY_WIDE = '(min-width: 960px)';
const QUERY_REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function pad(value) {
  return String(value).padStart(2, '0');
}

function useMediaQuery(query) {
  const read = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false;

  const [matches, setMatches] = useState(read);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();

    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', update);
      return () => media.removeEventListener('change', update);
    }
    media.addListener?.(update);
    return () => media.removeListener?.(update);
  }, [query]);

  return matches;
}

function loadInitialClips() {
  return loadClips(getBrowserStorage(), SEED_CLIPS);
}

export default function App() {
  const [clips, setClips] = useState(loadInitialClips);
  const [filter, setFilter] = useState(null);
  const [openFacet, setOpenFacet] = useState(null);
  const [view, setView] = useState('grid');
  const [addOpen, setAddOpen] = useState(false);

  const [activeId, setActiveId] = useState(null);
  const [progress, setProgress] = useState(0);
  const [errors, setErrors] = useState({});

  const finePointer = useMediaQuery(QUERY_FINE_POINTER);
  const wideEnough = useMediaQuery(QUERY_WIDE);
  const reducedMotion = useMediaQuery(QUERY_REDUCED_MOTION);
  const spiralSupported = finePointer && wideEnough && !reducedMotion;

  const videoRefs = useRef(new Map());
  const activeRef = useRef({ id: null, video: null, raf: 0 });
  const probedRef = useRef(new Set());

  // Persist every field needed to restore the wall; filter and view stay session-only.
  useEffect(() => {
    saveClips(getBrowserStorage(), clips);
  }, [clips]);

  const visibleClips = useMemo(() => filterClips(clips, filter), [clips, filter]);
  const visibleIds = useMemo(() => new Set(visibleClips.map((clip) => clip.id)), [visibleClips]);
  const indexLookup = useMemo(
    () => new Map(clips.map((clip, index) => [clip.id, index + 1])),
    [clips],
  );

  const fKey = filterKey(filter);
  const listKey = visibleClips.map((clip) => clip.id).join('|');
  const showSpiral = view === 'spiral' && spiralSupported && visibleClips.length > 0;

  const favoriteCount = clips.filter((clip) => clip.favorite).length;
  const userCount = clips.filter((clip) => clip.origin === 'user').length;

  /* ------------------------------------------------------------------ *
   * Preview controller: exactly one video plays, muted at 2×, looping. *
   * ------------------------------------------------------------------ */

  const registerVideo = useCallback((clipId, element) => {
    if (element) videoRefs.current.set(clipId, element);
    else videoRefs.current.delete(clipId);
  }, []);

  const stopPreview = useCallback(() => {
    const current = activeRef.current;
    if (current.raf) cancelAnimationFrame(current.raf);

    if (current.video) {
      try {
        current.video.pause();
      } catch {
        // ignore teardown errors
      }
      try {
        current.video.currentTime = 0;
      } catch {
        // ignore seek errors on unloaded media
      }
      try {
        current.video.playbackRate = 2;
      } catch {
        // ignore
      }
    }

    // Defensive: nothing outside the active handle may keep playing.
    for (const video of videoRefs.current.values()) {
      if (video && !video.paused) {
        try {
          video.pause();
        } catch {
          // ignore
        }
      }
    }

    activeRef.current = { id: null, video: null, raf: 0 };
    setActiveId(null);
    setProgress(0);
  }, []);

  const setClipError = useCallback((clipId, label, message) => {
    setErrors((previous) => ({ ...previous, [clipId]: { label, message } }));
  }, []);

  const activatePreview = useCallback(
    (clipId) => {
      const video = videoRefs.current.get(clipId);
      if (!video) return false;

      if (activeRef.current.id === clipId && !video.paused) return true;

      stopPreview();

      for (const [id, other] of videoRefs.current) {
        if (id !== clipId && other && !other.paused) {
          try {
            other.pause();
          } catch {
            // ignore
          }
        }
      }

      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      video.playbackRate = 2;
      try {
        video.currentTime = 0;
      } catch {
        // ignore seek errors on unloaded media
      }

      const live = { id: clipId, video, raf: 0 };
      activeRef.current = live;
      setActiveId(clipId);
      setProgress(0);
      setErrors((previous) => {
        if (!previous[clipId]) return previous;
        const next = { ...previous };
        delete next[clipId];
        return next;
      });

      const beginProgress = () => {
        let lastUpdate = 0;
        const tick = (time) => {
          const current = activeRef.current;
          if (current.id !== clipId || current.video !== video) return;

          if (!video.paused && time - lastUpdate >= 55) {
            lastUpdate = time;
            const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
            const nextProgress = duration > 0 ? (video.currentTime % duration) / duration : 0;
            setProgress(Number.isFinite(nextProgress) ? nextProgress : 0);
          }
          current.raf = requestAnimationFrame(tick);
        };
        live.raf = requestAnimationFrame(tick);
      };

      const fail = (error) => {
        if (video.error) {
          let message = 'This direct link could not be loaded.';
          if (video.error.code === 2) message = 'The network request for this video failed.';
          else if (video.error.code === 3) message = 'The file could not be decoded.';
          else if (video.error.code === 4) message = 'The host refused this source or the format is unsupported.';
          setClipError(clipId, 'Source unavailable', message);
        } else if (error?.name === 'NotAllowedError') {
          setClipError(clipId, 'Preview needs a gesture', 'Use the Play button to start this preview.');
        } else if (error?.name === 'NotSupportedError') {
          setClipError(clipId, 'Preview unavailable', 'This file cannot be played in this browser.');
        } else {
          setClipError(clipId, 'Preview unavailable', 'Playback could not start for this file.');
        }
        stopPreview();
      };

      let playResult;
      try {
        playResult = video.play();
      } catch (error) {
        fail(error);
        return false;
      }

      if (playResult && typeof playResult.then === 'function') {
        playResult
          .then(() => {
            if (activeRef.current.id !== clipId) return;
            try {
              video.playbackRate = 2;
            } catch {
              // ignore
            }
            beginProgress();
          })
          .catch((error) => {
            if (error?.name === 'AbortError') return;
            if (activeRef.current.id !== clipId) return;
            fail(error);
          });
      } else {
        beginProgress();
      }

      return true;
    },
    [setClipError, stopPreview],
  );

  const togglePreview = useCallback(
    (clipId) => {
      if (activeRef.current.id === clipId) stopPreview();
      else activatePreview(clipId);
    },
    [activatePreview, stopPreview],
  );

  const handleHoverStart = useCallback(
    (clipId) => {
      if (reducedMotion) return;
      if (errors[clipId]) return;
      activatePreview(clipId);
    },
    [activatePreview, errors, reducedMotion],
  );

  const handleHoverEnd = useCallback(
    (clipId) => {
      if (activeRef.current.id === clipId) stopPreview();
    },
    [stopPreview],
  );

  const handleVideoError = useCallback(
    (clipId, mediaError) => {
      let message = 'This direct link could not be loaded.';
      if (mediaError?.code === 2) message = 'The network request for this video failed.';
      else if (mediaError?.code === 3) message = 'The file could not be decoded.';
      else if (mediaError?.code === 4) message = 'The host refused this source or the format is unsupported.';

      setClipError(clipId, 'Source unavailable', message);
      if (activeRef.current.id === clipId) stopPreview();
    },
    [setClipError, stopPreview],
  );

  /* --------------------------------------------------------- *
   * Stop triggers: visibility, blur, filter/view/list change. *
   * --------------------------------------------------------- */

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden || document.visibilityState === 'hidden') stopPreview();
    };
    const handleWindowBlur = () => stopPreview();

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [stopPreview]);

  useEffect(() => {
    stopPreview();
  }, [fKey, view, listKey, stopPreview]);

  useEffect(() => {
    if (view === 'spiral' && !spiralSupported) {
      stopPreview();
      setView('grid');
    }
  }, [view, spiralSupported, stopPreview]);

  useEffect(() => {
    if (filter?.facet === 'tag' && !clips.some((clip) => clip.tag === filter.value)) {
      setFilter(null);
    }
  }, [clips, filter]);

  /* --------------------------------------------------- *
   * Duration probe for user links, independent of view. *
   * --------------------------------------------------- */

  const pendingProbes = clips.filter(
    (clip) =>
      clip.origin === 'user' &&
      !(Number.isFinite(clip.duration) && clip.duration > 0) &&
      !probedRef.current.has(clip.id),
  );
  const pendingProbeKey = pendingProbes.map((clip) => `${clip.id}|${clip.url}`).join('|');

  useEffect(() => {
    if (!pendingProbes.length) return undefined;

    const cleanups = [];

    for (const clip of pendingProbes) {
      if (probedRef.current.has(clip.id)) continue;
      probedRef.current.add(clip.id);

      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      video.tabIndex = -1;
      video.setAttribute('aria-hidden', 'true');
      video.style.cssText =
        'position:fixed;width:1px;height:1px;left:0;top:0;opacity:0;pointer-events:none;';

      let finished = false;
      let timer = 0;

      const cleanup = () => {
        window.clearTimeout(timer);
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onError);
        try {
          video.pause();
        } catch {
          // ignore
        }
        video.removeAttribute('src');
        try {
          video.load();
        } catch {
          // ignore
        }
        video.remove();
      };

      const finish = (duration) => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        cleanup();

        if (Number.isFinite(duration) && duration > 0) {
          setClips((previous) =>
            previous.map((item) =>
              item.id === clip.id && !(Number.isFinite(item.duration) && item.duration > 0)
                ? { ...item, duration }
                : item,
            ),
          );
        }
        // On failure the duration stays unknown; a reload starts a fresh probe.
      };

      function onLoaded() {
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
        finish(duration);
      }

      function onError() {
        finish(null);
      }

      document.body.appendChild(video);
      video.addEventListener('loadedmetadata', onLoaded);
      video.addEventListener('error', onError);
      video.src = clip.url;
      try {
        video.load();
      } catch {
        finish(null);
      }
      timer = window.setTimeout(() => finish(null), 12000);

      cleanups.push(() => {
        if (!finished) {
          finished = true;
          cleanup();
          probedRef.current.delete(clip.id);
        }
      });
    }

    return () => {
      for (const cleanup of cleanups) cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingProbeKey]);

  /* --------------------- *
   * Collection & filters. *
   * --------------------- */

  const handleOpenAdd = useCallback(() => {
    stopPreview();
    setAddOpen(true);
  }, [stopPreview]);

  const handleCloseAdd = useCallback(() => setAddOpen(false), []);

  const handleAddClips = useCallback(
    (accepted) => {
      if (!accepted.length) return;
      stopPreview();
      setClips((previous) => [...previous, ...accepted]);
      setFilter(null);
      setOpenFacet(null);
    },
    [stopPreview],
  );

  const handleRemove = useCallback(
    (clipId) => {
      stopPreview();
      setClips((previous) =>
        previous.filter((clip) => clip.id !== clipId || clip.origin !== 'user'),
      );
      setErrors((previous) => {
        if (!previous[clipId]) return previous;
        const next = { ...previous };
        delete next[clipId];
        return next;
      });
      probedRef.current.delete(clipId);
    },
    [stopPreview],
  );

  const handleToggleFavorite = useCallback((clipId) => {
    setClips((previous) =>
      previous.map((clip) => (clip.id === clipId ? { ...clip, favorite: !clip.favorite } : clip)),
    );
  }, []);

  const handleOpenFacet = useCallback(
    (facet) => {
      stopPreview();
      setOpenFacet(facet);
      setFilter((previous) => (previous?.facet === facet ? previous : null));
    },
    [stopPreview],
  );

  const handleClearAll = useCallback(() => {
    stopPreview();
    setOpenFacet(null);
    setFilter(null);
  }, [stopPreview]);

  const handleSelectOption = useCallback(
    (facet, value) => {
      stopPreview();
      setOpenFacet(facet);
      setFilter((previous) =>
        previous?.facet === facet && previous.value === value ? null : { facet, value },
      );
    },
    [stopPreview],
  );

  const handleTextChange = useCallback(
    (value) => {
      stopPreview();
      setOpenFacet('text');
      setFilter(value.trim() ? { facet: 'text', value } : null);
    },
    [stopPreview],
  );

  const handleTagClick = useCallback(
    (tag) => {
      stopPreview();
      setOpenFacet('tag');
      setFilter({ facet: 'tag', value: tag });
    },
    [stopPreview],
  );

  const handleViewChange = useCallback(
    (nextView) => {
      if (nextView === 'spiral' && !spiralSupported) return;
      if (nextView === view) return;
      stopPreview();
      setView(nextView);
    },
    [spiralSupported, stopPreview, view],
  );

  const handleExitSpiral = useCallback(() => handleViewChange('grid'), [handleViewChange]);

  const year = new Date().getFullYear();
  const stageNote = showSpiral
    ? 'Drag, arrow keys or Shift-wheel · 7-plate window · front plate previews on hover'
    : reducedMotion
      ? 'Reduced motion is on · use Play to preview at 2×'
      : 'Hover to preview · 2× speed · muted · tap Play on touch';

  /* --------- *
   * Render.   *
   * --------- */

  return (
    <div className="app-shell">
      <a className="skip-link" href="#index">
        Skip to the clip index
      </a>

      <header className="masthead">
        <div className="mast-topline">
          <span>Hover Reel / Vol. 01</span>
          <span className="mast-topline-mid">An index of moving images</span>
          <span>Local index / {year}</span>
        </div>

        <div className="mast-grid">
          <div className="mast-title">
            <p className="kicker">Browser-local film index</p>
            <h1>Hover Reel</h1>
          </div>

          <div className="mast-aside">
            <p className="mast-intro">
              A wall for video links you want to keep. Paste direct files, narrow them with one facet at a time,
              and hover a plate to preview it silently at 2×. Nothing leaves this browser.
            </p>
            <div className="mast-actions">
              <button type="button" className="add-button" onClick={handleOpenAdd}>
                <Plus size={17} weight="bold" aria-hidden="true" />
                <span>Add links</span>
              </button>
              <dl className="mast-stats" aria-label="Index totals">
                <div>
                  <dt>Clips</dt>
                  <dd>{pad(clips.length)}</dd>
                </div>
                <div>
                  <dt>Favorited</dt>
                  <dd>{pad(favoriteCount)}</dd>
                </div>
                <div>
                  <dt>Your links</dt>
                  <dd>{pad(userCount)}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </header>

      <main>
        <FilterBar
          clips={clips}
          filter={filter}
          openFacet={openFacet}
          visibleCount={visibleClips.length}
          totalCount={clips.length}
          view={view}
          spiralSupported={spiralSupported}
          onOpenFacet={handleOpenFacet}
          onClearAll={handleClearAll}
          onSelectOption={handleSelectOption}
          onTextChange={handleTextChange}
          onViewChange={handleViewChange}
        />

        <section id="index" className="index-stage" aria-label="Clip index">
          <div className="stage-head">
            <h2 className="stage-title">{showSpiral ? 'The Spiral' : 'The Index'}</h2>
            <p className="stage-note">{stageNote}</p>
          </div>

          {showSpiral ? (
            <HelixStage
              clips={visibleClips}
              filterKey={fKey}
              indexLookup={indexLookup}
              activeId={activeId}
              progress={progress}
              errors={errors}
              onVideoRef={registerVideo}
              onVideoError={handleVideoError}
              onHoverStart={handleHoverStart}
              onHoverEnd={handleHoverEnd}
              onTogglePreview={togglePreview}
              onTagClick={handleTagClick}
              onToggleFavorite={handleToggleFavorite}
              onRemove={handleRemove}
              onStopPreview={stopPreview}
              onExit={handleExitSpiral}
            />
          ) : (
            <GridStage
              clips={clips}
              visibleIds={visibleIds}
              activeId={activeId}
              progress={progress}
              errors={errors}
              onVideoRef={registerVideo}
              onVideoError={handleVideoError}
              onHoverStart={handleHoverStart}
              onHoverEnd={handleHoverEnd}
              onTogglePreview={togglePreview}
              onTagClick={handleTagClick}
              onToggleFavorite={handleToggleFavorite}
              onRemove={handleRemove}
            />
          )}

          {visibleClips.length === 0 ? (
            <div className="empty-state" role="status">
              <p className="empty-kicker">End of index / 00 plates</p>
              <p className="empty-title">{emptyMessage(filter)}</p>
              <button
                type="button"
                className="empty-clear"
                onClick={filter || openFacet ? handleClearAll : handleOpenAdd}
              >
                {filter || openFacet ? (
                  <>
                    <X size={14} weight="bold" aria-hidden="true" />
                    <span>Clear filter</span>
                  </>
                ) : (
                  <>
                    <Plus size={14} weight="bold" aria-hidden="true" />
                    <span>Add links</span>
                  </>
                )}
              </button>
            </div>
          ) : null}
        </section>
      </main>

      <footer className="colophon">
        <div className="colophon-brand">
          <span className="colophon-mark">Hover Reel</span>
          <span>Vol. 01 / {year}</span>
        </div>
        <div className="colophon-col">
          <h2 className="colophon-title">Demo sources</h2>
          <p>
            “Sintel” and “Big Buck Bunny” © Blender Foundation, CC BY 3.0, via{' '}
            <a href="https://durian.blender.org/" target="_blank" rel="noreferrer">
              durian.blender.org
            </a>{' '}
            and{' '}
            <a href="https://peach.blender.org/" target="_blank" rel="noreferrer">
              peach.blender.org
            </a>
            . Jellyfish footage via{' '}
            <a href="https://test-videos.co.uk/jellyfish/mp4-h264" target="_blank" rel="noreferrer">
              test-videos.co.uk
            </a>
            . Clips were shortened, silenced, and re-encoded for this index.
          </p>
        </div>
        <div className="colophon-col">
          <h2 className="colophon-title">Colophon</h2>
          <p>
            Set in Archivo variable. Built with Vite and React; no backend, accounts, or routing. Clips, stars,
            and added links live in this browser’s localStorage.
          </p>
        </div>
      </footer>

      {addOpen ? (
        <AddDialog existingClips={clips} onAdd={handleAddClips} onClose={handleCloseAdd} />
      ) : null}
    </div>
  );
}
