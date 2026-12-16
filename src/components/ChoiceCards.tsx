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
  options: { value: T; title: string; body?: ReactNode }[];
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
              'flex flex-col items-start gap-1 rounded-lg border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold ' +
              (on ? 'border-green bg-green/10 ring-1 ring-green' : 'border-line bg-bg2 hover:border-gray')
            }
          >
            <span className="flex w-full items-center gap-2 font-semibold text-cream">
              <span
                aria-hidden="true"
                className={'h-4 w-4 shrink-0 rounded-full border-2 ' + (on ? 'border-green bg-green shadow-[inset_0_0_0_2px_var(--bg2)]' : 'border-gray')}
              />
              {o.title}
            </span>
            {o.body && <span className="pl-6 text-sm text-gray-l">{o.body}</span>}
          </button>
        );
      })}
    </div>
  );
}
