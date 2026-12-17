'use client';

import { pack, unpack } from 'msgpackr';

export function packNetPacket<T>(payload: T): Uint8Array {
  return pack(payload);
}

export function unpackNetPacket<T>(raw: Uint8Array | ArrayBuffer | string): T | null {
  try {
    if (typeof raw === 'string') {
      return JSON.parse(raw) as T;
    }
    const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    return unpack(bytes) as T;
  } catch {
    return null;
  }
}
