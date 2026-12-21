import type { ReactNode } from 'react';

/** A row of selectable cards that act as one radio group (title + explanation each). */
export function ChoiceCards<T extends string>({
  label,
  value,
  onChange,
  options,
  columns = 2,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; title: string; body?: ReactNode; photo?: string }[];
  columns?: 1 | 2 | 3 | 4;
}) {
  const cols = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 xl:grid-cols-4' }[columns];
  return (
    <div role="radiogroup" aria-label={label} className={'grid gap-3 ' + cols}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={
              'flex flex-col items-start gap-1 overflow-hidden rounded-xl border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold ' +
              (o.photo ? 'pb-3.5 ' : 'p-3.5 ') +
              (on ? 'border-green bg-green/10 ring-2 ring-green' : 'border-line bg-bg2 hover:border-gray')
            }
          >
            {o.photo && (
              <span aria-hidden="true" className="relative mb-2 block h-14 w-full bg-cover bg-center sm:h-20" style={{ backgroundImage: `url(${o.photo})` }}>
                <span className={'absolute inset-0 transition-colors ' + (on ? 'bg-transparent' : 'bg-black/35')} />
              </span>
            )}
            <span className={'flex w-full items-center gap-2 font-game text-xl text-cream ' + (o.photo ? 'px-3.5' : '')}>
              <span
                aria-hidden="true"
                className={'h-4 w-4 shrink-0 rounded-full border-2 ' + (on ? 'border-green bg-green shadow-[inset_0_0_0_2px_var(--bg2)]' : 'border-gray')}
              />
              {o.title}
            </span>
            {o.body && <span className={'text-sm text-gray-l ' + (o.photo ? 'pr-3.5 pl-[2.375rem]' : 'pl-6')}>{o.body}</span>}
          </button>
        );
      })}
    </div>
  );
}
