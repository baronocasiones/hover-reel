import ClipCard from './ClipCard.jsx';

export default function GridStage({
  clips,
  visibleIds,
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
}) {
  return (
    <div className="clip-grid">
      {clips.map((clip, index) => {
        const active = activeId === clip.id;
        return (
          <ClipCard
            key={clip.id}
            clip={clip}
            index={index + 1}
            hidden={!visibleIds.has(clip.id)}
            active={active}
            progress={active ? progress : 0}
            error={errors[clip.id] || null}
            variant="grid"
            onVideoRef={onVideoRef}
            onVideoError={onVideoError}
            onHoverStart={onHoverStart}
            onHoverEnd={onHoverEnd}
            onToggle={onTogglePreview}
            onTagClick={onTagClick}
            onToggleFavorite={onToggleFavorite}
            onRemove={onRemove}
          />
        );
      })}
    </div>
  );
}
