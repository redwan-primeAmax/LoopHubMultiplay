export type PowerCardKind = 'smuggler' | 'police' | 'raid' | 'bribe';
export type ResourceCardKind = 'gold' | 'cash' | 'diamond';

export interface BluffCard {
  id: string;
  group: 'power' | 'resource';
  kind: PowerCardKind | ResourceCardKind;
  label: string;
  value: number; // Resource points: 10, 20, 30; Power cards: 0
  subtitle: string;
}

export type VaultPhase =
  | 'CLAIM_TURN'
  | 'RAID_WINDOW'
  | 'RESOLUTION'
  | 'GAME_OVER';

export interface ActiveClaim {
  playerId: string;
  playerName: string;
  actualCard: BluffCard;
  claimedKind: ResourceCardKind;
  claimedValue: number;
  powerUsed: PowerCardKind | null;
  isBluff: boolean;
  windowRemaining: number; // seconds (starts at 6.0)
  passedPlayerIds: string[];
  raiderId: string | null;
  raiderName: string | null;
  raiderPower: PowerCardKind | null;
}

export interface VaultPlayerState {
  id: string;
  slot: number;
  name: string;
  color: string;
  isBot: boolean;
  score: number;
  hand: BluffCard[];
  successfulBluffs: number;
  caughtRaids: number;
  shielded: boolean;
}

export interface VaultActionLog {
  id: number;
  text: string;
  tone: 'neutral' | 'success' | 'danger' | 'amber';
}

export interface VaultWorldSnapshot {
  round: number; // 1..10
  maxRounds: number; // 10
  phase: VaultPhase;
  activeTurnIndex: number;
  phaseTimer: number;
  players: VaultPlayerState[];
  activeClaim: ActiveClaim | null;
  lastOutcome: string | null;
  potBonus: number;
  logs: VaultActionLog[];
  winnerId: string | null;
}

export type VaultClientAction =
  | {
      type: 'SUBMIT_CLAIM';
      resourceCardId: string;
      claimedKind: ResourceCardKind;
      powerCardId?: string | null;
    }
  | {
      type: 'CALL_RAID';
      powerCardId?: string | null;
    }
  | {
      type: 'PASS_RAID';
    }
  | {
      type: 'PLAY_AGAIN';
    };
