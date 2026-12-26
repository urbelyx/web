import type { TaskDanger } from '../../api/signals';

/** Решение человека об опасностях заявки: что сняли, кто и когда. */
export interface Ended { how: 'resolved' | 'dismissed'; titles: string[]; by: string; at: string }

/**
 * Чем закончилась авария: по каждому виду опасности — последнее решение, одинаковые вместе. Что закончило само ядро
 * (заявку закрыли, объединили, разделили), решением человека не считается.
 */
export function endedDangers(list: TaskDanger[]): Ended[] {
  const last = new Map<string, TaskDanger>();
  for (const d of list) {
    if ((d.state !== 'resolved' && d.state !== 'dismissed') || !d.endedBy || !d.endedAt) continue;
    if (Date.parse(d.endedAt) > Date.parse(last.get(d.title)?.endedAt ?? '1970-01-01')) last.set(d.title, d);
  }
  const out = new Map<string, Ended>();
  for (const d of [...last.values()].sort((a, b) => Date.parse(b.endedAt!) - Date.parse(a.endedAt!))) {
    // Снятые одним нажатием записаны с разницей в доли секунды.
    const key = `${d.state}:${d.endedBy!.id}:${d.endedAt!.slice(0, 16)}`;
    const same = out.get(key);
    if (same) same.titles.push(d.title);
    else out.set(key, { how: d.state as Ended['how'], titles: [d.title], by: d.endedBy!.name, at: d.endedAt! });
  }
  return [...out.values()];
}
