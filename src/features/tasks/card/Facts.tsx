import type { Task } from '../../../api/types';
import { duration, when } from '../format';
import { isActive, minutesLeft, SOURCE, UP, type Names } from '../model';

export function Facts({ t, names, now }: { t: Task; names: Names; now: number }) {
  const m = minutesLeft(t, now);
  const ext = t.externalDueAt ? when(t.externalDueAt, now) : null;
  return (
    <dl>
      <dt>Что сделать</dt><dd>{names.workType(t.workTypeId) || 'не выбрано'}</dd>
      <dt>ЖЭУ дома</dt><dd>{names.unitOfHouse(t.address.houseId) ?? (t.address.houseId ? 'дом не в списке ЖЭУ' : 'дом не определён')}</dd>
      <dt>Служба</dt><dd>{names.service(t.serviceId) || 'не выбрана'}</dd>
      <dt>Исполнитель</dt><dd>{names.person(t.assigneeId) || 'не назначен'}</dd>
      <dt>Срок</dt>
      <dd>
        {!isActive(t) ? when(t.dueAt, now) : m < 0 ? <span className="t-late">просрочена на {duration(m)}</span> : `осталось ${duration(m)}`}
        {t.escalationLevel > 0 && isActive(t) && <><br /><span className="dim">{UP[t.escalationLevel]}{t.escalatedAt ? ` в ${when(t.escalatedAt, now)}` : ''}</span></>}
        {ext && <><br /><span className="dim">в СТЭК: {ext}</span></>}
      </dd>
      <dt>Источник</dt><dd>{SOURCE[t.source.kind]}{t.source.externalId ? `, № ${t.source.externalId}` : ''}</dd>
    </dl>
  );
}

// Пока в договоре нет истории заявки, показываем отметки времени из самой заявки.
export function Times({ t, names, now }: { t: Task; names: Names; now: number }) {
  const rows: [string, string][] = [[t.receivedAt, t.source.kind === 'call' ? 'Звонок в СТЭК' : t.source.kind === 'messenger' ? 'Сообщение в MAX' : 'Создана вручную']];
  if (t.escalatedAt) rows.push([t.escalatedAt, UP[t.escalationLevel] ? `Не взяли вовремя, ${UP[t.escalationLevel]}` : 'Поднята']);
  if (t.startedAt) rows.push([t.startedAt, `Взята в работу${t.assigneeId ? `: ${names.person(t.assigneeId)}` : ''}`]);
  if (t.closedAt) rows.push([t.closedAt, t.status === 'cancelled' ? 'Отменена' : 'Закрыта']);
  rows.sort((a, b) => Date.parse(a[0]) - Date.parse(b[0]));
  return (
    <div className="hist">
      <h3>Отметки времени</h3>
      {rows.map(([at, text]) => <div key={at + text}><span>{when(at, now)}</span><span>{text}</span></div>)}
      {t.resultNote && <div><span /><span>Отчёт: {t.resultNote}</span></div>}
    </div>
  );
}
