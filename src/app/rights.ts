import type { Me } from '../api/types';

// Что видно — только по правам из GET /me. Ядро всё равно проверяет каждое действие само.
export type Can = (permission: string) => boolean;

export function makeCan(me: Me | null): Can {
  const set = new Set((me?.grants ?? []).map((g) => g.permission));
  return (p) => set.has(p);
}
