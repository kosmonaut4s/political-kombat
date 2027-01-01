import { audio } from '@/game/audio/AudioManager';
import { tr } from '@/i18n';
import { CLOCK } from '../city/life';
import { CLOCK_Y, type Moment, moment } from '../city/worldClock';
import type { Extra, WorldSession } from '../WorldSession';

/** Metres up to which the clock is heard, and from its middle up to which somebody can ask it. */
const HEARD = 95, REACH = 4.6;

/** What one hears of the Weltzeituhr, the fireworks when a year begins, and what it answers. */
export class ClockShow implements Extra {
  private was: { m: Moment; now: number } | null = null;
  constructor(private readonly s: WorldSession) { if (s.view.clock) s.view.clock.now = () => s.now; }

  update(_: number, x: number, z: number) {
    const { s, was } = this, now = s.now, m = moment(now), near = s.view.clock?.runs ? Math.max(0, 1 - Math.hypot(x - CLOCK.x, z - CLOCK.z) / HEARD) : 0; this.was = { m, now };
    // whoever comes back from somewhere does not hear everything that they have missed
    if (!was || !near || now - was.now > 1.5 || now < was.now) return;
    const loud = 0.25 + 0.75 * near, changed = m.stage !== was.m.stage;
    if (m.minute < was.m.minute && m.stage === 'earth') audio.play('tick', { gain: loud * 0.8, rate: 0.7 });
    if (changed && m.stage === 'gather') audio.play('whoosh', { gain: loud * 0.8, rate: 0.55 });
    if (m.stage === 'count' && m.digit !== was.m.digit) { audio.play('tick', { gain: loud, rate: m.digit > 3 ? 1 : 1.25 }); if (m.digit <= 3) audio.play('uiPage', { gain: loud * 0.7, rate: 1.4 - m.digit * 0.1 }); }
    if (changed && m.stage === 'burst') { audio.play('ultimate', { gain: loud * 0.7, rate: 0.85 }); audio.play('gong', { gain: loud, rate: m.year ? 0.6 : 0.8 }); if (m.year) { audio.play('cheer', { gain: loud }); s.view.celebrate?.(CLOCK.x, CLOCK.z); } }
    if (changed && m.stage === 'sight') audio.play('uiLegend', { gain: loud * 0.6 });
    if (changed && m.stage === 'home') audio.play('whoosh', { gain: loud * 0.7, rate: 0.75 });
  }

  /** What the button does for somebody who stands at the column; null for everybody else. */
  near(x: number, y: number, z: number, tell: (text: string) => void): { title: string; use(): void } | null {
    const { clock } = this.s.view; if (!clock?.runs || Math.hypot(x - CLOCK.x, z - CLOCK.z) > REACH || Math.abs(y - CLOCK_Y) > 1.5) return null;
    return { title: tr('Weltzeituhr fragen'), use: () => { const got = clock.ask(); if (!got) return; audio.play('tech', { gain: 0.5, rate: 1.2 }); tell(tr('{city}: Dort ist es jetzt {time} Uhr.', { city: got.name, time: got.time })); } };
  }
}
