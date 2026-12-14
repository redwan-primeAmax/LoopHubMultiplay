export type WatchControlMode = 'watch' | 'direct';
export type QualityPreset = 'low' | 'balanced' | 'high';
export type SkillId = 'laser' | 'pulse' | 'booster' | 'railgun' | 'dragon' | 'shield';
export type EyeExpression = 'determined' | 'attack' | 'boost' | 'hit' | 'dragon';

export interface WatchCarInput {
  throttle: number; // -1..1
  steer: number; // -1..1
  dodgeDir: -1 | 0 | 1;
  triggerSkill: SkillId | null;
  joyX?: number; // 360° mobile stick X (-1..1)
  joyY?: number; // 360° mobile stick Y (-1..1)
  camFx?: number; // Camera XZ forward X
  camFz?: number; // Camera XZ forward Z
}

export interface WatchCarState {
  id: string;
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
  expression: EyeExpression;
  expressionTimer: number;
  bayOpen: number; // 0..1 pop-out weapon bay extension
  railgunCharge: number; // 0..1 charge-up glow before firing
  railgunFireTimer: number; // >0 while beam is active
  boostTimer: number; // >0 during Wind Booster
  dragonTimer: number; // >0 during Power Coin Blue Dragon Rush
  dodgeTimer: number; // >0 during quick side dodge
  invulnTimer: number; // >0 i-frames during dodge
  shieldTimer: number; // >0 active energy shield dome
  stunTimer: number; // >0 when hit by Electric Pulse
  hitFlashTimer: number; // >0 brief flash on taking damage
  cooldowns: Record<SkillId, number>;
}

export type ProjectileKind = 'laser' | 'pulse' | 'enemy_bolt' | 'enemy_plasma';

export interface ProjectileState {
  active: boolean;
  kind: ProjectileKind;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  ttl: number;
  damage: number;
  radius: number;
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
  phase: 'guide' | 'countdown' | 'fighting' | 'victory' | 'defeat';
  countdown: number;
  timeRemaining: number;
  slowMoTimer: number;
  slowMoScale: number;
  player: WatchCarState;
  rival: WatchCarState;
  projectiles: ProjectileState[];
  pendingEffects: VisualEffectEvent[];
  cameraShake: number;
  comboCount: number;
  lastSkillBanner: { label: string; color: string; timer: number } | null;
}
