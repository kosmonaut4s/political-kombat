import { useEffect } from 'react';
import type { AmbienceId } from '@/game/audio/ambience';
import { audio, type MusicId } from '@/game/audio/AudioManager';

/** Music of a screen; without one only the sounds of `place` are heard. */
export function useMusic(id: MusicId | null, place: AmbienceId = 'none') {
  useEffect(() => { audio.ambience(place); audio.music(id, 0.8); }, [id, place]);
}
