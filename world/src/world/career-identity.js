/**
 * TGG World — career identity.
 *
 * One derived record that joins who the player is with what they do: the name
 * on the profile, the career track and its rank, the room that career works
 * out of, and the colours of the saved avatar. The phone renders it; nothing
 * here touches the DOM, so the same record is testable and can be shown in the
 * city without rebuilding the save.
 */
import { careerWork } from './careers.js';
import { resolveAvatarPalette } from './avatar-config.js';

const careerRankLine = (rank, next, xp) => {
  if (!rank) return 'Unranked';
  if (!next) return `${rank.name} · ${xp} career XP · top rank`;
  return `${rank.name} · ${xp} career XP · ${next.name} at ${next.xp}`;
};

/**
 * @param {object} save a validated career save
 * @returns {object} the identity record the phone reads
 */
export function careerIdentity(save) {
  const profile = save?.profile || {};
  const career = careerWork(save, {});
  const palette = resolveAvatarPalette(profile.avatar || {});
  const name = profile.name || 'Newcomer';
  const track = career.label || profile.careerLabel || profile.careerId || 'Unassigned';
  const rank = career.rank || null;
  const next = career.nextRank || null;

  return {
    name,
    careerId: career.careerId || '',
    track,
    work: career.track?.work || '',
    rank: rank?.name || 'Unranked',
    rankIndex: career.rankIndex ?? 0,
    nextRank: next?.name || '',
    nextXp: next?.xp ?? null,
    xp: career.xp || 0,
    percent: Math.round(career.percent || 0),
    venue: career.venue?.name || '',
    venueId: career.venue?.id || career.track?.homeVenueId || '',
    district: profile.districtId || 'runway',
    line: careerRankLine(rank, next, career.xp || 0),
    look: {
      skin: palette.skin?.color || '',
      hair: palette.hairColor?.color || '',
      outfit: palette.outfit?.top || '',
      hairStyle: palette.hair?.label || '',
      outfitLabel: palette.outfit?.label || '',
    },
  };
}
