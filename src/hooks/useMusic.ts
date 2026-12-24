import { useEffect } from 'react';
import { audio, type MusicId } from '@/game/audio/AudioManager';

export function useMusic(id: MusicId) {
  useEffect(() => { audio.ambience('none'); audio.music(id, 0.8); }, [id]);
}
