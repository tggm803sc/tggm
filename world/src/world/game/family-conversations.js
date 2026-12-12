/**
 * TGG Story Reality — family conversations.
 *
 * Branching dialogue between the player and family members during Moving Day
 * and beyond. Each conversation has beats with speaker, text, tone (for facial
 * expression), and player response options. Picking a response changes the
 * relationship score and which beat comes next.
 *
 * Pure state machine. The HUD reads `currentLine()` and `options()`, the
 * session calls `pick(optionId)` when the player chooses.
 */
export function buildFamilyConversation({ members = [] } = {}) {
  const beats = [];
  let beatIndex = 0;
  let ended = false;
  const relationships = {};
  for (const m of members) relationships[m.id] = 0;

  function addBeat(beat) {
    beats.push(Object.freeze({ ...beat }));
    return this;
  }

  function currentLine() {
    if (ended || beatIndex >= beats.length) return null;
    return beats[beatIndex];
  }

  function options() {
    const line = currentLine();
    return line ? (line.options || []) : [];
  }

  function pick(optionId) {
    if (ended) return false;
    const line = currentLine();
    if (!line) return false;
    const option = (line.options || []).find((o) => o.id === optionId);
    if (!option) return false;

    // Apply relationship change.
    if (option.memberId && option.delta !== undefined) {
      relationships[option.memberId] = Math.max(-100, Math.min(100, (relationships[option.memberId] || 0) + option.delta));
    }

    // Advance to next beat, or jump if the option names one.
    if (option.nextBeatId !== undefined) {
      const next = beats.findIndex((b) => b.id === option.nextBeatId);
      beatIndex = next >= 0 ? next : beatIndex + 1;
    } else {
      beatIndex += 1;
    }
    if (beatIndex >= beats.length) ended = true;
    return true;
  }

  function relationship(memberId) {
    return relationships[memberId] ?? 0;
  }

  return {
    addBeat,
    currentLine,
    options,
    pick,
    relationship,
    get ended() { return ended; },
    get beatIndex() { return beatIndex; },
    members: members.map((m) => m.id),
  };
}

/** A family member definition for conversations. */
export function familyMember({ id, name, role, tone = 'neutral' } = {}) {
  return Object.freeze({ id: String(id), name: String(name), role: String(role), tone: String(tone) });
}

/** Build the default Moving Day family conversation. */
export function buildMovingDayConversation() {
  const conv = buildFamilyConversation({
    members: [
      familyMember({ id: 'mom', name: 'Mom', role: 'Parent', tone: 'warm' }),
      familyMember({ id: 'dad', name: 'Dad', role: 'Parent', tone: 'proud' }),
      familyMember({ id: 'sibling', name: 'Sibling', role: 'Sibling', tone: 'curious' }),
    ],
  });

  conv
    .addBeat({ id: 'start', speaker: 'mom', text: 'You made it. The unit is ready.', tone: 'smile', duration: 4,
      options: [
        { id: 'thanks', text: 'Thanks, Mom.', memberId: 'mom', delta: 5, tone: 'smile' },
        { id: 'how', text: 'How did you get it so fast?', memberId: 'mom', delta: 2, tone: 'curious' },
      ] })
    .addBeat({ id: 'dad-reply', speaker: 'dad', text: 'Your mother worked the phones all week.', tone: 'smile', duration: 4,
      options: [
        { id: 'dad-thanks', text: "Thanks, Dad.", memberId: 'dad', delta: 5, tone: 'smile' },
        { id: 'rent', text: "How much is the rent?", memberId: 'dad', delta: -2, tone: 'neutral' },
      ] })
    .addBeat({ id: 'sibling-reply', speaker: 'sibling', text: 'Can I use the recording corner?', tone: 'curious', duration: 4,
      options: [
        { id: 'yes-sibling', text: 'Sure, it\'s yours too.', memberId: 'sibling', delta: 8, tone: 'smile' },
        { id: 'ask-later', text: 'Ask me after I settle in.', memberId: 'sibling', delta: 0, tone: 'neutral' },
      ] })
    .addBeat({ id: 'end', speaker: 'mom', text: 'We\'ll leave you to it. Dinner at six.', tone: 'warm', duration: 4 });

  return conv;
}
