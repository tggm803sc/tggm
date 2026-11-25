/**
 * The session-level branch for a venue activity.
 *
 * This owns the choice between the sequencer, a dialogue sequence and a locked
 * or missing activity. The session supplies the live HUD, sequencer and payout
 * closures; tests can supply fakes and exercise the same branch without WebGL.
 */
export async function runVenueActivityBranch({
  plan,
  venue,
  hud,
  playDialogue,
  speakerName,
  openSequencer,
  isLive = () => true,
  pay,
  commit,
}) {
  if (plan.status === 'locked') {
    hud.showToast(`${venue.activity.prompt} is done today. Back tomorrow.`, 3);
    return { status: 'locked' };
  }
  if (plan.status === 'missing') {
    hud.showToast(`${venue.name} has no activity script yet.`, 3);
    return { status: 'missing' };
  }
  if (plan.status === 'invalid-day') {
    hud.showToast('The city clock is not ready for a paid activity.', 3);
    return { status: 'invalid-day' };
  }

  const script = plan.script;
  // A live event owns its own multi-phase session loop; the branch must not
  // run a single dialogue and pay it out early.
  if (script.kind === 'event') return { status: 'event' };
  if (script.kind === 'sequencer') {
    openSequencer({ live: true, venue: venue.id });
    return { status: 'sequencer' };
  }

  const { lines, prompt, options } = script;
  const choice = await playDialogue({
    lines: lines.map((line) => ({ ...line, speaker: speakerName(line.speakerId) })),
    branch: { id: `${venue.id}-choice`, prompt, options },
    speakerFor: speakerName,
  });
  if (!isLive()) return { status: 'stale' };

  const result = pay();
  if (!result) {
    hud.showToast(`${venue.activity.prompt} is done today. Back tomorrow.`, 3);
    return { status: 'no-pay' };
  }
  commit(result, plan.action, Boolean(choice));
  if (choice) {
    hud.showToast(`Choice: ${options.find((option) => option.id === choice)?.label || choice}.`, 3);
  }
  return { status: 'paid', choice, result };
}
