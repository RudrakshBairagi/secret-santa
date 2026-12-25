import type { Participant, SecretSantaState } from '../types';

const STORAGE_KEY = 'secret-santa-desi-christmas-v2';

export function makeId(prefix = 'elf'): string {
  if (typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createSampleParticipants(): Participant[] {
  return [
    {
      id: 'elf-ananya',
      name: 'Ananya',
      wishlist: 'Assam masala chai tin, ceramic mug, cozy knit socks',
    },
    {
      id: 'elf-rohan',
      name: 'Rohan',
      wishlist: 'Filter coffee beans, fountain pen ink, dark jaggery chocolate',
    },
    {
      id: 'elf-meera',
      name: 'Meera',
      wishlist: 'Cardamom scented candle, block-print tote bag, polaroid film',
    },
    {
      id: 'elf-kabir',
      name: 'Kabir',
      wishlist: 'Plum cake box, warm wool muffler, indie vinyl record',
    },
  ];
}

export function createDemoCrewSix(): Participant[] {
  return [
    ...createSampleParticipants(),
    {
      id: makeId('elf'),
      name: 'Diya',
      wishlist: 'Brass fairy-light jar, herbal tea sampler, sketchbook',
    },
    {
      id: makeId('elf'),
      name: 'Dev',
      wishlist: 'Portable speaker, chilli garlic oil, cozy winter beanie',
    },
  ];
}

export function createDefaultState(): SecretSantaState {
  return {
    event: {
      name: 'Holiday Crew Secret Santa',
      budget: '500',
      currency: '₹',
      exchangeDate: '2026-12-25',
      organizerNote: 'Wrap it bright, keep it secret, and bring plum cake & cheer!',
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
