export type WatchCarId = 'bluewill' | 'avan' | 'blood';
export type ElementType = 'electric' | 'fire' | 'kinetic' | 'wind';
export type WatchControlMode = 'watch' | 'direct';
export type QualityPreset = 'low' | 'balanced' | 'high';
export type SkillId = 'laser' | 'pulse' | 'booster' | 'shield' | 'railgun' | 'dragon';
export type SkillVariant = 'tap' | 'hold' | 'special';
export type EyeExpression = 'determined' | 'attack' | 'boost' | 'hit' | 'dragon';

export type AiState =
  | 'OPENING_LAUNCH'
  | 'CHASE_AND_ORBIT'
  | 'FEINT_AND_BAIT'
  | 'ALIGN_AND_STRIKE'
  | 'EVADE_AND_DEFEND'
  | 'PUNISH_WINDOW'
  | 'COOLING_DISENGAGE'
  | 'COIN_RUSH';

export type AudioEventKind =
  | 'laser'
  | 'pulse'
  | 'booster'
  | 'railgun_charge'
  | 'railgun_fire'
  | 'dragon'
  | 'hit'
  | 'shield'
  | 'clash'
  | 'overheat'
  | 'dodge'
  | 'coin_drop'
  | 'coin_grab';

export interface WatchCarInput {
  throttle: number; // -1..1
  steer: number; // -1..1
  dodgeDir: -1 | 0 | 1;
  triggerSkill: SkillId | null;
  skillVariant?: SkillVariant;
  driftHeld?: boolean;
  clashTap?: boolean;
  joyX?: number;
  joyY?: number;
  camFx?: number;
  camFz?: number;
}

export interface WatchCarState {
  id: string;
  carId: WatchCarId;
  name: string;
  isPlayer: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  speed: number;
  hp: number;
  maxHp: number;
  energy: number; // 0..100 (starts 15, earned via chase/drift/dodge)
  boostFuel: number; // 0..100 (starts 100)
  guardMeter: number; // 0..100
  powerCoin: number; // 0..100 (capped 75 R1)
  weaponHeat: number; // 0..100
  overheatedTimer: number;
  consecutiveShots: number;
  lastShotTimer: number;
  isDrifting: boolean;
  driftTime: number;
  driftDir: -1 | 0 | 1;
  slipstreamTimer: number;
  wallRideTimer: number;
  tiltAngle: number; // radians for 2-wheel tilt dodge
  wheelsIntact: number; // 4..2
  clutchUsed: boolean;
  expression: EyeExpression;
  expressionTimer: number;
  bayOpen: number;
  railgunCharge: number;
  railgunFireTimer: number;
  boostTimer: number;
  dragonTimer: number;
  dodgeTimer: number;
  invulnTimer: number;
  shieldTimer: number;
  guardBreakTimer: number;
  stunTimer: number;
  hitFlashTimer: number;
  aiState: AiState;
  aiStateTimer: number;
  aiReactionTimer: number;
  cooldowns: Record<SkillId, number>;
}

export type ProjectileKind = 'laser' | 'pulse' | 'enemy_bolt' | 'enemy_plasma' | 'mine';

export interface ProjectileState {
  active: boolean;
  kind: ProjectileKind;
  element: ElementType;
  ownerId: string;
  carId: WatchCarId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  ttl: number;
  damage: number;
  radius: number;
  power: number; // 1=light, 2=medium/stun, 3=heavy
}

export type EffectKind =
  | 'railgun_beam'
  | 'shockwave'
  | 'electric_ring'
  | 'wind_trail'
  | 'spark'
  | 'dragon_aura';

export interface VisualEffectEvent {
  kind: EffectKind;
  x: number;
  y: number;
  z: number;
  heading: number;
  color: number;
  scale: number;
}

export interface CoinDropState {
  active: boolean;
  x: number;
  z: number;
  ownerId: string; // 'player' | 'rival' | 'neutral'
  ttl: number;
}

export interface WatchBattleSnapshot {
  phase: 'guide' | 'intro' | 'countdown' | 'fighting' | 'round_end' | 'victory' | 'defeat';
  introTimer: number;
  countdown: number;
  round: 1 | 2 | 3;
  playerRounds: number;
  rivalRounds: number;
  intermissionTimer: number;
  roundElapsed: number;
  timeRemaining: number;
  slowMoTimer: number;
  slowMoScale: number;
  hitStopTimer: number;
  playerCarId: WatchCarId;
  rivalCarId: WatchCarId;
  player: WatchCarState;
  rival: WatchCarState;
  projectiles: ProjectileState[];
  pendingEffects: VisualEffectEvent[];
  pendingAudio: AudioEventKind[];
  coinDrop: CoinDropState;
  clashPrompt: { active: boolean; timer: number; progress: number };
  counterWindow: number;
  cameraShake: number;
  comboCount: number;
  lastSkillBanner: { label: string; color: string; timer: number } | null;
}
