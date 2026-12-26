import type { ReactNode } from 'react';
import { useT } from '@/hooks/useT';

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const t = useT();
  return (
    <div className="grid items-center gap-x-6 gap-y-1 border-b border-edge/60 py-2.5 sm:grid-cols-[minmax(0,15rem)_1fr]">
      <div><div className="font-semibold">{t(label)}</div>{hint && <div className="text-[0.85rem] leading-snug text-mute">{t(hint)}</div>}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
export function Choice<T extends string | number | boolean>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  const t = useT();
  return <div className="seg" role="group" aria-label={t(label)}>{options.map(([v, text]) => <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{t(text)}</button>)}</div>;
}
export const Toggle = ({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) => <Choice value={value} options={[[true, 'An'], [false, 'Aus']] as const} onChange={onChange} label={label} />;
export function Range({ value, min = 0, max = 1, step = 0.05, onChange, label, format = (v) => `${Math.round(v * 100)} %` }: { value: number; min?: number; max?: number; step?: number; onChange: (v: number) => void; label: string; format?: (v: number) => string }) {
  const t = useT();
  return (
    <div className="flex items-center gap-4">
      <input type="range" className="range max-w-96" aria-label={t(label)} min={min} max={max} step={step} value={value} style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
      <output className="label w-16 text-right text-[1.05rem] tabular-nums">{format(value)}</output>
    </div>
  );
}
