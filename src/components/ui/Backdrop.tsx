import { castUrl, keyArtUrl } from '@/services/media';

/**
 * Key art rendered from the game's own models and arena. With `figures` the three bosses and the candidates stand in front of it, in the
 * room that the contents of the screen leave free: it begins at `--free`.
 */
export function Backdrop({ dim = false, figures = false }: { dim?: boolean; figures?: boolean }) {
  return (
    <div className="absolute inset-0 -z-10 overflow-hidden bg-ink" aria-hidden="true">
      <img src={keyArtUrl()} alt="" draggable={false} className="drift size-full object-cover object-[70%_30%]" />
      <div className={`absolute inset-0 ${dim ? 'bg-ink/80' : 'shade'}`} />
      {figures && (
        <div className="cast">
          <img src={castUrl('bosses')} alt="" draggable={false} className="bosses" />
          <img src={castUrl('group')} alt="" draggable={false} className="group" />
        </div>
      )}
    </div>
  );
}
