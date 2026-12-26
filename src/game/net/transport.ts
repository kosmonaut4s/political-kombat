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
}
