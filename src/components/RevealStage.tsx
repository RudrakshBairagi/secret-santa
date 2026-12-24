import { useState } from 'react';
import {
  Gift,
  Lock,
  Sparkles,
  Calendar,
  Coins,
  MessageSquareHeart,
  ArrowLeft,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import popNoirImg from '../assets/pop-noir-reveal.jpg';
import type { ShareEnvelope } from '../types';
import { unlockLockedEnvelope } from '../lib/shareLink';
import { getHolidayCountdown } from '../lib/dateUtils';
import { ConfettiBurst } from './ConfettiBurst';

interface RevealStageProps {
  envelope: ShareEnvelope;
  mode: 'page' | 'dialog';
  onExit: () => void;
  exitLabel?: string;
}

interface UnwrappedData {
  receiver: string;
  wishlist: string;
  budget: string;
  note: string;
}

export function RevealStage({
  envelope,
  mode,
  onExit,
  exitLabel = 'Back to Exchange Desk',
}: RevealStageProps) {
  const [unwrapped, setUnwrapped] = useState<UnwrappedData | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [busy, setBusy] = useState(false);
  const [burstKey, setBurstKey] = useState(0);

  const countdown = getHolidayCountdown(envelope.d);

  const handleRevealPlain = () => {
    if (envelope.m !== 'plain') return;
    setUnwrapped({
      receiver: envelope.r,
      wishlist: envelope.w,
      budget: envelope.b,
      note: envelope.n,
    });
    setBurstKey((k) => k + 1);
  };

  const handleUnlockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envelope.m !== 'aes') return;
    const cleaned = pinInput.trim();
    if (!/^\d{4}$/.test(cleaned)) {
      setPinError('Enter the 4-digit Secret PIN your organizer sent you.');
      return;
    }
    setBusy(true);
    setPinError('');
    const result = await unlockLockedEnvelope(envelope, cleaned);
    setBusy(false);
    if (!result) {
      setPinError('That PIN did not unlock this envelope. Double-check the 4 digits and try again.');
      return;
    }
    setUnwrapped({
      receiver: result.r,
      wishlist: result.w,
      budget: result.b,
      note: result.n,
    });
    setBurstKey((k) => k + 1);
  };

  return (
    <section
      className={`noir-stage ${mode === 'dialog' ? 'noir-stage--dialog' : 'noir-stage--page'}`}
      aria-label="Secret Santa Reveal"
    >
      <ConfettiBurst triggerKey={burstKey} />

      <div className={`noir-stage__top-bar ${mode === 'dialog' ? 'noir-stage__top-bar--dialog' : ''}`}>
        <span className="noir-tag">
          SECRET MISSION · {envelope.t || 'ISSUE 25'}
        </span>
        <span className="noir-date-pill">{countdown.badge}</span>
      </div>

      <div className="noir-stage__grid">
        <div className="noir-stage__art-col">
          <img
            src={popNoirImg}
            alt="Retro pop-noir illustration of a smiling gift-giver holding a glossy crimson Christmas present inside a marigold trapezoid frame"
            className="noir-stage__art"
          />
        </div>

        <div className="noir-stage__card-col">
          {!unwrapped ? (
            <div className="noir-envelope-card">
              <p className="noir-kicker">
                <Sparkles size={15} strokeWidth={2.5} aria-hidden="true" />
                {envelope.e}
              </p>

              {mode === 'page' ? (
                <h1 className="noir-heading">
                  HEY, <span className="noir-heading__accent">{envelope.g.toUpperCase()}!</span>
                </h1>
              ) : (
                <h2 className="noir-heading">
                  HEY, <span className="noir-heading__accent">{envelope.g.toUpperCase()}!</span>
                </h2>
              )}

              <p className="noir-copy">
                {mode === 'dialog'
                  ? `Pass this screen to ${envelope.g} before unwrapping. Nobody else peek!`
                  : 'Your Secret Santa match is sealed inside this Christmas card. Make sure nobody is looking over your shoulder.'}
              </p>

              {envelope.m === 'aes' ? (
                <form onSubmit={handleUnlockPin} className="pin-unlock-form" noValidate>
                  <div className="field">
                    <label htmlFor="reveal-pin-input" className="noir-label">
                      <Lock size={14} strokeWidth={2.5} aria-hidden="true" /> 4-Digit Secret PIN
                    </label>
                    <span id="reveal-pin-hint" className="noir-hint">
                      Sent by your organizer alongside this link.
                    </span>
                    <input
                      id="reveal-pin-input"
                      name="pin"
                      type="text"
                      inputMode="numeric"
                      pattern="\d{4}"
                      maxLength={4}
                      autoComplete="one-time-code"
                      enterKeyHint="done"
                      placeholder="0000"
                      value={pinInput}
                      onChange={(e) => {
                        setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                        setPinError('');
                      }}
                      aria-describedby="reveal-pin-hint"
                      aria-invalid={pinError ? 'true' : 'false'}
                      className="pin-input"
                      autoFocus
                    />
                    {pinError ? (
                      <p className="noir-error" role="alert">
                        <AlertCircle size={15} aria-hidden="true" /> {pinError}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="submit"
                    className="btn btn--marigold btn--xl"
                    disabled={busy}
                  >
                    <Gift size={20} strokeWidth={2.5} aria-hidden="true" />
                    {busy ? 'Unlocking…' : 'Unlock & Unwrap Match'}
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  className="btn btn--marigold btn--xl"
                  onClick={handleRevealPlain}
                  autoFocus
                >
                  <Gift size={20} strokeWidth={2.5} aria-hidden="true" />
                  I&apos;m {envelope.g} — Unwrap My Match!
                </button>
              )}

              <button
                type="button"
                className="noir-exit-link"
                onClick={onExit}
              >
                <ArrowLeft size={16} strokeWidth={2.5} aria-hidden="true" />
                {exitLabel}
              </button>
            </div>
          ) : (
            <div className="noir-result-card" role="status" aria-live="polite">
              <div className="noir-result__badge">
                <Gift size={15} strokeWidth={2.5} aria-hidden="true" />
                {envelope.g}&apos;s SECRET MISSION
              </div>

              <p className="noir-result__label">You are Secret Santa for:</p>

              <div className="noir-result__name-box">
                <span className="noir-result__name">{unwrapped.receiver}</span>
              </div>

              <dl className="noir-ticket-details">
                <div className="noir-ticket-row">
                  <dt>
                    <Sparkles size={15} strokeWidth={2.5} aria-hidden="true" /> Wishlist / Hint
                  </dt>
                  <dd>
                    {unwrapped.wishlist.trim()
                      ? unwrapped.wishlist
                      : 'No hint listed — surprise them with something festive!'}
                  </dd>
                </div>

                <div className="noir-ticket-split">
                  <div>
                    <dt>
                      <Coins size={15} strokeWidth={2.5} aria-hidden="true" /> Budget
                    </dt>
                    <dd>{unwrapped.budget || 'No set limit'}</dd>
                  </div>
                  <div>
                    <dt>
                      <Calendar size={15} strokeWidth={2.5} aria-hidden="true" /> Swap Day
                    </dt>
                    <dd>{countdown.formattedDate}</dd>
                  </div>
                </div>

                {unwrapped.note.trim() ? (
                  <div className="noir-ticket-row">
                    <dt>
                      <MessageSquareHeart size={15} strokeWidth={2.5} aria-hidden="true" />{' '}
                      Host Note
                    </dt>
                    <dd>{unwrapped.note}</dd>
                  </div>
                ) : null}
              </dl>

              <p className="noir-result__whisper">
                Keep it hush-hush until December 25! Screenshot or jot down this name now.
              </p>

              <div className="noir-result__actions">
                <button
                  type="button"
                  className="btn btn--ink btn--lg"
                  onClick={() => {
                    setUnwrapped(null);
                    setPinInput('');
                    onExit();
                  }}
                >
                  <EyeOff size={17} strokeWidth={2.5} aria-hidden="true" />
                  {mode === 'dialog' ? 'Hide & Pass Device' : 'Create Your Own Draw'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
