export interface GameDefinition {
  id: string;
  title: string;
  tagline: string;
  minPlayers: number;
  maxPlayers: number;
  avgDuration: string;
  controlsSummary: string;
  status: 'playable' | 'roadmap';
  rules: string[];
}

export const GAME_REGISTRY: GameDefinition[] = [
  {
    id: 'turbo-dash',
    title: 'Turbo Dash',
    tagline: '10-lane hurdle sprint with mid-air jumps, low slides, and charged turbo bursts.',
    minPlayers: 1,
    maxPlayers: 10,
    avgDuration: '40s',
    controlsSummary: 'Jump (W / Up) · Slide (S / Down) · Dash (Space / Shift)',
    status: 'playable',
    rules: [
      'Up to 10 players race simultaneously across individual lanes to the 2,800m finish line.',
      'Jump over ground hurdles and slide underneath overhead laser beams to preserve top speed.',
      'Collect amber energy orbs and hit boost pads to charge your Dash burst.',
      'Activating Dash surges forward at 1.65x speed and smashes cleanly through hurdles.',
    ],
  },
  {
    id: 'bumper-ring',
    title: 'Bumper Ring',
    tagline: 'Shrinking rooftop knockout arena where players ram rivals off the edge.',
    minPlayers: 2,
    maxPlayers: 10,
    avgDuration: '60s',
    controlsSummary: 'Steer (WASD / Stick) · Charge Ram (Space)',
    status: 'roadmap',
    rules: [
      'All 10 players spawn inside a circular arena that shrinks every 10 seconds.',
      'Hold Charge to aim a directional ram and knock opponents out of bounds.',
      'Last racer standing wins the round.',
    ],
  },
  {
    id: 'pulse-reaction',
    title: 'Pulse Reaction',
    tagline: 'Split-second local reflexes showdown synced over direct peer-to-peer timestamps.',
    minPlayers: 1,
    maxPlayers: 10,
    avgDuration: '30s',
    controlsSummary: 'Tap / Spacebar on Signal',
    status: 'roadmap',
    rules: [
      'Wait for the amber signal flash; tapping early incurs a 400ms penalty.',
      'Fastest cumulative reaction time across 5 rounds takes the podium.',
    ],
  },
  {
    id: 'grid-capture',
    title: 'Grid Capture',
    tagline: 'Fast territorial turf sprint where trails claim tiles and cut rival paths.',
    minPlayers: 2,
    maxPlayers: 10,
    avgDuration: '75s',
    controlsSummary: 'Turn (Arrow Keys / Swipe)',
    status: 'roadmap',
    rules: [
      'Leave your colored zone and return safely to claim enclosed territory.',
      'Cross an opponent’s exposed trail to reset their streak.',
    ],
  },
];

export function getGameById(id: string): GameDefinition {
  return GAME_REGISTRY.find((g) => g.id === id) ?? GAME_REGISTRY[0];
}
