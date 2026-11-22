import { joystickVector } from './joystick.js';

const DISCONNECTED = Object.freeze({ connected: false, x: 0, z: 0, strength: 0, run: false, jump: false });

function pressed(button) {
  if (typeof button === 'number') return button > 0.5;
  return Boolean(button?.pressed) || Number(button?.value) > 0.5;
}

/** Map a standard gamepad: left stick moves, A/Y jump, B/RT/L3 run. */
export function readGamepad(pad, { deadzone = 0.18, runAt = 0.8 } = {}) {
  if (!pad || pad.connected === false) return DISCONNECTED;
  const stick = joystickVector(
    { x: pad.axes?.[0], y: pad.axes?.[1] },
    { deadzone, runAt },
  );
  const buttons = pad.buttons || [];
  return {
    connected: true,
    ...stick,
    run: stick.run || pressed(buttons[1]) || pressed(buttons[7]) || pressed(buttons[10]),
    jump: pressed(buttons[0]) || pressed(buttons[3]),
  };
}
