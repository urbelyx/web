import { useEffect, useMemo, useState } from 'react';
import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import type { DutyShift, Person, Service } from '../../api/types';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';
import { Toast, useToast } from '../../ui/Toast';
import { AddShift } from './AddShift';
import { Calendar } from './Calendar';
import { byDay, DAY, dayStart, dayTitle, hm } from './shifts';
import { useRun } from '../tasks/actions/useRun';

async function loadBase() {
  const [services, people] = await Promise.all([admin.services(), admin.people().catch((): Person[] => [])]);
  // Диспетчерская (служба по умолчанию) тоже дежурит, ставим её последней: чаще правят смены участков.
  return { services: [...services].sort((a, b) => Number(a.isDefault) - Number(b.isDefault)), people };
}

// Смены выбранной службы за неделю; перечитываются при смене службы или недели и раз в минуту.
function useShifts(service: string, from: number) {
  const [state, setState] = useState<{ key: string; data: DutyShift[] | null; error: unknown; at: number }>(() => ({ key: '', data: null, error: null, at: Date.now() }));
  const [tick, setTick] = useState(0);
  const key = `${service}:${from}:${tick}`;
  useEffect(() => {
    if (!service) return;
    let live = true;
    admin.duty(service, new Date(from).toISOString(), new Date(from + 7 * DAY).toISOString())
      .then((data) => live && setState({ key, data, error: null, at: Date.now() }), (error: unknown) => live && setState((s) => ({ ...s, key, error })));
    const id = setTimeout(() => setTick((t) => t + 1), 60_000);
    return () => { live = false; clearTimeout(id); };
  }, [service, from, key]);
  const mine = state.key.startsWith(`${service}:${from}:`);
  return { data: mine ? state.data : null, error: mine ? state.error : null, at: state.at, reload: () => setTick((t) => t + 1) };
}

function Remove({ serviceId, shiftId, onDone }: { serviceId: string; shiftId: string; onDone: () => void }) {
  const r = useRun();
  return <button className="lnk" title={r.error || 'Убрать смену'} disabled={r.busy} onClick={() => void r.run(() => admin.removeShift(serviceId, shiftId), onDone)}>Убрать</button>;
}

/** Чем грозит день без смен. Предупреждаем только там, где заявки получает дежурный. */
function emptyDay(s: Service | undefined): string {
  if (s?.isDefault) return 'Никого. Дежурного диспетчера в этот день нет.';
  if (s?.deliveryMode === 'on_duty') return 'Никого. Новые заявки этой службы будут ждать в «Нужен человек».';
  if (s?.deliveryMode === 'via_master') return 'Никого. Заявки этой службы раздаёт мастер, смены для этого не нужны.';
  return s ? 'Никого. Исполнителя в этой службе назначают вручную, смены для этого не нужны.' : 'Никого.';
}

interface DaysProps { days: ReturnType<typeof byDay>; now: number; name: (id: string) => string; edit: boolean; service: string; empty: string; onChange: (t: string) => void }

function Days({ days, now, name, edit, service, empty, onChange: changed }: DaysProps) {
  return (
            <div className="days">
              {days.map(({ day, items }) => (
                <section key={day} className={day === dayStart(now) ? 'today' : ''}>
                  <h3>{dayTitle(day)}</h3>
                  {items.length ? items.map((s) => {
                    const on = Date.parse(s.startsAt) <= now && Date.parse(s.endsAt) > now;
                    return (
                      <div key={s.id} className={`shift ${on ? 'now' : ''}`}>
                        <span className="t">{hm(s.startsAt)}–{hm(s.endsAt)}</span><b>{name(s.personId)}</b>
                        {on && <span className="duty">на смене</span>}
                        {edit && <Remove serviceId={service} shiftId={s.id} onDone={() => changed('Смена убрана')} />}
                      </div>
                    );
                  }) : <div className="dim">{empty}</div>}
                </section>
              ))}
            </div>
  );
}

// «Дежурства»: кто на смене по службам на неделю вперёд. Править — с правом duty.manage (начальник участка).
export function DutyScreen({ can }: { can: Can }) {
  const base = useLoad(loadBase);
  const toast = useToast();
  const [svc, setSvc] = useState('');
  const [from, setFrom] = useState(() => dayStart(Date.now()));
  const all = svc === '*';
  const service = all ? '' : svc || base.data?.services[0]?.id || '';
  const shifts = useShifts(service, from);
  const name = (id: string) => base.data?.people.find((p) => p.id === id)?.name ?? 'сотрудник';
  const days = useMemo(() => byDay(shifts.data ?? [], from), [shifts.data, from]);
  const edit = can.in('duty.manage', service);
  const changed = (text: string) => { toast.say(text); shifts.reload(); };
  return (
    <div className="body">
      <div className="top">
        <select className="sel" aria-label="Служба" value={service} onChange={(e) => setSvc(e.target.value)}>
          {base.data?.services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          <option value="*">Все службы и отсутствия</option>
        </select>
        <div className="week">
          <button className="btn sm" onClick={() => setFrom(from - 7 * DAY)}>← Раньше</button>
          <button className="btn sm" onClick={() => setFrom(dayStart(Date.now()))}>Сегодня</button>
          <button className="btn sm" onClick={() => setFrom(from + 7 * DAY)}>Позже →</button>
        </div>
      </div>
      <div className="content">
        <div className="mainc">
          {(base.error ?? shifts.error) != null && <div className="err" role="alert"><span>{errorText(base.error ?? shifts.error)}</span></div>}
          {edit && service && base.data && <AddShift key={service} serviceId={service} people={base.data.people} from={from} onDone={() => changed('Смена добавлена')} />}
          <div className="box">
            <h1 className="h">Дежурства</h1>
            {all && base.data ? <Calendar key={from} services={base.data.services} people={base.data.people} from={from} />
              : <Days days={days} now={shifts.at} name={name} edit={edit} service={service} empty={emptyDay(base.data?.services.find((s) => s.id === service))} onChange={changed} />}
          </div>
        </div>
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
