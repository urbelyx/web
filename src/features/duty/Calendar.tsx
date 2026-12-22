import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import { KIND, staff, type Absence } from '../../api/staff';
import type { DutyShift, Person, Service } from '../../api/types';
import { useLoad } from '../../app/useLoad';
import { DAY, dayStart, hm } from './shifts';

type Shift = DutyShift & { serviceTitle: string };
interface Week { shifts: Shift[]; away: Absence[] }

async function loadWeek(services: Service[], from: number): Promise<Week> {
  const a = new Date(from).toISOString();
  const b = new Date(from + 7 * DAY).toISOString();
  const [lists, away] = await Promise.all([
    Promise.all(services.map((s) => admin.duty(s.id, a, b).then((l) => l.map((x) => ({ ...x, serviceTitle: s.title }))))),
    staff.absences(a, b),
  ]);
  return { shifts: lists.flat(), away };
}

const overlaps = (s: { startsAt: string; endsAt: string }, day: number) => Date.parse(s.startsAt) < day + DAY && Date.parse(s.endsAt) > day;
const head = (t: number) => new Date(t).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'numeric' });

interface Props { services: Service[]; people: Person[]; from: number }

/** Общий календарь недели: у кого смена в какой службе, кто в отпуске или на больничном. Только смотреть. */
export function Calendar({ services, people, from }: Props) {
  // Неделя меняется — компонент пересоздаётся (key), загрузка начинается заново.
  const week = useLoad(() => loadWeek(services, from), 60_000);
  const days = Array.from({ length: 7 }, (_, i) => from + i * DAY);
  const today = dayStart(week.at ?? from);
  const w = week.data;
  const who = people.filter((p) => w?.shifts.some((s) => s.personId === p.id) || w?.away.some((x) => x.personId === p.id));
  if (week.error != null) return <div className="err" role="alert"><span>{errorText(week.error)}</span></div>;
  if (!w) return <p className="dim pad">Загружаю…</p>;
  if (!who.length) return <p className="dim pad">На этой неделе смен и отсутствий нет.</p>;
  return (
    <table className="cal">
      <thead><tr><th>Сотрудник</th>{days.map((d) => <th key={d} className={d === today ? 'today' : ''}>{head(d)}</th>)}</tr></thead>
      <tbody>
        {who.map((p) => (
          <tr key={p.id}>
            <td><b>{p.name}</b></td>
            {days.map((d) => {
              const off = w.away.find((x) => x.personId === p.id && overlaps(x, d));
              const sh = w.shifts.filter((s) => s.personId === p.id && overlaps(s, d));
              return (
                <td key={d} className={d === today ? 'today' : ''}>
                  {off && <span className="away">{KIND[off.kind]}</span>}
                  {sh.map((s) => <span key={s.id} className="sh">{hm(s.startsAt)}–{hm(s.endsAt)}<small>{s.serviceTitle}</small></span>)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
