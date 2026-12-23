// Значки меню: простые линии 1.8, цвет от текста.
const P: Record<string, string> = {
  tasks: 'M9 4h6v3H9zM8 5.5H6.5a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1H16M9 13l2 2 4-4',
  swap: 'M4 8.5h14M14.5 5 18 8.5 14.5 12M20 15.5H6M9.5 12 6 15.5 9.5 19',
  shield: 'M12 3.5 5 6v5.5c0 4.3 2.9 7.4 7 9 4.1-1.6 7-4.7 7-9V6zM9 12l2.2 2.2L15 10',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  duty: 'M7 3v3M17 3v3M4.5 8.5h15M5.5 5h13a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM9 14l2 2 4-4',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c1.6.8 2.7 2.6 3 5.2',
  services: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  notices: 'M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6zM10 19a2 2 0 0 0 4 0',
  org: 'M4 20V5h9v15M13 10h7v10M3 20h18M7 9h3M7 13h3M16 14h1',
  signal: 'M12 4a6 6 0 0 0-6 6v5l-1.5 3h15L18 15v-5a6 6 0 0 0-6-6zM12 8.5v4M12 15.2v.1',
  houses: 'M3 11 12 4l9 7M5.5 9.5V20h13V9.5M10 20v-5h4v5',
  book: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 7h6',
  calls: 'M6.6 3.5h2.6l1.3 4-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2 4 1.3v2.6a2 2 0 0 1-2 2A16 16 0 0 1 4.6 5.5a2 2 0 0 1 2-2z',
  away: 'M5 5.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1zM8 3v4M16 3v4M4 10h16M9.5 13.5l5 5M14.5 13.5l-5 5',
  journal: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM9 8h6M9 12h6M9 16h4',
  toggle: 'M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7zM16 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  rub: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10 17V7h3a2.5 2.5 0 0 1 0 5h-4.5M8.5 14.5H14',
  bolt: 'M13 3 5 13.5h6L10 21l8-10.5h-6z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c.8-4 4-6 8-6s7.2 2 8 6',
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
