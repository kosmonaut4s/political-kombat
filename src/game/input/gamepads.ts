/** Connected gamepads. An embedded page may be forbidden to ask, and that must not stop the game. */
export function gamepads(): Gamepad[] {
  try { return [...navigator.getGamepads()].filter((g): g is Gamepad => !!g?.connected); } catch { return []; }
}
