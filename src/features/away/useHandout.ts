import { useRef, useState } from 'react';
import { loadHeld } from './load';
import { errorText } from '../../api/errors';
import { loadWorkload } from '../../api/load';
import { staffWork } from '../../api/staffWork';
import { admin } from '../../api/admin';
import type { Task } from '../../api/types';
import { useLoad } from '../../app/useLoad';
import { actions } from '../tasks/actions/run';
import { sortTasks } from '../tasks/model';

export interface Taker { id: string; name: string; skills: string; onDuty: boolean; open: number; waiting: number }
/** Кто из службы может взять; null — список не загрузился. */
export type Takers = Record<string, Taker[] | null>;

/** Кому отдавать: исполнители службы, кроме отсутствующих. Что умеет — из карточки сотрудника. */
async function loadTakers(services: string[], personId: string): Promise<Takers> {
  const [people, titles] = await Promise.all([admin.people(), staffWork.specialties()]);
  const skills = (id: string) => (people.find((p) => p.id === id)?.specialties ?? []).map((c) => titles.find((s) => s.code === c)?.title).filter(Boolean).join(', ');
  const lists = await Promise.all(services.map((s) => loadWorkload(s).then((list) => list.filter((w) => !w.absent && w.personId !== personId)
    .map((w) => ({ id: w.personId, name: w.name, skills: skills(w.personId), onDuty: w.onDuty, open: w.open, waiting: w.waiting })), () => null)));
  return Object.fromEntries(services.map((s, i) => [s, lists[i]!]));
}

/** Заявки отсутствующего, выбор новых исполнителей и сама раздача. */
export function useHandout(personId: string, may: (t: Task) => boolean, onDone: (text: string, left: number) => void) {
  const data = useLoad(async () => {
    const tasks = (await loadHeld(personId)).filter(may);
    return { tasks: sortTasks(tasks, Date.now()), takers: await loadTakers([...new Set(tasks.map((t) => t.serviceId))], personId) };
  });
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [step, setStep] = useState<number | null>(null);
  const [bad, setBad] = useState<string[]>([]);
  const keys = useRef(new Map<string, string>());
  const tasks = data.data?.tasks ?? [];
  const takersOf = (t: Task) => data.data?.takers[t.serviceId] ?? null;
  const ok = (t: Task, who: string | undefined) => !!who && !!takersOf(t)?.some((w) => w.id === who);
  const ready = tasks.filter((t) => ok(t, picks[t.id]));

  /** Один ключ на «эта версия этому человеку»: повтор после обрыва связи не передаст второй раз. */
  const keyOf = (t: Task, who: string) => {
    const id = `${t.id}:${t.version}:${who}`;
    if (!keys.current.has(id)) keys.current.set(id, crypto.randomUUID());
    return keys.current.get(id)!;
  };
  const pick = (id: string, who: string) => setPicks((p) => ({ ...p, [id]: who }));
  /** Одному человеку всё, что он может взять: заявки других служб остаются как были. */
  const pickAll = (who: string) => setPicks((p) => ({ ...p, ...Object.fromEntries(tasks.filter((t) => ok(t, who)).map((t) => [t.id, who])) }));

  // Каждая заявка — отдельное назначение со своей версией: одна не прошла, остальные уходят.
  async function give() {
    const list = ready.map((t) => ({ t, who: picks[t.id]! }));
    const failed: string[] = [];
    setBad([]);
    for (const [i, { t, who }] of list.entries()) {
      setStep(i);
      try { await actions.assign(t, keyOf(t, who), who); } catch (e) { failed.push(`№${t.number}: ${errorText(e)}`); }
    }
    await data.reload();
    setStep(null);
    setBad(failed);
    const n = list.length - failed.length;
    if (n) onDone(`Передано заявок: ${n}${failed.length ? `, не вышло: ${failed.length}` : ''}`, tasks.length - n);
  }
  return { data, tasks, takersOf, picks, pick, pickAll, ready, step, bad, give };
}
