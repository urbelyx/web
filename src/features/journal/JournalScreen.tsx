import { useEffect, useState } from 'react';
import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import { KIND, staff, type JournalItem, type JournalQuery } from '../../api/staff';
import type { Person, Service } from '../../api/types';
import { dm, hm, lastDay } from '../calendar/days';
import { useLoad } from '../../app/useLoad';

// Что записано в журнал — словами. Неизвестное действие показываем как есть, чтобы не терять записи.
const ACTION: Record<string, string> = {
  'tasks.created': 'Заявка создана', 'tasks.create': 'Заявка создана', 'tasks.assign': 'Заявка отдана', 'tasks.take': 'Взял себе',
  'tasks.start': 'Начал работу', 'tasks.complete': 'Выполнил', 'tasks.confirm': 'Подтвердил, закрыта', 'tasks.return': 'Вернул на доработку',
  'tasks.resolve': 'Закрыл без выезда', 'tasks.referral': 'Отдал другой организации', 'tasks.transfer': 'Передал в другую службу', 'tasks.cancel': 'Отменил', 'tasks.classify': 'Выбрал вид работ',
  'tasks.escalated': 'Не взяли вовремя, поднята', 'tasks.possible_emergency': 'Возможная авария', 'tasks.photo_added': 'Добавил фото', 'tasks.photo_removed': 'Убрал фото',
  'tasks.handover_requested': 'Попросил другую службу принять', 'tasks.handover_declined': 'Служба отказалась принять', 'tasks.handover_dispute': 'Служба не ответила в срок',
  'tasks.handover_withdrawn': 'Отозвал просьбу о передаче', 'tasks.handover_kept': 'Оставил у прежней службы', 'tasks.handover_closed': 'Просьба о передаче закрыта',
  'tasks.handover_emergency': 'Авария: диспетчеру сообщили о передаче', 'tasks.handover_worker': 'Исполнителю сообщили о передаче',
  'standins.created': 'Назначил замещение', 'standins.ended': 'Прекратил замещение', 'standins.order': 'Утвердил порядок замещения',
  'delegations.created': 'Дал полномочие', 'delegations.ended': 'Прекратил полномочие',
  'auth.login': 'Вошёл', 'auth.login_failed': 'Неудачный вход', 'auth.password_changed': 'Сменил пароль', 'auth.credentials_set': 'Выдан вход',
  'auth.test_session_issued': 'Выдан проверочный ключ входа', 'auth.agent_key_issued': 'Выдан ключ программы чтения СТЭК', 'auth.agent_key_revoked': 'Отозван ключ программы чтения СТЭК',
  'people.created': 'Добавлен сотрудник', 'people.updated': 'Изменён сотрудник', 'duty.created': 'Добавлена смена', 'duty.deleted': 'Убрана смена', 'duty.planned': 'Поставлены смены вперёд', 'duty.unplanned': 'Убраны будущие смены', 'duty.moved_away': 'Перевод: убраны смены в прежней службе',
  'absences.created': 'Отмечено отсутствие', 'absences.updated': 'Изменён срок отсутствия', 'absences.deleted': 'Убрано отсутствие', 'services.created': 'Добавлена служба', 'services.updated': 'Изменена служба',
  'settings.updated': 'Изменены правила', 'ai.budget_changed': 'Изменён расход ИИ', 'ai.warned': 'Предупреждение о расходе ИИ', 'reference.saved': 'Изменена справка бота', 'notices.created': 'Черновик оповещения',
  'tasks.outage_check': 'Связал с другим отключением', 'tasks.outage_off': 'Связь с отключением снята',
  'tasks.outage_link': 'Связал с отключением', 'tasks.outage_repair': 'Направил на ремонт',
  'outages.registered': 'Зарегистрировал отключение', 'outages.updated': 'Исправил отключение', 'outages.places_added': 'Дополнил отключение', 'outages.confirmed': 'Подтвердил отключение',
  'outages.terms': 'Изменил сроки отключения', 'outages.restored': 'Отметил восстановление части', 'outages.finished': 'Завершил отключение', 'outages.cancelled': 'Отменил отключение',
  'outages.overdue': 'Срок отключения прошёл', 'outages.tasks_linked': 'Связал обращения с отключением',
  'houses.owner': 'Решено, чей дом', 'partners.created': 'Добавлена организация', 'partners.updated': 'Изменена организация',
  'agreements.created': 'Записана договорённость', 'agreements.ended': 'Закончена договорённость',
  'houses.services': 'Изменены участки домов', 'integration.topic_codes': 'Изменены темы СТЭК', 'integration.route_codes': 'Изменены адресаты СТЭК',
  'integration.topic_hints': 'Изменены сокращения', 'integration.topic_hints_timeout': 'Расшифровка сокращений не уложилась во время',
  'integration.calls_rejected': 'Звонки СТЭК не приняты',
  'channel.close': 'Прочитал сообщение жителя, которое не разобрала программа', 'tasks.resident_message': 'Сообщение жителя',
};
const SECTION: [string, string][] = [['tasks', 'Заявки'], ['auth', 'Вход'], ['people', 'Сотрудники'], ['duty', 'Дежурства'], ['standins', 'Замещения'], ['absences', 'Отсутствия'],
  ['services', 'Службы'], ['outages', 'Отключения'], ['integration', 'Звонки СТЭК'], ['settings', 'Правила']];
const UP = ['', 'к мастеру', 'к начальнику', 'к директору'];

