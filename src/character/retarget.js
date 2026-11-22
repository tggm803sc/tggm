/**
 * Bone rename and retarget profiles (W3-16/W3-17). Renaming updates the live
 * character maps plus every clip track that addressed the old bone, so the
 * animation survives a rig cleanup or an imported naming convention.
 */

export const RETARGET_PROFILES = Object.freeze({
  tgg: {
    label: 'TGG Humanoid',
    bones: {},
  },
  mixamo: {
    label: 'Mixamo',
    bones: {
      'mixamorig:Hips': 'Hips',
      'mixamorig:Spine': 'Spine',
      'mixamorig:Spine1': 'Chest',
      'mixamorig:Neck': 'Neck',
      'mixamorig:Head': 'Head',
      'mixamorig:LeftShoulder': 'ShoulderL',
      'mixamorig:LeftArm': 'UpperArmL',
      'mixamorig:LeftForeArm': 'ForearmL',
      'mixamorig:LeftHand': 'HandL',
      'mixamorig:RightShoulder': 'ShoulderR',
      'mixamorig:RightArm': 'UpperArmR',
      'mixamorig:RightForeArm': 'ForearmR',
      'mixamorig:RightHand': 'HandR',
      'mixamorig:LeftUpLeg': 'ThighL',
      'mixamorig:LeftLeg': 'ShinL',
      'mixamorig:LeftFoot': 'FootL',
      'mixamorig:RightUpLeg': 'ThighR',
      'mixamorig:RightLeg': 'ShinR',
      'mixamorig:RightFoot': 'FootR',
    },
  },
  unreal: {
    label: 'Unreal Mannequin',
    bones: {
      pelvis: 'Hips',
      spine_01: 'Spine',
      spine_03: 'Chest',
      neck_01: 'Neck',
      head: 'Head',
      clavicle_l: 'ShoulderL',
      upperarm_l: 'UpperArmL',
      lowerarm_l: 'ForearmL',
      hand_l: 'HandL',
      clavicle_r: 'ShoulderR',
      upperarm_r: 'UpperArmR',
      lowerarm_r: 'ForearmR',
      hand_r: 'HandR',
      thigh_l: 'ThighL',
      calf_l: 'ShinL',
      foot_l: 'FootL',
      thigh_r: 'ThighR',
      calf_r: 'ShinR',
      foot_r: 'FootR',
    },
  },
  blender: {
    label: 'Blender Rigify',
    bones: {
      hips: 'Hips',
      spine: 'Spine',
      chest: 'Chest',
      neck: 'Neck',
      head: 'Head',
      shoulder_L: 'ShoulderL',
      upper_arm_L: 'UpperArmL',
      forearm_L: 'ForearmL',
      hand_L: 'HandL',
      shoulder_R: 'ShoulderR',
      upper_arm_R: 'UpperArmR',
      forearm_R: 'ForearmR',
      hand_R: 'HandR',
      thigh_L: 'ThighL',
      shin_L: 'ShinL',
      foot_L: 'FootL',
      thigh_R: 'ThighR',
      shin_R: 'ShinR',
      foot_R: 'FootR',
    },
  },
});

export function profileFor(id) {
  return RETARGET_PROFILES[id] || null;
}

export function remapBoneTracks(clips, from, to, { characterId } = {}) {
  let changed = 0;
  (Array.isArray(clips) ? clips : []).forEach((clip) => {
    (clip?.tracks || []).forEach((track) => {
      if (track.bone === from && (!characterId || track.targetId === characterId)) {
        track.bone = to;
        changed += 1;
      }
    });
  });
  return changed;
}

export function renameRigBone(char, from, to, { clips = [] } = {}) {
  const next = String(to || '').trim();
  if (!char?.bones?.[from]) return { ok: false, message: `Bone “${from}” was not found.` };
  if (!next) return { ok: false, message: 'Enter a new bone name.' };
  if (char.bones[next] && next !== from) return { ok: false, message: `Bone “${next}” already exists.` };
  if (next === from) return { ok: true, changed: 0, message: 'The bone already has that name.' };
  const bone = char.bones[from];
  bone.name = next;
  char.bones[next] = bone;
  delete char.bones[from];
  if (char.rest?.[from]) {
    char.rest[next] = char.rest[from];
    delete char.rest[from];
  }
  if (char.restPositions?.[from]) {
    char.restPositions[next] = char.restPositions[from];
    delete char.restPositions[from];
  }
  const changed = remapBoneTracks(clips, from, next, { characterId: char.id });
  return { ok: true, changed, from, to: next, message: `Renamed ${from} → ${next}${changed ? ` and ${changed} track${changed === 1 ? '' : 's'}` : ''}.` };
}

export function boneNameMap(sourceNames, profileId = 'mixamo') {
  const profile = profileFor(profileId);
  if (!profile) return { ok: false, message: `Unknown retarget profile “${profileId}”.`, map: {} };
  const map = {};
  (Array.isArray(sourceNames) ? sourceNames : []).forEach((name) => {
    map[name] = profile.bones[name] || name;
  });
  return { ok: true, map, profile };
}

export function applyRetargetProfile(char, profileId, { clips = [], sourceNames } = {}) {
  const names = sourceNames || Object.keys(char?.bones || {});
  const built = boneNameMap(names, profileId);
  if (!built.ok) return built;
  const results = [];
  Object.entries(built.map).forEach(([from, to]) => {
    if (from === to) return;
    const result = renameRigBone(char, from, to, { clips });
    results.push(result);
  });
  return {
    ok: results.every((result) => result.ok),
    profile: built.profile.label,
    renamed: results.filter((result) => result.ok).length,
    tracks: results.reduce((total, result) => total + (result.changed || 0), 0),
    message: results.length
      ? `${built.profile.label}: ${results.length} bone${results.length === 1 ? '' : 's'} mapped.`
      : `${built.profile.label}: names already match.`,
    results,
  };
}
