import { useLiveMenu } from '@/app/liveMenu';
import { getArena } from '@/game/arenas';
import { getCharacter, hudName } from '@/game/characters/roster';
import type { Mood } from '@/game/cinematic/MenuStage';
import { STORY } from '@/game/modes/story';
import { useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';

interface Caption { key: string; name: string; line: string; accent?: string }

/** Names what the stage behind the menu shows at the moment, like the lower third of a broadcast. */
export function StageCaption({ mood }: { mood: Mood }) {
  const { live, featured, opening } = useLiveMenu(), fictional = useSettings((s) => s.game.fictional), done = useProgress((s) => s.story);
  if (!live || opening) return null;
  let c: Caption | null = null;
  if (mood === 'fighters' && featured) { const f = getCharacter(featured); c = { key: f.id, name: hudName(f, fictional), line: fictional ? f.tagline : `${f.alias} · ${f.tagline}`, accent: f.accent }; }
  if (mood === 'story') { const n = Math.min(done, STORY.length - 1), s = STORY[n]; c = { key: 'story', name: s.title, line: done >= STORY.length ? 'Fall gelöst · alle Kapitel offen' : `${done ? 'Weiter mit' : 'Beginnt mit'} Kapitel ${n + 1} · ${getArena(s.arena).name}` }; }
  if (mood === 'training') c = { key: 'training', name: 'Schlag. Tritt. Block.', line: 'Grundtechniken in aller Ruhe üben' };
  if (mood === 'arenas') { const a = getArena('regierungsviertel'); c = { key: 'arenas', name: a.name, line: 'Einer von sechs Tagungsorten', accent: a.accent }; }
  if (!c) return null;
  return (
    <div key={c.key} className="caption" style={{ '--accent': c.accent ?? 'var(--color-signal)' } as React.CSSProperties} aria-hidden="true">
      <span className="title metal block">{c.name}</span>
      <span className="label block">{c.line}</span>
    </div>
  );
}
