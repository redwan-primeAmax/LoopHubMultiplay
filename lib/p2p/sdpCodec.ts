import { zlibSync, unzlibSync, strToU8, strFromU8 } from 'fflate';

export interface CompactSignalPayload {
  t: 'o' | 'a'; // offer | answer
  s: string; // SDP string
  r?: string; // roomCode
  h?: string; // hostName
  g?: string; // gameId
  p?: string; // playerName (for answer)
  i?: string; // inviteId
}

const TOKEN_PREFIX = 'LP1:';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) {
    base64 += '=';
  }
  if (typeof atob === 'function') {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

export function encodeSignalToken(payload: CompactSignalPayload): string {
  const json = JSON.stringify(payload);
  const compressed = zlibSync(strToU8(json), { level: 9 });
  return TOKEN_PREFIX + toBase64Url(compressed);
}

export function decodeSignalToken(rawInput: string): CompactSignalPayload {
  let cleaned = rawInput.trim();

  // Support full URL paste (e.g. https://.../?offer=LP1:...)
  if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) {
    try {
      const parsed = new URL(cleaned);
      const param = parsed.searchParams.get('offer') || parsed.searchParams.get('code');
      if (param) cleaned = param.trim();
    } catch {
      // Fall through to raw check
    }
  }

  if (!cleaned.startsWith(TOKEN_PREFIX)) {
    throw new Error('Invalid pairing code format. Expected LP1 token.');
  }

  const encoded = cleaned.slice(TOKEN_PREFIX.length);
  const bytes = fromBase64Url(encoded);
  const decompressed = strFromU8(unzlibSync(bytes));
  const parsed = JSON.parse(decompressed) as CompactSignalPayload;

  if (!parsed || (parsed.t !== 'o' && parsed.t !== 'a') || typeof parsed.s !== 'string') {
    throw new Error('Corrupted pairing payload.');
  }
  return parsed;
}

export interface IceCandidateSummary {
  hostCount: number;
  srflxCount: number;
  relayCount: number;
  localAddresses: string[];
}

export function inspectSdpCandidates(sdp: string): IceCandidateSummary {
  const lines = sdp.split(/\r?\n/);
  let hostCount = 0;
  let srflxCount = 0;
  let relayCount = 0;
  const localAddresses: string[] = [];

  for (const line of lines) {
    if (!line.startsWith('a=candidate:')) continue;
    const parts = line.split(' ');
    const ip = parts[4];
    const typeIdx = parts.indexOf('typ');
    const typ = typeIdx !== -1 ? parts[typeIdx + 1] : '';

    if (typ === 'host') {
      hostCount++;
      if (ip && !localAddresses.includes(ip)) {
        localAddresses.push(ip);
      }
    } else if (typ === 'srflx') {
      srflxCount++;
    } else if (typ === 'relay') {
      relayCount++;
    }
  }

  return { hostCount, srflxCount, relayCount, localAddresses };
}
