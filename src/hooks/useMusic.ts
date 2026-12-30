import { useEffect } from 'react';
import type { AmbienceId } from '@/game/audio/ambience';
import { audio, type MusicId } from '@/game/audio/AudioManager';

/** Music of a screen, and the quiet room behind every menu; without music only the sounds of `place` are heard. */
export function useMusic(id: MusicId | null, place: AmbienceId = id ? 'lobby' : 'none') {
  // every screen with music of its own comes into view like a surface that is pulled across
  useEffect(() => { if (id) audio.play('uiPage', { gain: 0.55 }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { audio.ambience(place); audio.music(id, 0.8); }, [id, place]);
}
