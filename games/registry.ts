export type GameCategory = 'Runner' | 'Open World' | 'Party';

export interface GameDefinition {
  id: string;
  title: string;
  category: GameCategory;
  shortDesc: string;
  tagline: string;
  minPlayers: number;
  maxPlayers: number;
  avgDuration: string;
  controlsSummary: string;
  iconBg: string;
  accentHex: string;
  status: 'playable' | 'roadmap';
  rules: string[];
}

export const GAME_CATEGORIES: Array<'All' | GameCategory> = [
  'All',
  'Runner',
  'Open World',
  'Party',
];

export const GAME_REGISTRY: GameDefinition[] = [
  {
    id: 'subway-dash',
    title: 'Subway Dash 3D',
    category: 'Runner',
    shortDesc: '3-track 3D train runner for 1–10 players',
    tagline:
      'Sprint together across 3 railway tracks, dodge oncoming trains, surf train roofs via ramps, and collect coins with staggered anti-overlap spacing.',
    minPlayers: 1,
    maxPlayers: 10,
    avgDuration: '45s',
    controlsSummary: 'A/D or Swipe Switch Track · W/Up Jump · S/Down Roll · Space Boost',
    iconBg: 'from-amber-500 via-orange-500 to-rose-600',
    accentHex: '#F59E0B',
    status: 'playable',
    rules: [
      'All 1–10 players run together on the same 3 railway tracks and can see each other live in 3D.',
      'Staggered spawn & smart separation prevent player bodies from merging or clipping together.',
      'Climb boarding ramps to surf along train rooftops, jump low barriers, and roll under high gates.',
      'Collect gold coins to charge your Hoverboard boost and sprint to the 1,450m finish arch.',
    ],
  },
  {
    id: 'open-world',
    title: 'Metro Open World',
    category: 'Open World',
    shortDesc: 'Low-poly 3D city sandbox with drivable cars',
    tagline:
      'Explore a sunlit low-poly city with up to 10 friends on foot or behind the wheel of 8 parked sports cars, hit stunt ramps, and hunt city stars.',
    minPlayers: 1,
    maxPlayers: 10,
    avgDuration: 'Free Roam',
    controlsSummary: 'WASD Move/Drive · E/F Enter or Exit Car · Space Jump/Nitro',
    iconBg: 'from-sky-500 via-blue-600 to-indigo-700',
    accentHex: '#38BDF8',
    status: 'playable',
    rules: [
      'Walk or sprint through avenues, parks, and the central plaza with up to 10 players.',
      'Walk near any of the 8 parked low-poly cars and press E / Car to drive with friends.',
      'Launch off 4 avenue stunt ramps and collect glowing city stars across the map.',
      'Track friends and open cars live on the top-right city radar minimap.',
    ],
  },
  {
    id: 'bumper-ring',
    title: 'Bumper Ring 3D',
    category: 'Party',
    shortDesc: 'Shrinking 3D sky arena kart knockout',
    tagline:
      'Pilot low-poly bumper karts on a shrinking sky platform and fire Turbo Ram bursts to launch up to 9 rivals over the edge.',
    minPlayers: 1,
    maxPlayers: 10,
    avgDuration: '45s',
    controlsSummary: 'WASD / Arrows Steer · Space Turbo Ram',
    iconBg: 'from-emerald-500 via-teal-500 to-cyan-600',
    accentHex: '#10B981',
    status: 'playable',
    rules: [
      'Up to 10 bumper karts battle on an elevated ring that steadily shrinks over 45 seconds.',
      'Trigger Turbo Ram to slam into opponents with 1.85x knockback force.',
      'Last kart remaining on the ring wins the round.',
    ],
  },
];

export function getGameById(id: string): GameDefinition {
  return GAME_REGISTRY.find((g) => g.id === id) ?? GAME_REGISTRY[0];
}
