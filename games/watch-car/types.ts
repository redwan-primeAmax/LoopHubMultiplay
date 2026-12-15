export type WatchCarId = 'bluewill' | 'avan' | 'blood';
export type ElementType = 'electric' | 'fire' | 'kinetic' | 'wind';
export type WatchControlMode = 'watch' | 'direct';
export type QualityPreset = 'low' | 'balanced' | 'high';
export type SkillId = 'laser' | 'pulse' | 'booster' | 'shield' | 'railgun' | 'dragon';
export type EyeExpression = 'determined' | 'attack' | 'boost' | 'hit' | 'dragon';

export interface WatchCarInput {
  throttle: number; // -1..1
  steer: number; // -1..1
  dodgeDir: -1 | 0 | 1;
  triggerSkill: SkillId | null;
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
  powerCoin: number; // 0..100
  weaponHeat: number; // 0..100
  overheatedTimer: number;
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
  stunTimer: number;
  hitFlashTimer: number;
  cooldowns: Record<SkillId, number>;
}

export type ProjectileKind = 'laser' | 'pulse' | 'enemy_bolt' | 'enemy_plasma';

export interface ProjectileState {
  active: boolean;
  kind: ProjectileKind;
  element: ElementType;
  ownerId: string;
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

export interface WatchBattleSnapshot {
  phase: 'guide' | 'intro' | 'countdown' | 'fighting' | 'victory' | 'defeat';
  introTimer: number;
  countdown: number;
  timeRemaining: number;
  slowMoTimer: number;
  slowMoScale: number;
  playerCarId: WatchCarId;
  rivalCarId: WatchCarId;
  player: WatchCarState;
  rival: WatchCarState;
  projectiles: ProjectileState[];
  pendingEffects: VisualEffectEvent[];
  cameraShake: number;
  comboCount: number;
  lastSkillBanner: { label: string; color: string; timer: number } | null;
}
