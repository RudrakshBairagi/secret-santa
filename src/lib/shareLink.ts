import type {
  ShareEnvelope,
  ShareInnerSecret,
  SharePayloadLocked,
  SharePayloadPlain,
} from '../types';

const OBFUSCATION_KEY = 'SANTA-ISSUE-25-CITYPOP-NOIR-TOKYO';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function xorKeystream(data: Uint8Array, salt: Uint8Array): Uint8Array {
  const keyBytes = new TextEncoder().encode(OBFUSCATION_KEY);
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const k = keyBytes[i % keyBytes.length] ^ salt[i % salt.length] ^ ((i * 31) & 0xff);
    out[i] = data[i] ^ k;
  }
  return out;
}

function simpleChecksum(bytes: Uint8Array): number {
  let sum = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    sum ^= bytes[i];
    sum = Math.imul(sum, 16777619) >>> 0;
  }
  return sum & 0xff;
}

export function encodePlainShareToken(payload: SharePayloadPlain): string {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  const salt = new Uint8Array(4);
  crypto.getRandomValues(salt);
  const xored = xorKeystream(jsonBytes, salt);
  const check = simpleChecksum(jsonBytes);
  const packed = new Uint8Array(1 + salt.length + xored.length + 1);
  packed[0] = 0x51; // magic byte: plain obfuscated envelope
  packed.set(salt, 1);
  packed.set(xored, 5);
  packed[packed.length - 1] = check;
  return bytesToBase64Url(packed);
}

async function deriveAesKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const raw = new TextEncoder().encode(`santa-pin:${pin.trim()}`);
  const baseKey = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 60_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encodeLockedShareToken(
  meta: { g: string; e: string; d: string; t: string },
  secret: ShareInnerSecret,
  pin: string
): Promise<string> {
  const salt = new Uint8Array(12);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);
  const key = await deriveAesKey(pin, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(secret));
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plaintext
  );
  const envelope: SharePayloadLocked = {
    v: 1,
    m: 'aes',
    g: meta.g,
    e: meta.e,
    d: meta.d,
    t: meta.t,
    s: bytesToBase64Url(salt),
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(new Uint8Array(cipherBuffer)),
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(envelope));
  const packed = new Uint8Array(1 + jsonBytes.length);
  packed[0] = 0x52; // magic byte: AES-GCM envelope
  packed.set(jsonBytes, 1);
  return bytesToBase64Url(packed);
}

export function decodeShareToken(token: string): ShareEnvelope | null {
  try {
    const packed = base64UrlToBytes(token.trim());
    if (packed.length < 7) return null;

    if (packed[0] === 0x51) {
      const salt = packed.slice(1, 5);
      const xored = packed.slice(5, packed.length - 1);
      const expectedCheck = packed[packed.length - 1];
      const jsonBytes = xorKeystream(xored, salt);
      if (simpleChecksum(jsonBytes) !== expectedCheck) return null;
      const parsed = JSON.parse(new TextDecoder().decode(jsonBytes));
      if (parsed && parsed.v === 1 && parsed.m === 'plain' && typeof parsed.r === 'string') {
        return parsed as SharePayloadPlain;
      }
      return null;
    }

    if (packed[0] === 0x52) {
      const jsonBytes = packed.slice(1);
      const parsed = JSON.parse(new TextDecoder().decode(jsonBytes));
      if (parsed && parsed.v === 1 && parsed.m === 'aes' && typeof parsed.ct === 'string') {
        return parsed as SharePayloadLocked;
      }
      return null;
    }

    return null;
  } catch {
    return null;
  }
}

export async function unlockLockedEnvelope(
  envelope: SharePayloadLocked,
  pin: string
): Promise<ShareInnerSecret | null> {
  try {
    const salt = base64UrlToBytes(envelope.s);
    const iv = base64UrlToBytes(envelope.iv);
    const ct = base64UrlToBytes(envelope.ct);
    const key = await deriveAesKey(pin, salt);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ct as BufferSource
    );
    const parsed = JSON.parse(new TextDecoder().decode(decrypted));
    if (parsed && typeof parsed.r === 'string') {
      return parsed as ShareInnerSecret;
    }
    return null;
  } catch {
    return null;
  }
}

export function buildRevealUrl(token: string): string {
  const url = new URL(window.location.href);
  url.hash = `r=${token}`;
  return url.toString();
}

export function readRevealTokenFromHash(): string | null {
  const hash = window.location.hash || '';
  const match = hash.match(/^#r=([A-Za-z0-9\-_]+)$/);
  return match ? match[1] : null;
}
