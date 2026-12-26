import { create } from 'zustand';
import type { ArenaId } from '@/game/arenas/types';
import type { FightConfig } from '@/game/core/FightSession';
import { onlineClient, onlineUrl } from '@/game/net/OnlineClient';
import { ONLINE_RULES, PROTOCOL, type RoomPlayer, type ServerMessage } from '@/game/net/protocol';
import type { NetTransport } from '@/game/net/transport';
import { useRun } from './run';

export type OnlineStatus = 'idle' | 'connecting' | 'lobby' | 'fight' | 'over' | 'peer-left' | 'error';
export type OnlineError = 'not-configured' | 'unreachable' | 'room-not-found' | 'room-full' | 'version' | 'lost' | 'unknown';

interface OnlineStore {
  status: OnlineStatus;
  code: string;
  side: 0 | 1;
  arena: ArenaId;
  players: [RoomPlayer | null, RoomPlayer | null];
  name: string;
  error: OnlineError | null;
  /** peer asked for a rematch / I asked */
  rematchPeer: boolean;
  rematchMe: boolean;
  desync: boolean;
  stalled: boolean;
  /** increments on every start, so screens can react */
  starts: number;
  setName(name: string): void;
  create(): Promise<void>;
  join(code: string): Promise<void>;
  pick(fighter: string, outfit: number): void;
  setArena(arena: ArenaId): void;
  setReady(ready: boolean): void;
  rematch(): void;
  leave(): void;
  fightOver(): void;
}

const NAME_KEY = 'political-kombat/online-name';
const storedName = () => { try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };

/** Fight-time transport on top of the shared connection; FightSession fills the handlers. */
export const onlineTransport: NetTransport = {
  onInput: null,
  onCheck: null,
  sendInput: (from, masks, ack) => { onlineClient.send({ t: 'input', from, masks, ack }); },
  sendCheck: (frame, hash) => { onlineClient.send({ t: 'check', frame, hash }); },
};

function fightConfig(m: Extract<ServerMessage, { t: 'start' }>): FightConfig {
  return {
    arena: m.arena,
    seed: m.seed,
    rules: { ...ONLINE_RULES },
    players: [
      { id: m.players[0].fighter, outfit: m.players[0].outfit, control: m.side === 0 ? 'human' : 'remote', skill: 0 },
      { id: m.players[1].fighter, outfit: m.players[1].outfit, control: m.side === 1 ? 'human' : 'remote', skill: 0 },
    ],
    online: {
      side: m.side,
      transport: onlineTransport,
      onDesync: () => useOnline.setState({ desync: true }),
      onStall: (stalled) => useOnline.setState({ stalled }),
    },
  };
}

export const useOnline = create<OnlineStore>()((set, get) => {
  const handle = (m: ServerMessage) => {
    switch (m.t) {
      case 'room':
        set({ status: get().status === 'fight' || get().status === 'over' ? get().status : 'lobby', code: m.code, side: m.side, arena: m.arena, players: m.players, error: null });
        break;
      case 'start':
        set({ status: 'fight', side: m.side, arena: m.arena, rematchMe: false, rematchPeer: false, desync: false, stalled: false, starts: get().starts + 1 });
        useRun.getState().beginOnline(fightConfig(m));
        break;
      case 'input': onlineTransport.onInput?.(m.from, m.masks, m.ack); break;
      case 'check': onlineTransport.onCheck?.(m.frame, m.hash); break;
      case 'rematch': set({ rematchPeer: m.accept }); break;
      case 'peer-left':
        if (get().status === 'fight' || get().status === 'over' || get().status === 'lobby') set({ status: 'peer-left' });
        break;
      case 'error': {
        const known: OnlineError[] = ['room-not-found', 'room-full', 'version'];
        set({ error: known.includes(m.code as OnlineError) ? (m.code as OnlineError) : 'unknown', status: get().status === 'connecting' ? 'error' : get().status });
        break;
      }
      case 'pong': break;
    }
  };

  const connect = async (first: () => void) => {
    const url = onlineUrl();
    if (!url) { set({ status: 'error', error: 'not-configured' }); return; }
    set({ status: 'connecting', error: null, desync: false, rematchMe: false, rematchPeer: false });
    onlineClient.onMessage = handle;
    onlineClient.onClose = () => {
      const s = get().status;
      if (s === 'connecting') set({ status: 'error', error: 'unreachable' });
      else if (s === 'lobby' || s === 'fight' || s === 'over') set({ status: 'peer-left', error: 'lost' });
    };
    try {
      await onlineClient.connect(url);
      first();
    } catch {
      if (get().status === 'connecting') set({ status: 'error', error: 'unreachable' });
    }
  };

  const hello = () => {
    const run = useRun.getState(), me = get().players[get().side];
    return {
      name: get().name.trim() || 'Spieler',
      fighter: me?.fighter ?? run.p1.id,
      outfit: me?.outfit ?? run.p1.outfit,
      build: __APP_VERSION__,
      protocol: PROTOCOL,
    };
  };

  return {
    status: 'idle',
    code: '',
    side: 0,
    arena: 'regierungsviertel',
    players: [null, null],
    name: storedName(),
    error: null,
    rematchPeer: false,
    rematchMe: false,
    desync: false,
    stalled: false,
    starts: 0,
    setName: (name) => { set({ name }); try { localStorage.setItem(NAME_KEY, name); } catch { /* private mode */ } },
    create: () => connect(() => { onlineClient.send({ t: 'create', ...hello() }); }),
    join: (code) => connect(() => { onlineClient.send({ t: 'join', code: code.trim().toUpperCase().replace(/[\s-]/g, ''), ...hello() }); }),
    pick: (fighter, outfit) => { onlineClient.send({ t: 'pick', fighter, outfit }); },
    setArena: (arena) => { if (get().side === 0) onlineClient.send({ t: 'arena', arena }); },
    setReady: (ready) => { onlineClient.send({ t: 'ready', ready }); },
    rematch: () => { set({ rematchMe: true }); onlineClient.send({ t: 'rematch', accept: true }); },
    leave: () => {
      onlineClient.send({ t: 'leave' });
      onlineClient.close();
      onlineTransport.onInput = null;
      onlineTransport.onCheck = null;
      set({ status: 'idle', code: '', players: [null, null], error: null, rematchMe: false, rematchPeer: false, desync: false, stalled: false });
    },
    fightOver: () => { if (get().status === 'fight') set({ status: 'over' }); },
  };
});
