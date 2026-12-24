export type CurrencyCode = '$' | '€' | '£' | '¥' | '₹';

export interface EventDetails {
  name: string;
  budget: string;
  currency: CurrencyCode;
  exchangeDate: string; // YYYY-MM-DD
  organizerNote: string;
  pinProtect: boolean;
}

export interface Participant {
  id: string;
  name: string;
  wishlist: string;
  pin?: string; // 4-digit optional PIN when pinProtect is enabled
}

export interface ExclusionRule {
  fromId: string;
  toId: string;
}

export interface Assignment {
  giverId: string;
  receiverId: string;
  token?: string;
}

export interface DrawResult {
  drawnAt: string;
  assignments: Assignment[];
  seedTag: string;
}

export interface SecretSantaState {
  event: EventDetails;
  participants: Participant[];
  exclusions: ExclusionRule[];
  draw: DrawResult | null;
}

export interface SharePayloadPlain {
  v: 1;
  m: 'plain';
  g: string; // giver name
  r: string; // receiver name
  w: string; // receiver wishlist
  e: string; // event name
  b: string; // formatted budget (e.g. "$25")
  d: string; // exchange date YYYY-MM-DD
  n: string; // organizer note
  t: string; // draw tag
}

export interface SharePayloadLocked {
  v: 1;
  m: 'aes';
  g: string; // giver name (shown on sealed envelope before PIN entry)
  e: string; // event name
  d: string; // exchange date
  t: string; // draw tag
  s: string; // base64url salt
  iv: string; // base64url iv
  ct: string; // base64url ciphertext of JSON inner payload
}

export interface ShareInnerSecret {
  r: string;
  w: string;
  b: string;
  n: string;
}

export type ShareEnvelope = SharePayloadPlain | SharePayloadLocked;
