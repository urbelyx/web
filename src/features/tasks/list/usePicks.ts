import { useState } from 'react';

/** Отметки строк для действия сразу над несколькими заявками. */
export function usePicks() {
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) => setIds((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const set = (list: string[], on: boolean) => setIds((s) => { const n = new Set(s); list.forEach((id) => (on ? n.add(id) : n.delete(id))); return n; });
  return { ids, toggle, set, clear: () => setIds(new Set()) };
}
