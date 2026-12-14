export type GameCategory = 'Runner' | 'Open World' | 'Driving' | 'Party';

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
  'Open World',
  'Driving',
  'Runner',
  'Party',
];

export const GAME_REGISTRY: GameDefinition[] = [
  {
    id: 'watch-car',
    title: 'Watch Car: Battle League',
    category: 'Driving',
    shortDesc: '3D Power Battle Watch Car arena with Bluewill, Blue Buster Railgun & Blue Dragon Rush',
    tagline:
      'Command Bluewill against Blood inside the Battle Stadium Arena! Switch seamlessly between Watch Command Mode and Direct Control Mode, unleash Blue Laser, Electric Pulse, Wind Booster, pop-out Blue Buster Railgun, and 100% Power Coin Blue Dragon Rush—optimized for zero-lag mobile play.',
    minPlayers: 1,
    maxPlayers: 2,
    avgDuration: '90s Battle',
    controlsSummary:
      'Watch Mode: Q/E Dodge · 1-5 Skills | Direct Mode: WASD/Joystick + 1/J Laser, 2/K Pulse, 3/L Boost, 4/U Railgun, 5/Space Dragon Rush · Tab Switch Mode',
    iconBg: 'from-sky-500 via-blue-600 to-cyan-400',
    accentHex: '#0EA5E9',
    status: 'playable',
    rules: [
      'Choose Watch Command Mode (auto-positioning + instant Watch-Dial skills) or Direct Control Mode (manual WASD / Mobile Joystick driving).',
      'Fire Blue Laser (1/J), Electric Pulse stun (2/K), Wind Booster dash (3/L), and pop-out Blue Buster Railgun (4/U).',
      'Charge Power Coin to 100% by landing hits and dodging to unleash Blue Dragon Rush (5/Space)!',
      'Includes Low / Balanced / High graphics presets with zero-GC object pools for smooth low-end mobile performance.',
    ],
  },
  {
    id: 'open-world',
    title: 'Bangladesh Bikes Driving 3D',
    category: 'Open World',
    shortDesc: 'Open-world Dhaka-inspired city with cheat phone, superbikes, SUVs, helicopter & jetpack',
    tagline:
      'Explore a rich 3D city featuring a White Safehouse Mansion & Pool, Vehicle Showroom, Hospital, Police Station, Construction Crane, International Airport, Mega Ramp Stunt Park, and live Express Train. Dial phone cheat codes for Ninja H2R, Bullet 350, Thar, Monster Trucks, Helicopter & Jetpack.',
    minPlayers: 1,
    maxPlayers: 10,
    avgDuration: 'Free Roam',
    controlsSummary:
      'Drive: Left/Right Steer + Gas/Brake Pedals · Heli: Climb/Descend · Jetpack: Thrust · P Phone · E Ride/Exit · Q Wheelie',
    iconBg: 'from-emerald-500 via-teal-600 to-cyan-700',
    accentHex: '#10B981',
    status: 'playable',
    rules: [
      'Open BD3D Phone (P) to dial classic codes: 3000 Ninja H2R, 9999 Bullet 350, 9191 Thar, 333 Scorpio, 09191 Monster Thar, 8000 Helicopter, 320 Jetpack, 9 Night Mode, 1215 Super Jump.',
      'Dedicated Android mobile controllers switch automatically for On-Foot, Cars/Bikes (Left/Right + Brake/Gas), Helicopter (Climb/Descend), and Jetpack (Thruster).',
      'Repaint your vehicle live in the Phone Garage or use RGS Tool to spawn Mega Ramps and fast-travel to the Airport, Showroom, or Stunt Park.',
      'Up to 10 friends on local WiFi/Hotspot share the same city, spawned vehicles, moving train, and Day/Night mode.',
    ],
  },
  {
    id: 'baper-rasta',
    title: 'Baper Rasta 3D',
    category: 'Driving',
    shortDesc: '6-zone Dhaka battery auto survival with full 3D Garage, dynamic street events & Dainik Janjot',
    tagline:
      'Drive through 6 Dhaka stands (Shahbagh, Gulistan, Mirpur 10, Uttara, Jatrabari, Mohammadpur) beneath the MRT-6 Metro viaduct! Pick up passengers with Bangla turn-by-turn nav to earn Pocket Cash, unlock 7 vehicles & custom boards/hood art/LEDs in the 3D Garage, survive Fota Jahangir & Oborodh, and compete over 1–10 player local LAN!',
    minPlayers: 1,
    maxPlayers: 10,
    avgDuration: '120s Chaos',
    controlsSummary:
      'Left/Right Steer · Gas/Brake · Space Nitro · C Hook Charge · H Horn · B Sound Bomb · E Switch Vehicle · V 6 Cameras',
    iconBg: 'from-lime-500 via-emerald-600 to-amber-500',
    accentHex: '#84CC16',
    status: 'playable',
    rules: [
      'Start from 6 Dhaka stands & tackle 3 offline/LAN Showcases (Don vs Mama, Future Park, Tesla vs Plane) plus Daily 3 Tasks.',
      'Earn Pocket Cash from haggling & delivering passengers (watch patience!) and spend it in the 3D Garage on 7 vehicles, custom rear boards, 5 hood arts, LEDs, stickers & battery kits.',
      'Dodge Jatrabari potholes/manholes, smash Oborodh blockades, outrun Fota Jahangir & the sandal-throwing mob, and pay escalating Cha-Pani bribes.',
      'Rack up 2× Wrong-Side National Loss across 1–10 LAN players until the Dainik Janjot newspaper prints your crash photo & "এই টাকায় হতো…" breakdown!',
    ],
  },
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
      'All 1–10 players run together on the same 3 railway tracks and see each other live in 3D.',
      'Climb boarding ramps to surf along train rooftops, jump low barriers, and roll under high gates.',
      'Collect gold coins to charge your Hoverboard boost and race to the 1,450m finish arch.',
    ],
  },
  {
    id: 'turbo-circuit',
    title: 'Turbo Circuit 3D',
    category: 'Driving',
    shortDesc: 'Custom 3D car racing with Pit Garage wings/kits/colors, running trails & auto-refill Nitro',
    tagline:
      'Build your custom race car in the live 3D Pit Garage—choose paint, trim, rear wings, widebody kits, rims, hood scoops, exhausts, livery & underglow—then hit the closed 3-lap Grand Prix circuit with running tire trails, Boost Pads, and self-recharging Nitro.',
    minPlayers: 1,
    maxPlayers: 10,
    avgDuration: '3 Laps',
    controlsSummary: 'Left/Right Steer · Gas & Brake Pedals · Space/Boost Nitro (Auto-Refills)',
    iconBg: 'from-rose-500 via-red-600 to-amber-500',
    accentHex: '#EF4444',
    status: 'playable',
    rules: [
      'Customize your Three.js car in the 3D Pit Garage before every race: body color, accent trim, rear wing, body kit, rims, hood scoop, exhausts, and underglow.',
      'Hold Nitro Boost for +40% speed bursts — Nitro automatically refills over time and surges +36% over glowing cyan Boost Pads.',
      'Every car leaves live running tire & nitro streaks across corners across a 3-lap Grand Prix with up to 10 P2P players or AI rivals.',
    ],
  },
  {
    id: 'bumper-ring',
    title: 'Bumper Ring 3D',
    category: 'Party',
    shortDesc: 'Shrinking 3D sky arena kart knockout',
    tagline:
      'Pilot smooth bumper karts on a shrinking sky platform and fire Turbo Ram bursts to launch up to 9 rivals over the edge.',
    minPlayers: 1,
    maxPlayers: 10,
    avgDuration: '45s',
    controlsSummary: 'Joystick or WASD / Arrows Steer · Space Turbo Ram',
    iconBg: 'from-sky-500 via-indigo-500 to-violet-600',
    accentHex: '#38BDF8',
    status: 'playable',
    rules: [
      'Up to 10 bumper karts battle on an elevated ring that steadily shrinks over 45 seconds.',
      'Trigger Turbo Ram to slam into opponents with 1.85× knockback force.',
      'Camera stays locked onto your kart right up to and beyond the arena edge. Last kart standing wins!',
    ],
  },
];

export function getGameById(id: string): GameDefinition {
  return GAME_REGISTRY.find((g) => g.id === id) ?? GAME_REGISTRY[0];
}
