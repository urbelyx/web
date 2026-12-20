// Значки меню: простые линии 1.8, цвет от текста.
const P: Record<string, string> = {
  tasks: 'M9 4h6v3H9zM8 5.5H6.5a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1H16M9 13l2 2 4-4',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  out: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10',
};

export function Icon({ name }: { name: keyof typeof P | string }) {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d={P[name] ?? ''} />
    </svg>
  );
}

export function Logo() {
  return (
    <svg viewBox="26 22 56 64" aria-hidden="true">
      <path d="M30 44 54 27 78 44" stroke="currentColor" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path fill="currentColor" fillRule="evenodd" d="M41 49H67Q74 49 74 56V67Q74 74 67 74H52L42 83V74H41Q34 74 34 67V56Q34 49 41 49ZM47.94 59.06 51 62.11 60.06 53.06A2.75 2.75 0 0 1 63.94 56.94L51 69.89 44.06 62.94A2.75 2.75 0 0 1 47.94 59.06Z" />
    </svg>
  );
}
