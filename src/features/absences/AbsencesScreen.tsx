import { useState } from 'react';
import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import { KIND, staff, type Absence, type AbsenceKind } from '../../api/staff';
import type { Person } from '../../api/types';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';
import { Toast, useToast } from '../../ui/Toast';
import { useRun } from '../tasks/actions/useRun';
import { awayText, type Away } from '../away/away';
import { Handout } from '../away/Handout';
import { loadHeld } from '../away/load';

const DAY = 86_400_000;
const ymd = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dm = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
// Последний день отсутствия: конец — начало следующего дня, поэтому вычитаем миг.
const lastDay = (a: Absence) => dm(new Date(Date.parse(a.endsAt) - 1).toISOString());

async function load(): Promise<{ list: Absence[]; people: Person[] }> {
  const now = Date.now();
  const [list, people] = await Promise.all([staff.absences(new Date(now - DAY).toISOString(), new Date(now + 92 * DAY).toISOString()), admin.people().catch((): Person[] => [])]);
  return { list: list.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)), people: people.filter((p) => p.active) };
}

function Add({ people, onDone }: { people: Person[]; onDone: (who: Away, now: boolean) => void }) {
  const [who, setWho] = useState('');
  const [kind, setKind] = useState<AbsenceKind>('vacation');
  const [from, setFrom] = useState(() => ymd(Date.now()));
  const [to, setTo] = useState(() => ymd(Date.now()));
  const [note, setNote] = useState('');
  const r = useRun();
  const bad = to < from;
  const add = () => {
    const startsAt = new Date(`${from}T00:00`).toISOString();
    const endsAt = new Date(Date.parse(`${to}T00:00`) + DAY).toISOString();
    const person = { id: who, name: people.find((p) => p.id === who)?.name ?? '', why: awayText(kind, endsAt) };
    const now = Date.now();
    return r.run(() => staff.addAbsence({ personId: who, kind, startsAt, endsAt, ...(note.trim() && { note: note.trim() }) }),
      () => { setNote(''); onDone(person, Date.parse(startsAt) <= now && Date.parse(endsAt) > now); });
  };
  return (
    <section className="box pad" aria-label="Отметить отсутствие">
      <h2>Отметить отсутствие</h2>
      <div className="form inline">
        <label>Кто<select value={who} onChange={(e) => setWho(e.target.value)}><option value="">— выберите —</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Причина<select value={kind} onChange={(e) => setKind(e.target.value as AbsenceKind)}>{(Object.keys(KIND) as AbsenceKind[]).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</select></label>
        <label>С<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>По (включительно)<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label style={{ flex: 1 }}>Пояснение<input value={note} maxLength={200} placeholder="без диагнозов и личных подробностей" onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn main" disabled={!who || bad || r.busy} onClick={() => void add()}>Отметить</button>
      </div>
      {bad && <p className="t-late">«По» раньше, чем «С».</p>}
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      <p className="dim small">Пока сотрудник отсутствует, программа сама не отдаёт ему заявки и не считает его на смене. Вручную назначить можно. Заявки, которые уже за ним, раздайте другим: сами они не перейдут.</p>
    </section>
  );
}

function Remove({ a, onDone }: { a: Absence; onDone: () => void }) {
  const [sure, setSure] = useState(false);
  const r = useRun();
  if (!sure) return <button className="lnk" onClick={() => setSure(true)}>Убрать</button>;
  return <span className="ops">{r.error && <small className="t-late">{r.error} </small>}<button className="lnk" disabled={r.busy} onClick={() => void r.run(() => staff.removeAbsence(a.id), onDone)}>Да, убрать</button><button className="lnk" onClick={() => setSure(false)}>Нет</button></span>;
}

// «Отсутствия»: отпуск, больничный, командировка, отгул. Видно всем с services.view, отмечать — с duty.manage.
export function AbsencesScreen({ can }: { can: Can }) {
  const data = useLoad(load);
  const toast = useToast();
  const edit = can('duty.manage');
  const done = (t: string) => { toast.say(t); void data.reload(); };
  const now = data.at ?? 0;
  const gives = can('tasks.assign') && can('people.view');
  const [out, setOut] = useState<Away | null>(null);
  // Отметили на сегодня, а заявки за ним остались — сразу предлагаем раздать. Не узнали — говорим прямо, а не молчим.
  async function added(who: Away, today: boolean) {
    done('Отсутствие отмечено');
    if (!today || !gives) return;
    try {
      if ((await loadHeld(who.id)).some((t) => can.task('tasks.assign', t))) setOut(who);
      else toast.say('Отсутствие отмечено. Открытых заявок за сотрудником нет');
    } catch { toast.say('Отсутствие отмечено. Заявки сотрудника не загрузились, посмотрите в «Заявках»'); }
  }
  // Отмечать можно тех, с кем есть общая служба в охвате права; остальных только видно.
  const staffOf = (data.data?.people ?? []).filter((p) => can.org('duty.manage') || p.memberships.some((m) => can.in('duty.manage', m.serviceId)));
  return (
    <div className="body">
      <div className="content">
        <div className="mainc wide">
          {data.error != null && <div className="err" role="alert"><span>{errorText(data.error)}</span></div>}
          {edit && data.data && <Add people={staffOf} onDone={(w, today) => void added(w, today)} />}
          <div className="box">
            <h1 className="h">Отсутствия<span className="dim"> · ближайшие 3 месяца</span></h1>
            {data.data && !data.data.list.length && <p className="hint">Никто не отсутствует.</p>}
            <table>
              <tbody>
                {data.data?.list.map((a) => {
                  const on = Date.parse(a.startsAt) <= now && Date.parse(a.endsAt) > now;
                  return (
                    <tr key={a.id} className={on ? 'today' : ''}>
                      <td><b>{a.personName}</b>{a.note && <small>{a.note}</small>}</td>
                      <td style={{ width: 160 }}>{KIND[a.kind]}{on && <small className="duty">сейчас</small>}</td>
                      <td style={{ width: 240 }}>{dm(a.startsAt)} — {lastDay(a)}</td>
                      <td style={{ width: 170 }}>{on && gives && <button className="btn sm" onClick={() => setOut({ id: a.personId, name: a.personName, why: awayText(a.kind, a.endsAt) })}>Раздать заявки</button>}</td>
                      <td style={{ width: 160 }}>{staffOf.some((p) => p.id === a.personId) && <Remove a={a} onDone={() => done('Отсутствие убрано')} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        {out && <Handout key={out.id} who={out} can={can} onClose={() => setOut(null)} onDone={(text, left) => { toast.say(text); if (!left) setOut(null); }} />}
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
