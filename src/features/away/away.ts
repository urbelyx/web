import type { Absence, AbsenceKind } from '../../api/staff';
import type { Person, Task } from '../../api/types';

const AWAY: Record<AbsenceKind, string> = { vacation: 'в отпуске', sick: 'на больничном', business_trip: 'в командировке', day_off: 'отгул', other: 'отсутствует' };

/** «на больничном до 28 декабря». Срок считает ядро; у «не на связи» его нет. */
export function awayText(kind: AbsenceKind | undefined, until?: string | null): string {
  // Конец отсутствия — начало следующего дня, поэтому вычитаем миг: иначе «до 29» вместо последнего дня.
  const last = until ? ` по ${new Date(Date.parse(until) - 1).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}` : '';
  return `${AWAY[kind ?? 'other'] ?? AWAY.other}${last}`;
}

export interface Away { id: string; name: string; why: string }

/** Кто сейчас не может работать: отсутствие по календарю, «не на связи» или отключённая учётка. То же правило, что в ядре (absentAt). */
export function whoIsAway(people: Person[], absences: Absence[], now: number): Away[] {
  const out = new Map<string, Away>();
  for (const p of people) {
    if (!p.active) out.set(p.id, { id: p.id, name: p.name, why: 'отключён' });
    else if (p.availability === 'offline') out.set(p.id, { id: p.id, name: p.name, why: 'не на связи' });
  }
  const current = absences.filter((a) => Date.parse(a.startsAt) <= now && Date.parse(a.endsAt) > now);
  // Записи могут пересекаться: показываем ту, что кончится позже. Отключённому причина важнее отпуска.
  current.sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt));
  for (const a of current) {
    if (out.get(a.personId)?.why !== 'отключён') out.set(a.personId, { id: a.personId, name: a.personName, why: awayText(a.kind, a.endsAt) });
  }
  return [...out.values()];
}

/** Отдана или начата: такая заявка ждёт именно этого человека. Сданная ждёт уже начальника. */
export const isHeld = (t: Task) => !t.quiet && (t.status === 'assigned' || t.status === 'in_progress');

export interface Held { who: Away; tasks: Task[] }

/** Отсутствующие, за которыми остались заявки; may — вправе ли человек их передать. */
export function heldBy(away: Away[], tasks: Task[], may: (t: Task) => boolean): Held[] {
  const by = new Map(away.map((w) => [w.id, { who: w, tasks: [] as Task[] }]));
  for (const t of tasks) if (t.assigneeId && isHeld(t) && may(t)) by.get(t.assigneeId)?.tasks.push(t);
  return [...by.values()].filter((h) => h.tasks.length > 0).sort((a, b) => b.tasks.length - a.tasks.length || a.who.name.localeCompare(b.who.name, 'ru'));
}
