import { ARENAS } from '@/game/arenas';
import { ROSTER } from '@/game/characters/roster';
import { type ClientMessage, parseServerMessage, type ServerMessage } from './protocol';

/**
 * Where the relay server lives. VITE_ONLINE_URL at build time overrides everything;
 * on localhost the server in server/ (port 8080) is used, everywhere else the
 * production relay on Fly.io.
 */
export function onlineUrl(): string {
  const configured = (import.meta.env.VITE_ONLINE_URL as string | undefined)?.trim();
  if (configured) return configured;
  // local development: the server in server/ listens on 8080
  if (typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname)) return 'ws://localhost:8080';
  return 'wss://political-kombat-online.fly.dev';
}

export type SocketFactory = (url: string) => WebSocket;

/**
 * Thin WebSocket wrapper for the private-room relay. Validates every server message before
 * handing it on, measures round-trip time with app-level pings, and reports a lost connection
 * exactly once. No reconnect in phase 1: a dropped line ends the room.
 */
export class OnlineClient {
  onMessage: ((m: ServerMessage) => void) | null = null;
  onClose: ((reason: 'closed' | 'error') => void) | null = null;
  /** last measured round trip in milliseconds, null until the first pong */
  rtt: number | null = null;
  private ws: WebSocket | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  /** gives up when nobody answers; belongs to one attempt and must not cut off the next one */
  private patience: ReturnType<typeof setTimeout> | undefined;
  private closed = false;
  private factory: SocketFactory;

  constructor(factory: SocketFactory = (url) => new WebSocket(url)) { this.factory = factory; }

  get connected(): boolean { return this.ws?.readyState === WebSocket.OPEN; }

  connect(url: string): Promise<void> {
    this.close();
    this.closed = false;
    return new Promise((resolve, reject) => {
      const ws = this.factory(url);
      this.ws = ws;
      this.patience = setTimeout(() => { reject(new Error('timeout')); this.close(); }, 10000);
      ws.onopen = () => {
        clearTimeout(this.patience);
        this.pingTimer = setInterval(() => this.send({ t: 'ping', at: performance.now() }), 3000);
        this.send({ t: 'ping', at: performance.now() });
        resolve();
      };
      ws.onmessage = (e) => {
        if (typeof e.data !== 'string') return;
        const m = parseServerMessage(e.data, { fighters: ROSTER.map((c) => c.id), arenas: ARENAS.map((a) => a.id) });
        if (!m) return;
        if (m.t === 'pong') { this.rtt = Math.max(0, Math.round(performance.now() - m.at)); return; }
        this.onMessage?.(m);
      };
      ws.onerror = () => { clearTimeout(this.patience); if (!this.closed) { this.closed = true; reject(new Error('error')); this.onClose?.('error'); } };
      ws.onclose = () => { clearTimeout(this.patience); if (!this.closed) { this.closed = true; reject(new Error('closed')); this.onClose?.('closed'); } };
    });
  }

  send(m: ClientMessage): boolean {
    if (!this.connected) return false;
    this.ws!.send(JSON.stringify(m));
    return true;
  }

  close() {
    this.closed = true;
    clearTimeout(this.patience);
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    const ws = this.ws;
    this.ws = null;
    this.rtt = null;
    if (ws) { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; try { ws.close(); } catch { /* already gone */ } }
  }
}

/** The one connection of this tab; the lobby and the fight share it. */
export const onlineClient = new OnlineClient();
