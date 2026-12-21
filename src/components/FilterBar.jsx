import { useEffect, useRef } from 'react';
import { GridFour, MagnifyingGlass, Spiral, X } from '@phosphor-icons/react';
import {
  FACETS,
  FACET_LABELS,
  describeFilter,
  facetOptions,
} from '../lib/filters.js';

function pad(value) {
  return String(value).padStart(2, '0');
}

export default function FilterBar({
  clips,
  filter,
  openFacet,
  visibleCount,
  totalCount,
  view,
  spiralSupported,
  onOpenFacet,
  onClearAll,
  onSelectOption,
  onTextChange,
  onViewChange,
}) {
  const textInputRef = useRef(null);

  useEffect(() => {
    if (openFacet === 'text') textInputRef.current?.focus();
  }, [openFacet]);

  const allActive = !filter;
  const description = describeFilter(filter);
  const options = openFacet && openFacet !== 'text' ? facetOptions(clips, openFacet) : [];
  const textValue = filter?.facet === 'text' ? filter.value : '';

  return (
    <section className="index-controls" aria-label="Filter and view controls">
      <div className="controls-top">
        <div className="facet-tabs" role="group" aria-label="Filter facets">
          <button
            type="button"
            className={`facet-tab facet-tab--all${allActive ? ' is-current' : ''}`}
            onClick={onClearAll}
            aria-pressed={allActive}
          >
            All
          </button>
          {FACETS.map((facet) => {
            const isOpen = openFacet === facet.id;
            const isApplied = filter?.facet === facet.id;
            return (
              <button
                key={facet.id}
                type="button"
                className={`facet-tab${isOpen ? ' is-open' : ''}${isApplied ? ' is-applied' : ''}`}
                onClick={() => onOpenFacet(facet.id)}
                aria-expanded={isOpen}
                aria-controls={isOpen ? 'filter-panel' : undefined}
              >
                {facet.label}
              </button>
            );
          })}
        </div>

        {spiralSupported ? (
          <div className="view-switch" role="group" aria-label="View">
            <button
              type="button"
              className={`view-button${view === 'grid' ? ' is-current' : ''}`}
              onClick={() => onViewChange('grid')}
              aria-pressed={view === 'grid'}
            >
              <GridFour size={15} weight="regular" aria-hidden="true" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              className={`view-button${view === 'spiral' ? ' is-current' : ''}`}
              onClick={() => onViewChange('spiral')}
              aria-pressed={view === 'spiral'}
            >
              <Spiral size={15} weight="regular" aria-hidden="true" />
              <span>Spiral</span>
            </button>
          </div>
        ) : null}
      </div>

      {openFacet ? (
        <div className="filter-panel" id="filter-panel" role="region" aria-label={`${FACET_LABELS[openFacet]} filter`}>
          <span className="panel-label" aria-hidden="true">
            {FACET_LABELS[openFacet]}
            <span className="panel-slash">/</span>
          </span>

          {openFacet === 'text' ? (
            <div className="text-filter">
              <MagnifyingGlass size={17} weight="regular" aria-hidden="true" />
              <input
                ref={textInputRef}
                id="text-filter-input"
                className="text-input"
                type="text"
                inputMode="search"
                autoComplete="off"
                spellCheck={false}
                placeholder="Title or tag"
                aria-label="Search titles and tags"
                value={textValue}
                onChange={(event) => onTextChange(event.target.value)}
              />
              <span className="text-help">Case and accents ignored</span>
            </div>
          ) : options.length > 0 ? (
            <div className="option-row">
              {options.map((option) => {
                const isSelected = filter?.facet === openFacet && filter.value === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    className={`facet-option${isSelected ? ' is-selected' : ''}`}
                    onClick={() => onSelectOption(openFacet, option.value)}
                    aria-pressed={isSelected}
                  >
                    <span className="option-label">{option.label}</span>
                    <span className="option-count" aria-label={`${option.count} clips`}>
                      {pad(option.count)}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="option-empty">No options yet.</p>
          )}
        </div>
      ) : null}

      <div className="filter-status">
        <p className="result-count" role="status" aria-live="polite">
          <strong>{pad(visibleCount)}</strong>
          <span className="result-slash">/</span>
          <span>{pad(totalCount)}</span>
          <span className="result-label">plates shown</span>
        </p>

        {description ? (
          <div className="filter-current">
            <span className="filter-current-text">Filter / {description.full}</span>
            <button type="button" className="clear-filter" onClick={onClearAll}>
              <X size={12} weight="bold" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        ) : (
          <p className="filter-caption">
            {openFacet ? 'Choose one option, or clear the panel with All.' : 'Hover a plate to preview. Tap Play on touch.'}
          </p>
        )}

        <p className="filter-rule">One facet at a time</p>
      </div>
    </section>
  );
}