const lastOf = (iso: unknown) => dm(lastDay(String(iso)));

// Подробности — только безопасные поля: без телефонов, текстов и ключей.
function detail(i: JournalItem, service: (id: string) => string | undefined, person: (id: string) => string | undefined): string {
  const d = (i.details ?? {}) as Record<string, unknown>;
  const out: string[] = [];
  // Кого касается запись: смены и отсутствия хранят его в подробностях, остальное о людях — в самой записи.
  const who = person(String(d.personId ?? (i.objectType === 'person' ? i.objectId : '')));
  if (who) out.push(who);
  if (i.objectType === 'duty_shift' && typeof d.startsAt === 'string') out.push(`${dm(d.startsAt)} ${hm(d.startsAt)}–${hm(String(d.endsAt))}`);
  if (typeof d.kind === 'string' && d.kind in KIND) out.push(KIND[d.kind as keyof typeof KIND]);
  if (i.action === 'absences.updated') out.push(`было по ${lastOf(d.from)}, стало по ${lastOf(d.to)}`);
  if (typeof d.count === 'number' && typeof d.from === 'string') out.push(`смен: ${d.count}, ${dm(d.from)} — ${dm(String(d.to))}`);
  if (Array.isArray(d.deputyIn)) out.push(`как заместитель начальника: ${d.deputyIn.map((id) => service(String(id)) ?? 'служба').join(', ')}`);
  if (typeof d.level === 'number' && UP[d.level]) out.push(UP[d.level]!);
  if (typeof d.reason === 'string') out.push(d.reason);
  if (typeof d.items === 'number') out.push(`строк: ${d.items}`);
  if (Array.isArray(d.externalIds)) out.push(`номера в СТЭК: ${d.externalIds.join(', ')}`);
  if (typeof d.client === 'string') out.push(d.client === 'web' ? 'панель' : d.client === 'android' ? 'приложение' : d.client);
  return out.join(' · ');
}

const when = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const dayIso = (ymd: string, end = false) => (ymd ? new Date(Date.parse(`${ymd}T00:00`) + (end ? 86_400_000 : 0)).toISOString() : undefined);

function useJournal(q: JournalQuery) {
  const [items, setItems] = useState<JournalItem[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const key = JSON.stringify(q);
  useEffect(() => {
    let live = true;
    staff.journal(JSON.parse(key) as JournalQuery).then((p) => { if (live) { setItems(p.items); setNext(p.nextCursor ?? null); setError(null); } }, (e: unknown) => { if (live) setError(e); });
    return () => { live = false; };
  }, [key]);
  const more = async () => {
    if (!next) return;
    try { const p = await staff.journal({ ...q, cursor: next }); setItems((x) => [...(x ?? []), ...p.items]); setNext(p.nextCursor ?? null); } catch (e) { setError(e); }
  };
  return { items, next, error, more };
}

// «Журнал»: кто что сделал. Только чтение; новые записи сверху.
export function JournalScreen() {
  const people = useLoad(() => admin.people().catch((): Person[] => []));
  const services = useLoad(() => admin.services().catch((): Service[] => []));
  const inService = (id: string) => services.data?.find((s) => s.id === id)?.title;
  const named = (id: string) => people.data?.find((p) => p.id === id)?.name;
  const [actor, setActor] = useState('');
  const [section, setSection] = useState('');
  const [num, setNum] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const n = Number(num.replace(/\D/g, ''));
  const j = useJournal({ actorId: actor || undefined, action: section || undefined, taskNumber: n > 0 ? n : undefined, from: dayIso(from), to: dayIso(to, true) });
  return (
    <div className="body">
      <div className="content">
        <div className="mainc wide">
          {j.error != null && <div className="err" role="alert"><span>{errorText(j.error)}</span></div>}
          <div className="box">
            <div className="filters">
              <select aria-label="Кто" className={actor ? 'set' : ''} value={actor} onChange={(e) => setActor(e.target.value)}><option value="">Все сотрудники</option>{people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              <select aria-label="Раздел" className={section ? 'set' : ''} value={section} onChange={(e) => setSection(e.target.value)}><option value="">Все разделы</option>{SECTION.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
              <input className="fin" aria-label="Номер заявки" placeholder="№ заявки" inputMode="numeric" value={num} onChange={(e) => setNum(e.target.value)} />
              <label className="fdate">с <input type="date" aria-label="С даты" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
              <label className="fdate">по <input type="date" aria-label="По дату" value={to} onChange={(e) => setTo(e.target.value)} /></label>
            </div>
            <table>
              <thead><tr><th style={{ width: 130 }}>Когда</th><th style={{ width: 220 }}>Кто</th><th>Что</th><th style={{ width: 110 }}>Заявка</th></tr></thead>
              <tbody>
                {j.items?.map((i) => (
                  <tr key={i.id}>
                    <td>{when(i.at)}</td>
                    <td>{i.actorName ?? <span className="dim">программа</span>}</td>
                    <td><b className="wt">{ACTION[i.action] ?? i.action}</b>{detail(i, inService, named) && <small>{detail(i, inService, named)}</small>}</td>
                    <td>{i.taskNumber ? `№${i.taskNumber}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {j.items && !j.items.length && <p className="hint">Записей нет.</p>}
            {!j.items && !j.error && <p className="hint">Загружается…</p>}
            {j.next && <div className="addrow"><button className="btn sm" onClick={() => void j.more()}>Показать ещё</button></div>}
          </div>
        </div>
      </div>
    </div>
  );
}
