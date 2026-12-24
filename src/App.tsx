import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Coins,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Lock,
  MessageSquareHeart,
  Pause,
  Play,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
  AlertTriangle,
} from 'lucide-react';
import heroSantaImg from './assets/hero-santa-echo.jpg';
import tokyoNightImg from './assets/tokyo-christmas-night.jpg';
import type {
  Assignment,
  CurrencyCode,
  ExclusionRule,
  Participant,
  SecretSantaState,
  ShareEnvelope,
} from './types';
import {
  generatePin,
  generateSeedTag,
  solveSecretSanta,
} from './lib/matcher';
import {
  buildRevealUrl,
  decodeShareToken,
  encodeLockedShareToken,
  encodePlainShareToken,
  readRevealTokenFromHash,
} from './lib/shareLink';
import {
  createDemoCrewSix,
  formatBudget,
  loadState,
  makeId,
  saveState,
} from './lib/storage';
import { getHolidayCountdown } from './lib/dateUtils';
import { attachDialogFallbacks, closeDialogSmoothly } from './lib/copyUtils';
import { SnowOverlay } from './components/SnowOverlay';
import { CopyButton } from './components/CopyButton';
import { ExclusionsDialog } from './components/ExclusionsDialog';
import { RevealStage } from './components/RevealStage';

const CURRENCIES: CurrencyCode[] = ['$', '€', '£', '¥', '₹'];

