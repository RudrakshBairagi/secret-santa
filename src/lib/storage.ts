import type { Participant, SecretSantaState } from '../types';

const STORAGE_KEY = 'secret-santa-issue-25-state-v1';

export function makeId(prefix = 'elf'): string {
  if (typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createSampleParticipants(): Participant[] {
  return [
    {
      id: 'elf-aoi',
      name: 'Aoi',
      wishlist: 'City-pop vinyl, matcha kit, or cozy wool socks',
    },
    {
      id: 'elf-kenji',
      name: 'Kenji',
      wishlist: 'Pour-over coffee beans, fountain pen ink, dark chocolate',
    },
    {
      id: 'elf-maya',
      name: 'Maya',
      wishlist: 'Film camera roll (35mm), strawberry jam, cute desk lamp',
    },
    {
      id: 'elf-taro',
      name: 'Taro',
      wishlist: 'Retro graphic tee, spice rub set, scented cedar candle',
    },
  ];
}

export function createDemoCrewSix(): Participant[] {
  return [
    ...createSampleParticipants(),
    {
      id: makeId('elf'),
      name: 'Hana',
      wishlist: 'Handmade mug, herbal tea sampler, sketchbook',
    },
    {
      id: makeId('elf'),
      name: 'Ren',
      wishlist: 'Bluetooth mini speaker, ramen chili crisp, knit beanie',
    },
  ];
}

export function createDefaultState(): SecretSantaState {
  return {
    event: {
      name: 'Tokyo Crew Holiday Swap',
      budget: '25',
      currency: '$',
      exchangeDate: '2026-12-25',
      organizerNote: 'Wrap it bright, keep it secret, and sign your card with a clue!',
      pinProtect: false,
    },
    participants: createSampleParticipants(),
    exclusions: [],
    draw: null,
  };
}

export function loadState(): SecretSantaState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<SecretSantaState>;
    if (!parsed || !parsed.event || !Array.isArray(parsed.participants)) {
      return createDefaultState();
    }
    return {
      event: {
        ...createDefaultState().event,
        ...parsed.event,
      },
      participants: parsed.participants,
      exclusions: Array.isArray(parsed.exclusions) ? parsed.exclusions : [],
      draw: parsed.draw ?? null,
    };
  } catch {
    return createDefaultState();
  }
}

export function saveState(state: SecretSantaState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function formatBudget(currency: string, budget: string): string {
  const trimmed = budget.trim();
  if (!trimmed) return 'No set limit';
  return `${currency}${trimmed}`;
}
