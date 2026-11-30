export type CareerId =
  | 'artist'
  | 'producer'
  | 'dj'
  | 'actor-filmmaker'
  | 'content-creator'
  | 'entertainment-entrepreneur'
  | 'event-promoter';
export type BackgroundId = 'independent' | 'local-scene' | 'music-family' | 'film-school' | 'self-made';
export type AvatarStyleId = 'streetwear' | 'studio' | 'executive' | 'cinematic';
export interface PlayerProfile {
  version: 1;
  displayName: string;
  career: CareerId;
  background: BackgroundId;
  avatarStyle: AvatarStyleId;
}
export const PLAYER_PROFILE_KEY: string;
export const CAREER_OPTIONS: readonly { value: CareerId; label: string; focus: string }[];
export const BACKGROUND_OPTIONS: readonly { value: BackgroundId; label: string }[];
export const AVATAR_STYLE_OPTIONS: readonly { value: AvatarStyleId; label: string }[];
export const DEFAULT_PLAYER_PROFILE: PlayerProfile;
export function validatePlayerProfile(value: unknown): { ok: true; profile: PlayerProfile } | { ok: false; reason: string };
export function loadPlayerProfile(storage: Pick<Storage, 'getItem'>): { profile: PlayerProfile; status: 'empty' | 'ok' | 'invalid' | 'unavailable' };
export function savePlayerProfile(storage: Pick<Storage, 'setItem'>, value: unknown): { ok: true; profile: PlayerProfile } | { ok: false; reason: string };

export const CAREER_BRIEFINGS: Readonly<Record<CareerId, {
  contact: string;
  firstMove: string;
  advantage: string;
  pressure: string;
}>>;
export const BACKGROUND_BRIEFINGS: Readonly<Record<BackgroundId, string>>;
export function getCareerBriefing(profile: unknown): {
  career: { value: CareerId; label: string; focus: string } | undefined;
  background: string;
  avatarStyle: { value: AvatarStyleId; label: string } | undefined;
  contact: string;
  firstMove: string;
  advantage: string;
  pressure: string;
} | null;
