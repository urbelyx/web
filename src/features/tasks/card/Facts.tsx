import { rub2 } from '../../../api/accounts';
import type { Task } from '../../../api/types';
import { atTime, duration, since, when } from '../format';
import { clarification, described, isActive, minutesLeft, OTHER_UNIT, RESOLUTION, sentBack, SOURCE, UP, type Names } from '../model';
import { waitLine } from '../wait';

// Телефон службы («Позвонить в ЖЭУ»).
const phoneOf = (t: Task): string => t.servicePhone ?? '';

// Кому отдали обращение. Телефон тот, что дали жителю тогда.
function Given({ h, now }: { h: NonNullable<Task['referral']>; now: number }) {
  const who = [h.partnerTitle, h.kind === 'contacts' ? h.phone : null, h.acceptedBy && `принял: ${h.acceptedBy}${h.acceptedAt ? `, ${when(h.acceptedAt, now)}` : ''}`].filter(Boolean).join(', ');
  return <><br /><span className="dim">{who}{h.byName ? '' : ' · ответил бот'}</span></>;
}

export function Facts({ t, names, now }: { t: Task; names: Names; now: number }) {
  const m = minutesLeft(t, now);
  const ext = t.externalDueAt ? when(t.externalDueAt, now) : null;
  const wt = names.workType(t.workTypeId) || t.workTypeTitle || '';
  const clar = clarification(t, wt);
  const unit = names.unitOfHouse(t.address.houseId);
  const open = isActive(t);
  return (
    <dl>
      <dt>Вид работ</dt><dd>{wt || <span className="gap">не выбран</span>}</dd>
      <dt>Уточнение</dt><dd>{clar ?? (described(t, wt) ? 'в описании' : open ? <span className="gap">нет — уточните {t.aiCreated ? 'в чате дома' : 'у жителя'}</span> : '—')}</dd>
      <dt>ЖЭУ дома</dt><dd>{unit === OTHER_UNIT ? 'другое ЖЭУ' : unit ?? <span className={open ? 'gap' : ''}>{t.address.houseId ? 'дом не в списке ЖЭУ (274 дома)' : 'дом не определён по адресу'}</span>}</dd>
      <dt>Служба</dt><dd>{names.service(t.serviceId, t.serviceName) || 'не выбрана'}{phoneOf(t) && <> · <a href={`tel:${phoneOf(t).replace(/[^\d+]/g, '')}`}>{phoneOf(t)}</a></>}</dd>
      <dt>Исполнитель</dt><dd>{names.person(t.assigneeId, t.assigneeName) || 'не назначен'}</dd>
      <dt>Срок</dt>
      <dd>
        {!isActive(t) ? when(t.dueAt, now) : m < 0 ? <span className="t-late">просрочена на {duration(m)}</span> : `осталось ${duration(m)}`}
        {t.escalationLevel > 0 && isActive(t) && <><br /><span className="dim">{UP[t.escalationLevel]}{t.escalatedAt ? ` ${atTime(t.escalatedAt, now)}` : ''}</span></>}
        {ext && <><br /><span className="dim">в СТЭК: {ext}</span></>}
      </dd>
      {t.wait && <><dt>Ожидание</dt><dd>{waitLine(t)}{t.wait.note && `: ${t.wait.note}`}<br /><span className="dim">{since(t.wait.since, now)}, {t.wait.by.name}</span></dd></>}
      {/* Сумму ядро отдаёт только тому, у кого право на долги; остальным хватает строки «Есть долг» в описании. */}
      {t.fieldWork?.debt != null && t.fieldWork.debt > 0 && <><dt>Долг при выдаче</dt><dd>{rub2(t.fieldWork.debt)}, месяцев: {t.fieldWork.months}</dd></>}
      {t.partnerWork && <><dt>Работу делает</dt><dd>{t.partnerWork.partnerTitle}{t.partnerWork.note && `: ${t.partnerWork.note}`}<br /><span className="dim">{since(t.partnerWork.at, now)}, принял: {t.partnerWork.acceptedBy}</span></dd></>}
      {t.resolution && t.resolution !== 'outage' && <><dt>Без выезда</dt><dd>{RESOLUTION[t.resolution] ?? 'другой результат'}{t.referral && <Given h={t.referral} now={now} />}</dd></>}
      {t.externalRoute && <><dt>В СТЭК передали</dt><dd>{t.externalRoute}</dd></>}
      {t.cancelReason && t.status === 'cancelled' && <><dt>Почему отменена</dt><dd>{t.cancelReason}</dd></>}
      {t.returnReason && !sentBack(t) && <><dt>Вернули</dt><dd>{t.returnReason}</dd></>}
      {t.transferReason && <><dt>Передали</dt><dd>{t.transferReason}</dd></>}
      {t.originalText && t.originalText !== t.description && <><dt>Исходный текст</dt><dd>{t.originalText}</dd></>}
      {t.originalTopic && t.originalTopic !== wt && <><dt>Тема сначала</dt><dd>{t.originalTopic}</dd></>}
      <dt>Источник</dt><dd>{t.aiCreated ? <>домовой чат MAX <span className="badge b-ai">Создано ИИ</span></> : SOURCE[t.source.kind]}{t.source.kind === 'call' && t.source.externalId ? `, № ${t.source.externalId.split(':').pop()}` : ''}</dd>
    </dl>
  );
}

// Запасной вид, если история из ядра недоступна: отметки времени из самой заявки.
export function Times({ t, names, now }: { t: Task; names: Names; now: number }) {
  const rows: [string, string][] = [[t.receivedAt, t.source.kind === 'call' ? 'Звонок в СТЭК' : t.source.kind === 'messenger' ? (t.aiCreated ? 'Создано ИИ по домовому чату' : 'Сообщение в MAX') : 'Создана вручную']];
  if (t.escalatedAt) rows.push([t.escalatedAt, UP[t.escalationLevel] ? `Не взяли вовремя, ${UP[t.escalationLevel]}` : 'Поднята']);
  if (t.startedAt) rows.push([t.startedAt, `Взята в работу${t.assigneeId ? `: ${names.person(t.assigneeId, t.assigneeName)}` : ''}`]);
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
