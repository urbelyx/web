import type { DangerReport, SignalDanger } from '../../api/signals';
import type { Task } from '../../api/types';
import { flat, when } from '../tasks/format';
import { dangerText } from './texts';

const SAID: Record<DangerReport['source'], string> = {
  resident: 'житель написал', call: 'звонок', staff: 'сотрудник', report: 'отчёт работника', assistant: 'подсказка помощника', system: 'программа',
};
const short = (text: string) => (text.length > 140 ? `${text.slice(0, 140).trimEnd()}…` : text);

/** Одно обращение: чья заявка, откуда известно и что сказали. Текста нет — заявка сотруднику не видна. */
export function Report({ r, tasks, now }: { r: DangerReport; tasks: Task[]; now: number }) {
  const t = tasks.find((x) => x.id === r.taskId);
  const where = [t ? flat(t.address.premise) : '', r.place ?? 'место не названо'].filter((x, i, all) => x && all.indexOf(x) === i).join(', ');
  return <span className="rep"><b>№{r.taskNumber}</b> · {where}<small>{SAID[r.source]}, {when(r.firstAt, now)}{t ? `. «${short(t.description || t.title)}»` : ''}</small></span>;
}

/** Опасность со всеми обращениями о ней: по этому человек и решает, одна она или нет. */
export function Case({ d, tasks, now }: { d: SignalDanger; tasks: Task[]; now: number }) {
  return <span className="case"><b className="what">{dangerText(d)}</b>{d.reports.map((r) => <Report key={r.id} r={r} tasks={tasks} now={now} />)}</span>;
}
