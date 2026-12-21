import { useEffect, useRef, useState } from 'react';
import { ArrowRight, X } from '@phosphor-icons/react';
import { processBatch } from '../lib/links.js';

function pad(value) {
  return String(value).padStart(2, '0');
}

const STATUS_LABELS = {
  accepted: 'Added',
  skipped: 'Skipped',
  rejected: 'Rejected',
};

export default function AddDialog({ existingClips, onAdd, onClose }) {
  const dialogRef = useRef(null);
  const textareaRef = useRef(null);
  const [text, setText] = useState('');
  const [tag, setTag] = useState('');
  const [outcomes, setOutcomes] = useState([]);
  const [summary, setSummary] = useState(null);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (dialog && !dialog.open) dialog.showModal();
    const focusTimer = window.setTimeout(() => textareaRef.current?.focus(), 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      if (dialog?.open) dialog.close();
    };
  }, []);

  const handleSubmit = (event) => {
    event.preventDefault();

    const result = processBatch(text, existingClips, tag);
    setOutcomes(result.outcomes);
    setText(result.remainingText);

    if (result.outcomes.length === 0) {
      setSummary(null);
      setFormError('Paste at least one direct .mp4 or .webm URL.');
      return;
    }

    setFormError('');
    setSummary(result.counts);
    if (result.accepted.length > 0) onAdd(result.accepted);
  };

  const hasRejected = outcomes.some((outcome) => outcome.status === 'rejected');

  return (
    <dialog
      ref={dialogRef}
      className="add-dialog"
      aria-labelledby="add-title"
      aria-describedby="add-desc"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="dialog-sheet">
        <header className="dialog-head">
          <div>
            <p className="dialog-kicker">New plates / direct files only</p>
            <h2 id="add-title" className="dialog-title">
              Add links
            </h2>
          </div>
          <button type="button" className="dialog-close" onClick={onClose} aria-label="Close add links dialog">
            <X size={20} weight="regular" aria-hidden="true" />
          </button>
        </header>

        <p id="add-desc" className="dialog-intro">
          Paste one or more URLs. Each must be <strong>https</strong> and point straight to an <strong>.mp4</strong> or{' '}
          <strong>.webm</strong> file. Query strings are allowed; web pages and extensionless links are rejected.
        </p>

        <form className="add-form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="batch-links" className="field-label">
              <span>Direct video URLs</span>
              <span className="field-note">One per line, or separated by spaces</span>
            </label>
            <textarea
              ref={textareaRef}
              id="batch-links"
              className="url-textarea"
              name="links"
              rows={5}
              spellCheck={false}
              autoComplete="off"
              placeholder={'https://example.com/clip-one.mp4\nhttps://cdn.example.org/scene.webm?token=abc'}
              value={text}
              onChange={(event) => setText(event.target.value)}
              aria-describedby="links-help"
            />
            <p id="links-help" className="field-help">
              Files load directly from their hosts. A link can still fail later if the host blocks playback.
            </p>
          </div>

          <div className="field field--tag">
            <label htmlFor="batch-tag" className="field-label">
              <span>Batch tag</span>
              <span className="field-note">Optional</span>
            </label>
            <input
              id="batch-tag"
              className="tag-input"
              name="tag"
              type="text"
              autoComplete="off"
              spellCheck={false}
              maxLength={48}
              placeholder="untagged"
              value={tag}
              onChange={(event) => setTag(event.target.value)}
              aria-describedby="tag-help"
            />
            <p id="tag-help" className="field-help">
              Applied to every accepted link in this batch. Lowercase and hyphenated automatically; blank becomes
              “untagged”.
            </p>
          </div>

          {formError ? (
            <p className="form-error" role="alert">
              {formError}
            </p>
          ) : null}

          <div className="form-actions">
            <p className="form-hint">
              Direct HTTPS only.
              <br />
              Duplicates are skipped.
            </p>
            <div className="submit-wrap">
              <span className="submit-caption" aria-hidden="true">
                Add to index
              </span>
              <button type="submit" className="submit-square" aria-label="Add links">
                <ArrowRight size={22} weight="regular" aria-hidden="true" />
              </button>
            </div>
          </div>
        </form>

        {summary ? (
          <section className="batch-results" aria-label="Add links results">
            <div className="summary-grid" role="status" aria-live="polite">
              <div className="summary-cell summary-cell--accepted">
                <strong>{pad(summary.accepted)}</strong>
                <span>Accepted</span>
              </div>
              <div className="summary-cell summary-cell--skipped">
                <strong>{pad(summary.skipped)}</strong>
                <span>Skipped</span>
              </div>
              <div className="summary-cell summary-cell--rejected">
                <strong>{pad(summary.rejected)}</strong>
                <span>Rejected</span>
              </div>
            </div>

            <ul className="result-list">
              {outcomes.map((outcome, index) => (
                <li key={`${outcome.token}-${index}`} className={`result-row is-${outcome.status}`}>
                  <span className="result-status">{STATUS_LABELS[outcome.status]}</span>
                  <span className="result-copy">
                    <span className="result-token">{outcome.token}</span>
                    <span className="result-reason">{outcome.reason}</span>
                  </span>
                </li>
              ))}
            </ul>

            {hasRejected ? (
              <p className="results-note">Rejected lines stay in the field above so you can edit and resubmit them.</p>
            ) : null}
          </section>
        ) : null}
      </div>
    </dialog>
  );
}
