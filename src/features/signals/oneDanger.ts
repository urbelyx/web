import type { Signal, SignalDanger } from '../../api/signals';

// Одна это опасность или две, решает человек; здесь — только что ему показать. Можно ли на самом деле, проверяет ядро.
export interface Side { s: Signal; d: SignalDanger }

/** Общий счёт обращений — не названная опасность: его не объединяют и не делят. */
export const named = (s: Signal | undefined): SignalDanger[] => (s?.dangers ?? []).filter((d) => d.kind !== 'requests');
export const canSplit = (s: Signal | undefined): SignalDanger[] => named(s).filter((d) => d.reports.length > 1);

/** О чём говорит сама эта заявка: с неё и начинают. Сама ни о чём не говорит — вся авария. */
export const ofTask = (list: SignalDanger[], taskId: string): SignalDanger[] => {
  const own = list.filter((d) => d.reports.some((r) => r.taskId === taskId));
  return own.length ? own : list;
};

/** Номер вместе с составом: состав изменился — прежний выбор к опасности уже не относится. */
export const keyOf = (d: SignalDanger) => `${d.id}:${d.version}`;

/** «Сообщили об опасности» бывает любым видом; точные виды должны совпадать. */
const alike = (a: SignalDanger, b: SignalDanger) => a.kind === b.kind || a.kind === 'reported' || b.kind === 'reported';

/** С чем можно спутать эту опасность: тот же дом (его открытые заявки — house) и тот же вид, в этой аварии и в соседних. */
export const others = (mine: SignalDanger, list: Signal[], house: Set<string>): Side[] =>
  list.filter((s) => s.kind === 'emergency' && s.state !== 'ended').flatMap((s) => named(s).map((d) => ({ s, d })))
    .filter(({ d }) => d.id !== mine.id && alike(mine, d) && d.reports.some((r) => house.has(r.taskId)));

/** Что к чему присоединить: остаётся точный вид, затем та, чей сигнал уже приняли, затем обнаруженная раньше. */
export function order(a: Side, b: Side): { from: Side; into: Side } {
  const stays = (x: Side, y: Side) => {
    if (x.d.kind !== y.d.kind) return y.d.kind === 'reported';
    if (!!x.s.acceptedBy !== !!y.s.acceptedBy) return !!x.s.acceptedBy;
    return Date.parse(x.d.foundAt) <= Date.parse(y.d.foundAt);
  };
  return stays(a, b) ? { from: b, into: a } : { from: a, into: b };
}

/** Какой станет опасность: вид той, что остаётся, и места обеих. */
export const together = ({ from, into }: { from: Side; into: Side }) => ({ title: into.d.title, places: [...new Set([...into.d.places, ...from.d.places])] });
export const numbers = (...list: SignalDanger[]) =>
  [...new Set(list.flatMap((d) => d.reports.map((r) => r.taskNumber)))].sort((a, b) => a - b).map((n) => `№${n}`).join(', ');

/** Повод остановиться: места названы разные или не названы вовсе. */
export function doubt(a: SignalDanger, b: SignalDanger): string | null {
  if (!a.places.length || !b.places.length) return 'Место названо не везде. Сначала узнайте, где это.';
  if (a.places.some((p) => b.places.includes(p))) return null;
  return `Места разные: ${a.places.join('; ')} и ${b.places.join('; ')}.`;
}

/** Кто отвечает после объединения и что ещё перейдёт в ту же аварию. */
export function after({ from, into }: { from: Side; into: Side }): string[] {
  if (from.s.id === into.s.id) return ['Сигнал останется тем же.'];
  const [was, now] = [from.s.acceptedBy, into.s.acceptedBy];
  const lead = now ? `Сигнал останется один, его ведёт ${now.name}.` : 'Сигнал останется один, его ещё никто не принял.';
  const gone = was && was.id !== now?.id ? `Сигнал, который принял сотрудник ${was.name}, закончится.` : '';
  const rest = named(from.s).filter((d) => d.id !== from.d.id).map((d) => d.title);
  return [lead, gone, rest.length ? `В ту же аварию перейдёт и другое: ${rest.join(', ')}. Снимать это нужно отдельно.` : ''].filter(Boolean);
}
