import { useEffect, useState } from 'react';
import { X, Ban, ShieldCheck } from 'lucide-react';
import type { ExclusionRule, Participant } from '../types';
import { attachDialogFallbacks, closeDialogSmoothly } from '../lib/copyUtils';

interface ExclusionsDialogProps {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  participants: Participant[];
  exclusions: ExclusionRule[];
  onChangeExclusions: (rules: ExclusionRule[]) => void;
}

export function ExclusionsDialog({
  dialogRef,
  participants,
  exclusions,
  onChangeExclusions,
}: ExclusionsDialogProps) {
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [mutual, setMutual] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    return attachDialogFallbacks(dialog);
  }, [dialogRef]);

  useEffect(() => {
    if (participants.length >= 2) {
      if (!participants.some((p) => p.id === fromId)) {
        setFromId(participants[0].id);
      }
      if (!participants.some((p) => p.id === toId) || toId === fromId) {
        const alt = participants.find((p) => p.id !== (fromId || participants[0].id));
        setToId(alt?.id ?? '');
      }
    }
  }, [participants, fromId, toId]);

  const nameOf = (id: string) => participants.find((p) => p.id === id)?.name ?? 'Unknown';

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fromId || !toId || fromId === toId) {
      setError('Pick two different people for a no-match rule.');
      return;
    }

    const next = [...exclusions];
    const pushUnique = (a: string, b: string) => {
      if (!next.some((r) => r.fromId === a && r.toId === b)) {
        next.push({ fromId: a, toId: b });
      }
    };
    pushUnique(fromId, toId);
    if (mutual) pushUnique(toId, fromId);
    onChangeExclusions(next);
  };

  const handleRemoveRule = (rule: ExclusionRule) => {
    onChangeExclusions(
      exclusions.filter((r) => !(r.fromId === rule.fromId && r.toId === rule.toId))
    );
  };

  return (
    <dialog
      ref={dialogRef}
      id="exclusions-dialog"
      className="pop-dialog"
      closedby="any"
      aria-labelledby="exclusions-title"
    >
      <div className="pop-dialog__header">
        <div>
          <span className="eyebrow-tag">PAIRING GUARD · 禁止ルール</span>
          <h2 id="exclusions-title" className="pop-dialog__title">
            No-Match Rules
          </h2>
        </div>
        <button
          type="button"
          className="icon-close-btn"
          aria-label="Close no-match rules dialog"
          onClick={() => {
            if (dialogRef.current) void closeDialogSmoothly(dialogRef.current);
          }}
        >
          <X size={20} strokeWidth={3} aria-hidden="true" />
        </button>
      </div>

      <p className="pop-dialog__lead">
        Stop partners, housemates, or last year&apos;s Secret Santas from drawing each other.
      </p>

      {participants.length < 3 ? (
        <div className="callout-strip">
          <Ban size={18} aria-hidden="true" />
          <span>Add at least 3 participants first to configure exclusion rules.</span>
        </div>
      ) : (
        <form onSubmit={handleAddRule} className="exclusion-form" aria-labelledby="exclusions-title">
          <div className="exclusion-row">
            <div className="field">
              <label htmlFor="excl-from">Participant</label>
              <select
                id="excl-from"
                name="fromId"
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                autoFocus
              >
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="excl-to">Cannot draw</label>
              <select
                id="excl-to"
                name="toId"
                value={toId}
                onChange={(e) => setToId(e.target.value)}
              >
                {participants
                  .filter((p) => p.id !== fromId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <label className="checkbox-row" htmlFor="excl-mutual">
            <input
              id="excl-mutual"
              type="checkbox"
              checked={mutual}
              onChange={(e) => setMutual(e.target.checked)}
            />
            <span>Make it mutual (neither can draw the other)</span>
          </label>

          {error ? (
            <p className="form-error-inline" role="alert">
              {error}
            </p>
          ) : null}

          <button type="submit" className="btn btn--marigold">
            <Ban size={16} strokeWidth={2.5} aria-hidden="true" />
            Add No-Match Rule
          </button>
        </form>
      )}

      <div className="exclusion-list-wrap">
        <h2 className="section-mini-title">Active Rules ({exclusions.length})</h2>
        {exclusions.length === 0 ? (
          <p className="muted-note">
            <ShieldCheck size={16} aria-hidden="true" /> Everyone can match with anyone (except
            themselves).
          </p>
        ) : (
          <ul className="exclusion-chips">
            {exclusions.map((rule) => (
              <li key={`${rule.fromId}->${rule.toId}`} className="exclusion-chip">
                <span>
                  <strong>{nameOf(rule.fromId)}</strong> ✕{' '}
                  <strong>{nameOf(rule.toId)}</strong>
                </span>
                <button
                  type="button"
                  className="chip-remove-btn"
                  aria-label={`Remove rule stopping ${nameOf(rule.fromId)} from drawing ${nameOf(rule.toId)}`}
                  onClick={() => handleRemoveRule(rule)}
                >
                  <X size={14} strokeWidth={3} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="pop-dialog__footer">
        <button
          type="button"
          className="btn btn--ink"
          onClick={() => {
            if (dialogRef.current) void closeDialogSmoothly(dialogRef.current);
          }}
        >
          Done
        </button>
      </div>
    </dialog>
  );
}
