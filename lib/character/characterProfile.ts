export type HairStyleId = 'fade' | 'spiky' | 'cap' | 'helmet' | 'mohawk' | 'beanie';
export type CharacterOutfitStyle = 'street' | 'racer' | 'tactical' | 'hoodie' | 'suit' | 'neon';
export type CharacterAccessoryId = 'shades' | 'visor' | 'mask' | 'none';

export interface CharacterProfile {
  skinTone: string;
  hairStyle: HairStyleId;
  hairColor: string;
  outfitStyle: CharacterOutfitStyle;
  shirtColor: string;
  pantsColor: string;
  accentColor: string;
  accessory: CharacterAccessoryId;
}

export const SKIN_TONES = [
  { id: 'fair', label: 'Light', hex: '#F3C9A5' },
  { id: 'warm', label: 'Warm', hex: '#DCA57C' },
  { id: 'tan', label: 'Golden', hex: '#C68652' },
  { id: 'bronze', label: 'Bronze', hex: '#9E6137' },
  { id: 'deep', label: 'Deep', hex: '#6E3E22' },
];

export const HAIR_STYLES: { id: HairStyleId; label: string }[] = [
  { id: 'fade', label: 'Classic Fade' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'cap', label: 'Street Cap' },
  { id: 'helmet', label: 'Rider Helmet' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'mohawk', label: 'Mohawk' },
];

export const HAIR_COLORS = [
  '#18181B',
  '#451A03',
  '#92400E',
  '#EAB308',
  '#DC2626',
  '#2563EB',
  '#10B981',
  '#F8FAFC',
];

export const OUTFIT_STYLES: { id: CharacterOutfitStyle; label: string }[] = [
  { id: 'street', label: 'Street Jacket' },
  { id: 'racer', label: 'Pro Racer' },
  { id: 'hoodie', label: 'Urban Hoodie' },
  { id: 'tactical', label: 'Tactical' },
  { id: 'suit', label: 'VIP Suit' },
  { id: 'neon', label: 'Cyber Neon' },
];

export const SHIRT_COLORS = [
  '#F59E0B',
  '#10B981',
  '#38BDF8',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#0F172A',
  '#F8FAFC',
  '#16A34A',
  '#EA580C',
];

export const PANTS_COLORS = [
  '#1E293B',
  '#1E3A8A',
  '#18181B',
  '#3F6212',
  '#7C2D12',
  '#4C1D95',
  '#334155',
  '#CBD5E1',
];

export const ACCESSORY_OPTIONS: { id: CharacterAccessoryId; label: string }[] = [
  { id: 'shades', label: 'Shades' },
  { id: 'visor', label: 'Cyber Visor' },
  { id: 'mask', label: 'Biker Mask' },
  { id: 'none', label: 'None' },
];

export const DEFAULT_CHARACTER_PROFILE: CharacterProfile = {
  skinTone: '#DCA57C',
  hairStyle: 'fade',
  hairColor: '#18181B',
  outfitStyle: 'street',
  shirtColor: '#F59E0B',
  pantsColor: '#1E293B',
  accentColor: '#38BDF8',
  accessory: 'shades',
};

const STORAGE_KEY = 'lanplay_character_profile_v1';

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeCharacterProfile(raw: unknown, fallbackColor?: string): CharacterProfile {
  const base: CharacterProfile = {
    ...DEFAULT_CHARACTER_PROFILE,
    shirtColor: fallbackColor && HEX_RE.test(fallbackColor) ? fallbackColor : DEFAULT_CHARACTER_PROFILE.shirtColor,
  };
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<CharacterProfile>;

  const validHair = HAIR_STYLES.some((h) => h.id === obj.hairStyle)
    ? (obj.hairStyle as HairStyleId)
    : base.hairStyle;
  const validOutfit = OUTFIT_STYLES.some((o) => o.id === obj.outfitStyle)
    ? (obj.outfitStyle as CharacterOutfitStyle)
    : base.outfitStyle;
  const validAcc = ACCESSORY_OPTIONS.some((a) => a.id === obj.accessory)
    ? (obj.accessory as CharacterAccessoryId)
    : base.accessory;

  return {
    skinTone: typeof obj.skinTone === 'string' && HEX_RE.test(obj.skinTone) ? obj.skinTone : base.skinTone,
    hairStyle: validHair,
    hairColor: typeof obj.hairColor === 'string' && HEX_RE.test(obj.hairColor) ? obj.hairColor : base.hairColor,
    outfitStyle: validOutfit,
    shirtColor: typeof obj.shirtColor === 'string' && HEX_RE.test(obj.shirtColor) ? obj.shirtColor : base.shirtColor,
    pantsColor: typeof obj.pantsColor === 'string' && HEX_RE.test(obj.pantsColor) ? obj.pantsColor : base.pantsColor,
    accentColor: typeof obj.accentColor === 'string' && HEX_RE.test(obj.accentColor) ? obj.accentColor : base.accentColor,
    accessory: validAcc,
  };
}

export function loadCharacterProfile(): CharacterProfile {
  if (typeof window === 'undefined') return { ...DEFAULT_CHARACTER_PROFILE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CHARACTER_PROFILE };
    return sanitizeCharacterProfile(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CHARACTER_PROFILE };
  }
}

export function saveCharacterProfile(profile: CharacterProfile): CharacterProfile {
  const clean = sanitizeCharacterProfile(profile);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore storage quota errors
    }
  }
  return clean;
}

export function randomizeCharacterProfile(): CharacterProfile {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  return {
    skinTone: pick(SKIN_TONES).hex,
    hairStyle: pick(HAIR_STYLES).id,
    hairColor: pick(HAIR_COLORS),
    outfitStyle: pick(OUTFIT_STYLES).id,
    shirtColor: pick(SHIRT_COLORS),
    pantsColor: pick(PANTS_COLORS),
    accentColor: pick(SHIRT_COLORS),
    accessory: pick(ACCESSORY_OPTIONS).id,
  };
}

export function makeBotCharacterProfile(slot: number, accentHex: string): CharacterProfile {
  const idx = Math.max(0, slot - 1);
  return {
    skinTone: SKIN_TONES[idx % SKIN_TONES.length].hex,
    hairStyle: HAIR_STYLES[idx % HAIR_STYLES.length].id,
    hairColor: HAIR_COLORS[idx % HAIR_COLORS.length],
    outfitStyle: OUTFIT_STYLES[idx % OUTFIT_STYLES.length].id,
    shirtColor: HEX_RE.test(accentHex) ? accentHex : SHIRT_COLORS[idx % SHIRT_COLORS.length],
    pantsColor: PANTS_COLORS[idx % PANTS_COLORS.length],
    accentColor: SHIRT_COLORS[(idx + 3) % SHIRT_COLORS.length],
    accessory: ACCESSORY_OPTIONS[idx % ACCESSORY_OPTIONS.length].id,
  };
}
