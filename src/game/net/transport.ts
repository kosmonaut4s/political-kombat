/**
 * What a running online fight needs from the connection. The online store implements it on top
 * of the WebSocket client; FightSession only sees this interface, so tests can fake a peer.
 */
export interface NetTransport {
  sendInput(from: number, masks: number[], ack: number): void;
  sendCheck(frame: number, hash: number): void;
  /** set by the fight session while it runs */
  onInput: ((from: number, masks: number[], ack: number) => void) | null;
  onCheck: ((frame: number, hash: number) => void) | null;
  /** deliver a peer input/check that arrived over the wire (buffered until a session listens) */
  receiveInput(from: number, masks: number[], ack: number): void;
  receiveCheck(frame: number, hash: number): void;
  /** forget handlers and buffered packets (leaving the room) */
  reset(): void;
}

const MAX_BUFFERED = 240;

/**
 * Transport that buffers peer inputs/checks arriving before the fight session
 * exists. The faster device starts ticking while the slower one is still
 * importing/loading; without the buffer those first packets would be dropped
 * and the fight would stall on "Warte auf Verbindung …" until the redundancy
 * window happens to cover them again. Buffered packets replay in order as
 * soon as the session sets its handlers.
 */
export function createBufferedTransport(
  sendInput: NetTransport['sendInput'],
  sendCheck: NetTransport['sendCheck'],
): NetTransport {
  let onInput: NetTransport['onInput'] = null;
  let onCheck: NetTransport['onCheck'] = null;
  const inputs: [number, number[], number][] = [];
  const checks: [number, number][] = [];
  const transport: NetTransport = {
    sendInput,
    sendCheck,
    get onInput() { return onInput; },
    set onInput(handler) {
      onInput = handler;
      if (handler) { for (const [from, masks, ack] of inputs.splice(0)) handler(from, masks, ack); }
    },
    get onCheck() { return onCheck; },
    set onCheck(handler) {
      onCheck = handler;
      if (handler) { for (const [frame, hash] of checks.splice(0)) handler(frame, hash); }
    },
    receiveInput(from, masks, ack) {
      if (onInput) onInput(from, masks, ack);
      else { inputs.push([from, masks, ack]); if (inputs.length > MAX_BUFFERED) inputs.splice(0, inputs.length - MAX_BUFFERED); }
    },
    reset() { onInput = null; onCheck = null; inputs.length = 0; checks.length = 0; },
    receiveCheck(frame, hash) {
      if (onCheck) onCheck(frame, hash);
      else { checks.push([frame, hash]); if (checks.length > MAX_BUFFERED) checks.splice(0, checks.length - MAX_BUFFERED); }
    },
  };
  return transport;
}
