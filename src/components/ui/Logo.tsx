import { assetUrl } from '@/services/assetUrl';

/** Spiel-Logo (KI-generiert, 27.12.2026): goldene Faust sprengt eine rote Sprechblase mit Parlamentsgebäude. */
export function Logo({ className = '', wide = false, ...rest }: { className?: string; wide?: boolean; 'data-edge'?: string }) {
  return <img src={assetUrl(wide ? 'assets/ui/logo-wide.png' : 'assets/ui/logo.png')} alt="Political Kombat" draggable={false} className={className} {...rest} />;
}
