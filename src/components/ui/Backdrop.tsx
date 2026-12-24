import { keyArtUrl } from '@/services/media';

/** Key art rendered from the game's own models and arena. */
export function Backdrop({ dim = false }: { dim?: boolean }) {
  return (
    <div className="absolute inset-0 -z-10 overflow-hidden bg-ink" aria-hidden="true">
      <img src={keyArtUrl()} alt="" draggable={false} className="drift size-full object-cover object-[64%_30%]" />
      <div className={`absolute inset-0 ${dim ? 'bg-ink/80' : 'shade'}`} />
    </div>
  );
}