export default function App() {
  const [state, setState] = useState<SecretSantaState>(() => loadState());
  const [snowPaused, setSnowPaused] = useState(false);

  // Hash-based standalone reveal route (#r=...)
  const [hashToken, setHashToken] = useState<string | null>(() =>
    readRevealTokenFromHash()
  );

  // Add participant form state
  const [newName, setNewName] = useState('');
  const [newWishlist, setNewWishlist] = useState('');
  const [nameError, setNameError] = useState('');
  const newNameInputRef = useRef<HTMLInputElement | null>(null);

  // Draw feedback & status
  const [drawError, setDrawError] = useState('');
  const [drawNotice, setDrawNotice] = useState('');
  const [isShuffling, setIsShuffling] = useState(false);
  const [rosterDirtyAfterDraw, setRosterDirtyAfterDraw] = useState(false);
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});
  const [showPrintSlips, setShowPrintSlips] = useState(false);

  // Native dialogs
  const exclusionsDialogRef = useRef<HTMLDialogElement | null>(null);
  const revealDialogRef = useRef<HTMLDialogElement | null>(null);
  const redrawDialogRef = useRef<HTMLDialogElement | null>(null);
  const [activeReveal, setActiveReveal] = useState<{
    giverName: string;
    envelope: ShareEnvelope;
  } | null>(null);

  // Persist to localStorage
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Listen to hash changes so clicking a shared link opens Reveal Mode immediately
  useEffect(() => {
    const onHash = () => setHashToken(readRevealTokenFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Attach dialog fallbacks (light-dismiss + smooth exit)
  useEffect(() => {
    const cleanups: Array<() => void> = [];
    if (revealDialogRef.current) cleanups.push(attachDialogFallbacks(revealDialogRef.current));
    if (redrawDialogRef.current) cleanups.push(attachDialogFallbacks(redrawDialogRef.current));
    return () => cleanups.forEach((fn) => fn());
  }, []);

  const hashEnvelope = useMemo(() => {
    if (!hashToken) return null;
    return decodeShareToken(hashToken);
  }, [hashToken]);

  const countdown = useMemo(
    () => getHolidayCountdown(state.event.exchangeDate),
    [state.event.exchangeDate]
  );

  const formattedBudget = useMemo(
    () => formatBudget(state.event.currency, state.event.budget),
    [state.event.currency, state.event.budget]
  );

  const participantById = useMemo(
    () => new Map(state.participants.map((p) => [p.id, p])),
    [state.participants]
  );

  // Helper to build encrypted or plain tokens for every assignment
  const buildTokensForDraw = useCallback(
    async (
      assignments: Assignment[],
      participants: Participant[],
      event: SecretSantaState['event'],
      seedTag: string
    ): Promise<{ assignments: Assignment[]; participants: Participant[] }> => {
      const pMap = new Map(participants.map((p) => [p.id, p]));
      const nextParticipants = participants.map((p) => ({
        ...p,
        pin: event.pinProtect ? p.pin || generatePin() : p.pin,
      }));
      const nextPMap = new Map(nextParticipants.map((p) => [p.id, p]));
      const budgetStr = formatBudget(event.currency, event.budget);

      const tokenized = await Promise.all(
        assignments.map(async (pair) => {
          const giver = nextPMap.get(pair.giverId) ?? pMap.get(pair.giverId);
          const receiver = nextPMap.get(pair.receiverId) ?? pMap.get(pair.receiverId);
          if (!giver || !receiver) return pair;

          if (event.pinProtect) {
            const pin = giver.pin || generatePin();
            giver.pin = pin;
            const token = await encodeLockedShareToken(
              {
                g: giver.name,
                e: event.name.trim() || 'Secret Santa Exchange',
                d: event.exchangeDate,
                t: seedTag,
              },
              {
                r: receiver.name,
                w: receiver.wishlist,
                b: budgetStr,
                n: event.organizerNote,
              },
              pin
            );
            return { ...pair, token };
          }

          const token = encodePlainShareToken({
            v: 1,
            m: 'plain',
            g: giver.name,
            r: receiver.name,
            w: receiver.wishlist,
            e: event.name.trim() || 'Secret Santa Exchange',
            b: budgetStr,
            d: event.exchangeDate,
            n: event.organizerNote,
            t: seedTag,
          });
          return { ...pair, token };
        })
      );

      return { assignments: tokenized, participants: nextParticipants };
    },
    []
  );

  // Re-encode tokens when event details or PIN toggle changes after a draw exists
  const refreshTokensIfDrawn = useCallback(
    async (nextState: SecretSantaState) => {
      if (!nextState.draw) return nextState;
      const { assignments, participants } = await buildTokensForDraw(
        nextState.draw.assignments,
        nextState.participants,
        nextState.event,
        nextState.draw.seedTag
      );
      return {
        ...nextState,
        participants,
        draw: {
          ...nextState.draw,
          assignments,
        },
      };
    },
    [buildTokensForDraw]
  );

  const handleEventChange = <K extends keyof SecretSantaState['event']>(
    field: K,
    value: SecretSantaState['event'][K]
  ) => {
    setState((prev) => {
      const updated: SecretSantaState = {
        ...prev,
        event: { ...prev.event, [field]: value },
      };
      if (prev.draw) {
        void refreshTokensIfDrawn(updated).then((withTokens) => {
          setState(withTokens);
        });
      }
      return updated;
    });
  };

  const handleAddParticipant = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned) {
      setNameError('Enter a participant name before adding.');
      newNameInputRef.current?.focus();
      return;
    }
    const exists = state.participants.some(
      (p) => p.name.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (exists) {
      setNameError(`"${cleaned}" is already on the list. Add a last initial to tell them apart.`);
      newNameInputRef.current?.focus();
      return;
    }

    const newPerson: Participant = {
      id: makeId('elf'),
      name: cleaned,
      wishlist: newWishlist.trim(),
      pin: generatePin(),
    };

    setState((prev) => ({
      ...prev,
      participants: [...prev.participants, newPerson],
    }));
    if (state.draw) setRosterDirtyAfterDraw(true);
    setNewName('');
    setNewWishlist('');
    setNameError('');
    setDrawError('');
    newNameInputRef.current?.focus();
  };

  const handleRemoveParticipant = (id: string) => {
    setState((prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.id !== id),
      exclusions: prev.exclusions.filter((r) => r.fromId !== id && r.toId !== id),
    }));
    if (state.draw) setRosterDirtyAfterDraw(true);
    setDrawError('');
  };

  const handleUpdateWishlist = (id: string, wishlist: string) => {
    setState((prev) => {
      const updated: SecretSantaState = {
        ...prev,
        participants: prev.participants.map((p) =>
          p.id === id ? { ...p, wishlist } : p
        ),
      };
      if (prev.draw) {
        void refreshTokensIfDrawn(updated).then((withTokens) => {
          setState(withTokens);
        });
      }
      return updated;
    });
  };

  const handleChangeExclusions = (rules: ExclusionRule[]) => {
    setState((prev) => ({ ...prev, exclusions: rules }));
    if (state.draw) setRosterDirtyAfterDraw(true);
    setDrawError('');
  };

  const handleLoadDemoSix = () => {
    setState((prev) => ({
      ...prev,
      participants: createDemoCrewSix(),
      exclusions: [],
      draw: null,
    }));
    setRosterDirtyAfterDraw(false);
    setDrawError('');
    setDrawNotice('Loaded a 6-person festive demo crew. Ready to draw!');
  };

  const handleClearAll = () => {
    setState((prev) => ({
      ...prev,
      participants: [],
      exclusions: [],
      draw: null,
    }));
    setRosterDirtyAfterDraw(false);
    setDrawError('');
    setDrawNotice('Cleared the participant list.');
  };

  const runDraw = async () => {
    setDrawError('');
    setDrawNotice('');
    setIsShuffling(true);

    const outcome = solveSecretSanta(state.participants, state.exclusions);
    if (!outcome.ok) {
      setIsShuffling(false);
      setDrawError(outcome.reason);
      return;
    }

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced) {
      await new Promise((r) => window.setTimeout(r, 380));
    }

    const seedTag = generateSeedTag();
    const { assignments, participants } = await buildTokensForDraw(
      outcome.assignments,
      state.participants,
      state.event,
      seedTag
    );

    setState((prev) => ({
      ...prev,
      participants,
      draw: {
        drawnAt: new Date().toISOString(),
        assignments,
        seedTag,
      },
    }));
    setRosterDirtyAfterDraw(false);
    setIsShuffling(false);
    setRevealedPins({});
    setDrawNotice(
      `Assigned ${assignments.length} Secret Santas (${seedTag})! Every link is sealed and spoiler-free.`
    );

    // Smooth scroll to the sealed envelopes section
    requestAnimationFrame(() => {
      document.getElementById('sealed-envelopes')?.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'start',
      });
    });
  };

  const handleDrawButtonClick = () => {
    if (state.draw && !rosterDirtyAfterDraw) {
      redrawDialogRef.current?.showModal();
      return;
    }
    void runDraw();
  };

  const openInPersonReveal = (pair: Assignment) => {
    const giver = participantById.get(pair.giverId);
    const receiver = participantById.get(pair.receiverId);
    if (!giver || !receiver) return;

    // For pass-the-device mode, always show the sealed card directly without requiring PIN lookup
    const envelope: ShareEnvelope = {
      v: 1,
      m: 'plain',
      g: giver.name,
      r: receiver.name,
      w: receiver.wishlist,
      e: state.event.name.trim() || 'Secret Santa Exchange',
      b: formattedBudget,
      d: state.event.exchangeDate,
      n: state.event.organizerNote,
      t: state.draw?.seedTag ?? 'XMAS',
    };

    setActiveReveal({ giverName: giver.name, envelope });
    requestAnimationFrame(() => {
      revealDialogRef.current?.showModal();
    });
  };

  const buildInviteBlurb = (pair: Assignment): string => {
    const giver = participantById.get(pair.giverId);
    const url = pair.token ? buildRevealUrl(pair.token) : '';
    const pinLine =
      state.event.pinProtect && giver?.pin
        ? `\nSecret PIN: ${giver.pin}`
        : '';
    return `Ho ho ho ${giver?.name ?? 'friend'}! You're invited to ${state.event.name || 'Secret Santa'} (${countdown.formattedDate} · Budget ${formattedBudget}).\nUnwrap your secret match here (don't peek with anyone around!): ${url}${pinLine}`;
  };

  const handlePrintSlips = () => {
    setShowPrintSlips(true);
    requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 60);
    });
  };

  const exitHashReveal = () => {
    const url = new URL(window.location.href);
    url.hash = '';
    window.history.replaceState(null, '', url.toString());
    setHashToken(null);
  };

  // Dedicated full-bleed Pop-Noir Reveal View when opened via a shared #r=... link
  if (hashToken) {
    if (!hashEnvelope) {
      return (
        <div className="app-shell">
          <SnowOverlay paused={snowPaused} />
          <main className="noir-invalid-shell">
            <div className="noir-envelope-card">
              <span className="eyebrow-tag">LINK ERROR</span>
              <h1 className="noir-heading">Oops — Torn Envelope!</h1>
              <p className="noir-copy">
                This Secret Santa reveal link looks incomplete or corrupted. Ask your organizer to
                copy the full link again.
              </p>
              <button type="button" className="btn btn--marigold btn--lg" onClick={exitHashReveal}>
                Go to Exchange Desk
              </button>
            </div>
          </main>
        </div>
      );
    }

    return (
      <div className="app-shell app-shell--noir">
        <SnowOverlay paused={snowPaused} />
        <main>
          <RevealStage
            envelope={hashEnvelope}
            mode="page"
            onExit={exitHashReveal}
            exitLabel="Start Your Own Secret Santa"
          />
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <SnowOverlay paused={snowPaused} />

      <a href="#exchange-desk" className="skip-link visually-hidden">
        Skip to Secret Santa organizer desk
      </a>

      {/* Top Compact Masthead Nav */}
      <header className="site-header">
        <div className="site-header__inner">
          <a href="#top" className="brand-stamp" aria-label="Secret Santa Issue No. 25 Home">
            <span className="brand-stamp__star" aria-hidden="true">✦</span>
            <span className="brand-stamp__text">SECRET SANTA</span>
            <span className="brand-stamp__issue">NO.25</span>
          </a>

          <nav aria-label="Primary" className="site-nav">
            <a href="#exchange-desk">Draw Desk</a>
            <a href="#sealed-envelopes">Envelopes</a>
            <a href="#how-it-works">Guide</a>
          </nav>

          <button
            type="button"
            className="motion-toggle-btn"
            onClick={() => setSnowPaused((p) => !p)}
          >
            {snowPaused ? (
              <>
                <Play size={14} strokeWidth={2.5} aria-hidden="true" />
                <span>Play Snow</span>
              </>
            ) : (
              <>
                <Pause size={14} strokeWidth={2.5} aria-hidden="true" />
                <span>Pause Snow</span>
              </>
            )}
          </button>
        </div>
      </header>

      <main id="top">
        {/* ================= HERO POSTER (Ref 1 + Ref 2 Fusion) ================= */}
        <section className="hero-poster" aria-labelledby="hero-title">
          {/* Left Vertical Stacked Letter Column (Ref 1 motif) */}
          <div className="hero-poster__left-rail" aria-hidden="true">
            {'SANTA'.split('').map((ch, idx) => (
              <span key={idx} className="stacked-glyph">
                {ch}
              </span>
            ))}
          </div>

          {/* Center Paper Poster Stage */}
          <div className="hero-poster__stage">
            <div className="hero-poster__copy">
              <div className="hero-kicker-row">
                <span className="hero-badge-pill">
                  <Sparkles size={13} strokeWidth={2.5} aria-hidden="true" />
                  {countdown.label}
                </span>
                <span className="hero-jp-mini" lang="ja">メリークリスマス</span>
              </div>

              <h1 id="hero-title" className="magazine-title">
                <span className="magazine-title__top">SECRET</span>
                <span className="magazine-title__bottom">SANTA</span>
              </h1>

              <p className="hero-lyric-note">
                Draw fair holiday pairings right in your browser.
                Add wishlists, block partner matches, lock links with a PIN,
                and unwrap your giftee on a bold pop-noir reveal card.
                No sign-ups, no servers, zero spoilers.
              </p>

              <div className="hero-cta-row">
                <a href="#exchange-desk" className="btn btn--crimson btn--xl">
                  <Gift size={20} strokeWidth={2.5} aria-hidden="true" />
                  Start Gift Draw
                </a>
                <a href="#how-it-works" className="btn btn--paper btn--xl">
                  How It Works
                </a>
              </div>
            </div>

            <div className="hero-poster__art-wrap">
              <img
                src={heroSantaImg}
                alt="Retro 1980s Japanese city-pop manga illustration of a smiling Santa wearing a candy-cane striped sweater and holding a gold-ribbon Christmas gift, backed by bubblegum-pink and mint echo silhouettes"
                className="hero-poster__art"
              />
            </div>
          </div>

          {/* Right Signature Cobalt Blue Vertical Band (Ref 1 motif) */}
          <aside className="hero-poster__cobalt-band" aria-label="Holiday issue badge">
            <div className="cobalt-starburst" aria-hidden="true">
              <span className="cobalt-starburst__top">ISSUE</span>
              <span className="cobalt-starburst__num">25</span>
            </div>
            <p className="cobalt-vertical-meta" aria-hidden="true">
              HOLIDAY EXCHANGE · DEC 25 · 2026
            </p>
            <p className="cobalt-katakana" lang="ja" aria-hidden="true">
              シークレット
              <br />
              サンタ
            </p>
          </aside>
        </section>

        {/* Bold Marquee Divider Strip */}
        <div className="ticker-strip" aria-hidden="true">
          <div className="ticker-strip__track">
            <span>✦ MERRY CHRISTMAS</span>
            <span>✦ FAIR RANDOM SHUFFLE</span>
            <span>✦ NO-MATCH RULES</span>
            <span>✦ ENCRYPTED REVEAL LINKS</span>
            <span>✦ ZERO SERVERS</span>
            <span>✦ DEC 25 · 2026</span>
          </div>
        </div>

        {/* ================= EXCHANGE DESK (Organizer Studio) ================= */}
        <section id="exchange-desk" className="desk-section" aria-labelledby="desk-heading">
          <div className="section-header-row">
            <div>
              <span className="eyebrow-tag eyebrow-tag--cobalt">
                ORGANIZER DESK · 企画デスク
              </span>
              <h2 id="desk-heading" className="section-title">
                Build Your Holiday Draw
              </h2>
            </div>
            <div className="stat-chips" aria-label="Current draw summary">
              <span className="stat-chip">
                <Users size={15} strokeWidth={2.5} aria-hidden="true" />
                {state.participants.length} Elves
              </span>
              <span className="stat-chip stat-chip--pink">
                <Ban size={15} strokeWidth={2.5} aria-hidden="true" />
                {state.exclusions.length} Rules
              </span>
              <span className="stat-chip stat-chip--mint">
                <Coins size={15} strokeWidth={2.5} aria-hidden="true" />
                {formattedBudget}
              </span>
            </div>
          </div>

          <div className="desk-grid">
            {/* LEFT COLUMN: Event Details + Draw Trigger */}
            <div className="desk-col">
              <article className="poster-card">
                <header className="poster-card__head">
                  <span className="step-num">01</span>
                  <h3 className="poster-card__title">Exchange Details</h3>
                </header>

                <div className="field-stack">
                  <div className="field">
                    <label htmlFor="event-name">Party / Group Name</label>
                    <input
                      id="event-name"
                      name="eventName"
                      type="text"
                      maxLength={60}
                      placeholder="Tokyo Crew Holiday Swap"
                      value={state.event.name}
                      onChange={(e) => handleEventChange('name', e.target.value)}
                    />
                  </div>

                  <div className="field-pair">
                    <div className="field">
                      <label htmlFor="event-budget">Gift Budget</label>
                      <div className="budget-combo">
                        <select
                          aria-label="Currency symbol"
                          name="currency"
                          value={state.event.currency}
                          onChange={(e) =>
                            handleEventChange('currency', e.target.value as CurrencyCode)
                          }
                        >
                          {CURRENCIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <input
                          id="event-budget"
                          name="budget"
                          type="text"
                          inputMode="decimal"
                          maxLength={12}
                          placeholder="25"
                          value={state.event.budget}
                          onChange={(e) => handleEventChange('budget', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="field">
                      <label htmlFor="event-date">Swap Date</label>
                      <input
                        id="event-date"
                        name="exchangeDate"
                        type="date"
                        value={state.event.exchangeDate}
                        onChange={(e) => handleEventChange('exchangeDate', e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="event-note">
                      <MessageSquareHeart size={14} strokeWidth={2.5} aria-hidden="true" /> Host
                      Message (shown on every reveal card)
                    </label>
                    <textarea
                      id="event-note"
                      name="organizerNote"
                      rows={2}
                      maxLength={220}
                      placeholder="Wrap it bright, keep it secret, bring hot cocoa!"
                      value={state.event.organizerNote}
                      onChange={(e) => handleEventChange('organizerNote', e.target.value)}
                    />
                  </div>

                  <label className="pin-toggle-box" htmlFor="pin-protect-toggle">
                    <input
                      id="pin-protect-toggle"
                      type="checkbox"
                      checked={state.event.pinProtect}
                      onChange={(e) => handleEventChange('pinProtect', e.target.checked)}
                    />
                    <span>
                      <strong>
                        <Lock size={14} strokeWidth={2.5} aria-hidden="true" /> Lock shared links
                        with a 4-digit AES PIN
                      </strong>
                      <small>
                        Generates a private passcode per elf so links are cryptographically sealed.
                      </small>
                    </span>
                  </label>
                </div>
              </article>

              {/* Big Action Card */}
              <article className="poster-card poster-card--marigold">
                <header className="poster-card__head">
                  <span className="step-num step-num--crimson">03</span>
                  <h3 className="poster-card__title">Assign Secret Santas</h3>
                </header>

                <p className="action-card__desc">
                  Runs a cryptographically shuffled derangement right here in your browser.
                  Matches stay hidden on the board so even the organizer can play!
                </p>

                <div className="action-card__buttons">
                  <button
                    type="button"
                    className="btn btn--crimson btn--xl btn--full"
                    onClick={handleDrawButtonClick}
                    disabled={isShuffling}
                  >
                    <Shuffle size={20} strokeWidth={2.5} aria-hidden="true" />
                    {isShuffling
                      ? 'Shuffling Sleigh List…'
                      : state.draw && !rosterDirtyAfterDraw
                        ? 'Re-Draw Secret Santas'
                        : 'Assign Secret Santas!'}
                  </button>

                  <button
                    type="button"
                    className="btn btn--paper btn--full"
                    onClick={() => exclusionsDialogRef.current?.showModal()}
                  >
                    <Ban size={16} strokeWidth={2.5} aria-hidden="true" />
                    Manage No-Match Rules ({state.exclusions.length})
                  </button>
                </div>

                {drawError ? (
                  <div className="status-banner status-banner--error" role="alert">
                    <AlertTriangle size={18} strokeWidth={2.5} aria-hidden="true" />
                    <span>{drawError}</span>
                  </div>
                ) : null}

                {drawNotice ? (
                  <div className="status-banner status-banner--ok" role="status" aria-live="polite">
                    <ShieldCheck size={18} strokeWidth={2.5} aria-hidden="true" />
                    <span>{drawNotice}</span>
                  </div>
                ) : null}
              </article>
            </div>

            {/* RIGHT COLUMN: Elf Roster */}
            <div className="desk-col">
              <article className="poster-card poster-card--fill">
                <header className="poster-card__head poster-card__head--between">
                  <div className="head-inline">
                    <span className="step-num step-num--cobalt">02</span>
                    <h3 className="poster-card__title">Elf Roster</h3>
                  </div>
                  <div className="roster-tools">
                    <button
                      type="button"
                      className="btn btn--mini btn--paper"
                      onClick={handleLoadDemoSix}
                    >
                      Demo Crew (6)
                    </button>
                    <button
                      type="button"
                      className="btn btn--mini btn--ghost"
                      onClick={handleClearAll}
                      disabled={state.participants.length === 0}
                    >
                      Clear
                    </button>
                  </div>
                </header>

                {/* Add Participant Form */}
                <form
                  onSubmit={handleAddParticipant}
                  className="add-elf-form"
                  noValidate
                  aria-label="Add participant"
                >
                  <div className="field">
                    <label htmlFor="new-elf-name">
                      Name <span aria-hidden="true">*</span>
                    </label>
                    <span id="new-elf-name-hint" className="hint-text">
                      First name or nickname (unique per draw).
                    </span>
                    <input
                      ref={newNameInputRef}
                      id="new-elf-name"
                      name="participantName"
                      type="text"
                      maxLength={40}
                      required
                      placeholder="e.g. Sora"
                      value={newName}
                      onChange={(e) => {
                        setNewName(e.target.value);
                        if (nameError) setNameError('');
                      }}
                      aria-describedby="new-elf-name-hint"
                      aria-invalid={nameError ? 'true' : 'false'}
                      data-error="new-elf-name-error"
                    />
                    {nameError ? (
                      <div id="new-elf-name-error" className="error-msg" role="alert">
                        <span aria-hidden="true">✕</span> {nameError}
                      </div>
                    ) : null}
                  </div>

                  <div className="field">
                    <label htmlFor="new-elf-wishlist">Wishlist / Gift Hint (optional)</label>
                    <input
                      id="new-elf-wishlist"
                      name="wishlist"
                      type="text"
                      maxLength={140}
                      placeholder="Matcha, records, cozy scarf, surprises…"
                      value={newWishlist}
                      onChange={(e) => setNewWishlist(e.target.value)}
                    />
                  </div>

                  <button type="submit" className="btn btn--ink">
                    <Plus size={18} strokeWidth={3} aria-hidden="true" />
                    Add to Draw
                  </button>
                </form>

                {/* Participant List */}
                {state.participants.length === 0 ? (
                  <div className="empty-roster">
                    <UserPlus size={28} strokeWidth={2} aria-hidden="true" />
                    <p>No elves added yet! Add at least 3 friends or load the 6-person demo crew.</p>
                  </div>
                ) : (
                  <ul className="roster-list" aria-label="Participants list">
                    {state.participants.map((p, idx) => (
                      <li key={p.id} className="roster-row">
                        <span className="roster-index" aria-hidden="true">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="roster-row__body">
                          <div className="roster-row__name">{p.name}</div>
                          <label htmlFor={`wish-${p.id}`} className="visually-hidden">
                            Wishlist hint for {p.name}
                          </label>
                          <input
                            id={`wish-${p.id}`}
                            className="roster-wish-input"
                            type="text"
                            maxLength={140}
                            placeholder="Add gift hint or wishlist…"
                            value={p.wishlist}
                            onChange={(e) => handleUpdateWishlist(p.id, e.target.value)}
                          />
                        </div>
                        <button
                          type="button"
                          className="roster-delete-btn"
                          aria-label={`Remove ${p.name}`}
                          onClick={() => handleRemoveParticipant(p.id)}
                        >
                          <Trash2 size={16} strokeWidth={2.5} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            </div>
          </div>

          {/* ================= SEALED ENVELOPES (Spoiler-Free Results) ================= */}
          {state.draw ? (
            <section
              id="sealed-envelopes"
              className="envelopes-section"
              aria-labelledby="envelopes-heading"
            >
              <div className="envelopes-header">
                <div>
                  <span className="eyebrow-tag eyebrow-tag--crimson">
                    DRAW #{state.draw.seedTag} · 封印完了
                  </span>
                  <h3 id="envelopes-heading" className="section-title">
                    Sealed Secret Envelopes
                  </h3>
                  <p className="envelopes-sub">
                    Matches are hidden to prevent spoilers. Copy each person&apos;s private link,
                    or pass the device for an in-person pop-noir unwrap!
                  </p>
                </div>

                <div className="envelopes-actions">
                  <button
                    type="button"
                    className="btn btn--paper"
                    onClick={handlePrintSlips}
                  >
                    <Printer size={17} strokeWidth={2.5} aria-hidden="true" />
                    Print Gift Slips
                  </button>
                </div>
              </div>

              {rosterDirtyAfterDraw ? (
                <div className="status-banner status-banner--warn" role="alert">
                  <AlertTriangle size={18} strokeWidth={2.5} aria-hidden="true" />
                  <span>
                    You changed the participant list or no-match rules after drawing. Click{' '}
                    <strong>Assign Secret Santas!</strong> above to generate updated envelopes.
                  </span>
                </div>
              ) : null}

              <ul className="envelope-grid">
                {state.draw.assignments.map((pair, idx) => {
                  const giver = participantById.get(pair.giverId);
                  if (!giver) return null;
                  const shareUrl = pair.token ? buildRevealUrl(pair.token) : '';
                  const inviteMsg = buildInviteBlurb(pair);
                  const linkTargetId = `share-link-${pair.giverId}`;
                  const msgTargetId = `share-msg-${pair.giverId}`;
                  const pinShown = Boolean(revealedPins[pair.giverId]);

                  return (
                    <li key={pair.giverId} className="envelope-card">
                      {/* Echo accent ribbon */}
                      <div className="envelope-card__top">
                        <span className="envelope-num">
                          NO.{String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="envelope-seal-badge">
                          <Lock size={12} strokeWidth={2.8} aria-hidden="true" />
                          SEALED
                        </span>
                      </div>

                      <div className="envelope-card__name">{giver.name}</div>

                      {state.event.pinProtect && giver.pin ? (
                        <div className="envelope-pin-row">
                          <span className="envelope-pin-label">
                            <KeyRound size={13} strokeWidth={2.5} aria-hidden="true" /> PIN:
                          </span>
                          <code className="envelope-pin-code">
                            {pinShown ? giver.pin : '••••'}
                          </code>
                          <button
                            type="button"
                            className="pin-eye-btn"
                            aria-label={pinShown ? `Hide PIN for ${giver.name}` : `Show PIN for ${giver.name}`}
                            aria-pressed={pinShown}
                            onClick={() =>
                              setRevealedPins((prev) => ({
                                ...prev,
                                [pair.giverId]: !prev[pair.giverId],
                              }))
                            }
                          >
                            {pinShown ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                      ) : null}

                      {/* Copy data holders marked aria-hidden so screen readers don't announce raw URLs or PINs */}
                      <span
                        id={linkTargetId}
                        className="visually-hidden"
                        aria-hidden="true"
                        data-copy-value={shareUrl}
                      />
                      <span
                        id={msgTargetId}
                        className="visually-hidden"
                        aria-hidden="true"
                        data-copy-value={inviteMsg}
                      />

                      <div className="envelope-card__actions">
                        <button
                          type="button"
                          className="btn btn--crimson btn--full"
                          onClick={() => openInPersonReveal(pair)}
                        >
                          <Gift size={16} strokeWidth={2.5} aria-hidden="true" />
                          Reveal Here
                        </button>

                        <div className="envelope-copy-row">
                          <CopyButton
                            targetId={linkTargetId}
                            label="Copy Link"
                            ariaLabel={`Copy private reveal link for ${giver.name}`}
                            variant="cobalt"
                          />
                          <CopyButton
                            targetId={msgTargetId}
                            label="Invite"
                            ariaLabel={`Copy ready-to-send invite message for ${giver.name}`}
                            variant="paper"
                          />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </section>

        {/* ================= MIDNIGHT TOKYO CHRISTMAS BANNER (Ref 2 inspired) ================= */}
        <section className="tokyo-banner" aria-labelledby="tokyo-heading">
          <img
            src={tokyoNightImg}
            alt="Retro 1990s Japanese magazine illustration of a glowing Christmas tree in front of a Tokyo night skyline"
            className="tokyo-banner__img"
          />
          <div className="tokyo-banner__scrim" aria-hidden="true" />
          <div className="tokyo-banner__content">
            <span className="tokyo-badge">
              クリスマス特集 · {countdown.badge}
            </span>
            <h2 id="tokyo-heading" className="tokyo-title">
              HOLIDAY
              <br />
              NO. 25
            </h2>
            <p className="tokyo-copy">
              {countdown.formattedDate} · Budget {formattedBudget}.
              Wrap something thoughtful, keep your draw hush-hush,
              and make Christmas morning unforgettable.
            </p>
            <div className="tokyo-stickers" aria-hidden="true">
              <span className="sticker sticker--pink">100% PRIVATE</span>
              <span className="sticker sticker--gold">DEC 25</span>
              <span className="sticker sticker--mint">ZERO LOGIN</span>
            </div>
          </div>
        </section>

        {/* ================= HOW IT WORKS (3-Panel Comic Strip) ================= */}
        <section id="how-it-works" className="guide-section" aria-labelledby="guide-heading">
          <div className="section-header-row">
            <div>
              <span className="eyebrow-tag">QUICK GUIDE · 使い方</span>
              <h2 id="guide-heading" className="section-title">
                Three Steps to Swap
              </h2>
            </div>
          </div>

          <ol className="comic-grid">
            <li className="comic-panel comic-panel--mint">
              <span className="comic-num">01</span>
              <h3>Add Your Crew</h3>
              <p>
                Drop in at least 3 friends with optional gift hints. Add No-Match rules so couples
                or last year&apos;s pairs don&apos;t repeat.
              </p>
            </li>
            <li className="comic-panel comic-panel--pink">
              <span className="comic-num">02</span>
              <h3>Shuffle &amp; Seal</h3>
              <p>
                Our solver guarantees a fair derangement right on your device. Enable AES PIN lock
                for extra cryptographic privacy.
              </p>
            </li>
            <li className="comic-panel comic-panel--gold">
              <span className="comic-num">03</span>
              <h3>Share or Unwrap</h3>
              <p>
                Copy private reveal links into group chat, print fold-over party slips, or pass the
                phone for a pop-noir unwrap moment!
              </p>
            </li>
          </ol>
        </section>
      </main>

      {/* ================= PRINT-ONLY FOLDABLE GIFT SLIPS ================= */}
      {showPrintSlips && state.draw ? (
        <section className="print-slips-area" aria-label="Printable Secret Santa Gift Slips">
          <h2 className="print-heading">
            {state.event.name} · Cut &amp; Fold Secret Santa Slips ({countdown.formattedDate} · {formattedBudget})
          </h2>
          <div className="print-slips-grid">
            {state.draw.assignments.map((pair) => {
              const giver = participantById.get(pair.giverId);
              const receiver = participantById.get(pair.receiverId);
              if (!giver || !receiver) return null;
              return (
                <article key={pair.giverId} className="print-slip">
                  <div className="print-slip__front">
                    <span className="print-slip__tag">SECRET SANTA · NO.25</span>
                    <strong>FOR: {giver.name}</strong>
                    <small>Fold along the dashed line before handing out!</small>
                  </div>
                  <div className="print-slip__fold">✂ FOLD HERE / DO NOT PEEK ✂</div>
                  <div className="print-slip__inside">
                    <span>YOU ARE SECRET SANTA FOR:</span>
                    <strong>{receiver.name}</strong>
                    {receiver.wishlist ? <p>Hint: {receiver.wishlist}</p> : null}
                    <small>Budget: {formattedBudget}</small>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Footer Colophon */}
      <footer className="site-footer">
        <div className="site-footer__inner">
          <div>
            <p className="footer-brand">SECRET SANTA · シークレット・サンタ</p>
            <p className="footer-note">
              All participants and assignments stay 100% in your browser &amp; URL hash fragments.
              Zero accounts, zero trackers, merry Christmas!
            </p>
          </div>
          <div className="footer-stamp" aria-hidden="true">
            <span>🎄 DEC 25</span>
            <span>2026 EDITION</span>
          </div>
        </div>
      </footer>

      {/* ================= NATIVE <dialog> MODALS ================= */}
      <ExclusionsDialog
        dialogRef={exclusionsDialogRef}
        participants={state.participants}
        exclusions={state.exclusions}
        onChangeExclusions={handleChangeExclusions}
      />

      {/* In-Person Pop-Noir Reveal Dialog */}
      <dialog
        ref={revealDialogRef}
        id="reveal-dialog"
        className="noir-dialog"
        closedby="any"
        aria-label={
          activeReveal
            ? `${activeReveal.giverName}'s Secret Santa reveal`
            : 'Secret Santa reveal'
        }
        onClose={() => {
          setActiveReveal(null);
        }}
      >
        <button
          type="button"
          className="noir-dialog__close"
          aria-label="Close reveal card"
          onClick={() => {
            if (revealDialogRef.current) void closeDialogSmoothly(revealDialogRef.current);
          }}
        >
          <X size={20} strokeWidth={3} aria-hidden="true" />
        </button>
        {activeReveal ? (
          <RevealStage
            envelope={activeReveal.envelope}
            mode="dialog"
            exitLabel="Close & Return"
            onExit={() => {
              if (revealDialogRef.current) void closeDialogSmoothly(revealDialogRef.current);
            }}
          />
        ) : null}
      </dialog>

      {/* Confirm Re-Draw Dialog */}
      <dialog
        ref={redrawDialogRef}
        id="redraw-dialog"
        className="pop-dialog pop-dialog--sm"
        closedby="any"
        aria-labelledby="redraw-title"
      >
        <div className="pop-dialog__header">
          <div>
            <span className="eyebrow-tag eyebrow-tag--crimson">CONFIRM SHUFFLE</span>
            <h2 id="redraw-title" className="pop-dialog__title">
              Re-Draw Assignments?
            </h2>
          </div>
        </div>
        <p className="pop-dialog__lead">
          Shuffling again creates brand new Secret Santa pairs and invalidates any links you may
          have already copied.
        </p>
        <div className="redraw-actions">
          <button
            type="button"
            className="btn btn--paper"
            autoFocus
            onClick={() => {
              if (redrawDialogRef.current) void closeDialogSmoothly(redrawDialogRef.current);
            }}
          >
            <RotateCcw size={16} strokeWidth={2.5} aria-hidden="true" />
            Keep Current Draw
          </button>
          <button
            type="button"
            className="btn btn--crimson"
            onClick={() => {
              if (redrawDialogRef.current) void closeDialogSmoothly(redrawDialogRef.current);
              void runDraw();
            }}
          >
            <RefreshCw size={16} strokeWidth={2.5} aria-hidden="true" />
            Shuffle Fresh Pairs
          </button>
        </div>
      </dialog>
    </div>
  );
}
