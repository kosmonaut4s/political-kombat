import { assetUrl } from '@/services/assetUrl';

/** Spiel-Logo (KI-generiert, 27.12.2026): goldene Faust sprengt eine rote Sprechblase mit Parlamentsgebäude. */
export function Logo({ className = '', ...rest }: { className?: string; 'data-edge'?: string }) {
  return <img src={assetUrl('assets/ui/logo.png')} alt="Political Kombat" draggable={false} className={className} {...rest} />;
}
