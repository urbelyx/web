import type { Task } from '../../../api/types';
import { dispatchBadge, dispatchText } from '../dispatch';
import { duration, flat, when } from '../format';
import { clarification, described, gaps, isActive, isEmergency, minutesLeft, needsPerson, reasonText, RESOLUTION, sameHouse, sentBack, SOURCE, spoken, STATUS, UP, UP_SHORT, type Names } from '../model';
import { waitLine } from '../wait';

export function StateBadge({ t }: { t: Task }) {
  if (isEmergency(t)) return <span className="badge b-emg">{t.emergencyConfirmed ? 'Авария' : 'Возможная авария'}</span>;
  if (needsPerson(t)) return <span className="badge b-need">{reasonText(t.attentionReason)}</span>;
  if (t.status === 'closed' && t.resolution === 'outage') return <span className="badge b-closed">Отключение</span>;
  if (t.status === 'closed' && t.referral) return <span className="badge b-closed">{RESOLUTION[t.resolution ?? ''] ?? 'Закрыта'}</span>;
  const offer = dispatchBadge(t);
  if (offer) return <span className="badge b-asg">{offer}</span>;
  const [text, cls] = STATUS[t.status];
  return <span className={`badge ${cls}`}>{text}</span>;
}

export function Left({ t, now }: { t: Task; now: number }) {
  if (!isActive(t)) return <span className="dim">—</span>;
  const m = minutesLeft(t, now);
  const up = t.escalationLevel ? <span className="up" title={UP[t.escalationLevel]}>{UP_SHORT[t.escalationLevel]}</span> : null;
  if (m < 0) return <><span className="t-late">−{duration(m)}</span>{up}</>;
  return <><span className={m < 60 ? 't-soon' : ''}>{duration(m)}</span>{up}</>;
}

// В строке — улица и дом (последние две части адреса), чтобы номер дома не обрезался. Полный адрес — в подсказке и карточке.
export function shortAddress(text: string): string {
  const parts = text.split(',').map((x) => x.trim()).filter(Boolean);
  return parts.length > 2 ? parts.slice(-2).join(', ') : text;
}

interface Props { t: Task; all: Task[]; names: Names; now: number; on: boolean; onPick: (id: string) => void; check?: { on: boolean; toggle: () => void } }

export function Row({ t, all, names, now, on, onPick, check }: Props) {
  const unit = names.unitOfHouse(t.address.houseId);
  const svc = names.service(t.serviceId, t.serviceName);
  const who = names.person(t.assigneeId, t.assigneeName);
  const wt = names.workType(t.workTypeId) || t.workTypeTitle || '';
  const clar = clarification(t, wt) ?? described(t, wt);
  const gap = gaps(t, names);
  const n = sameHouse(t, all);
  const full = [t.address.text, flat(t.address.premise)].filter(Boolean).join(', ');
  const addr = [shortAddress(t.address.text), flat(t.address.premise)].filter(Boolean).join(', ');
  return (
    <tr tabIndex={-1} data-id={t.id} className={`${on ? 'on' : ''} ${isEmergency(t) ? 'emg' : ''}`} onClick={() => onPick(t.id)}>
      {check && <td className="pick" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Отметить №${t.number}`} checked={check.on} onChange={check.toggle} /></td>}
      <td className="hide" style={{ width: 124 }} title={SOURCE[t.source.kind]}><b>{when(t.receivedAt, now)}</b><small>№{t.number}</small></td>
      <td><b title={full}>{addr}</b><small>{unit ? `дом ${unit}` : <span className={gap.includes('unit') ? 'gap' : ''}>дом не за ЖЭУ</span>}{n ? ` · ещё ${n} по дому` : ''}</small></td>
      <td title={t.description ? `${t.source.kind === 'call' ? 'Текст оператора: ' : ''}${t.description}` : t.title}>
        {wt ? <b className="wt">{wt}{clar && <span className="clar">: {clar}</span>}</b> : <b className={spoken(t) ? 'wt' : 'need'}>{spoken(t) || 'Нужно выбрать вид работ'}</b>}
        <small>{!wt && spoken(t) && <><span className="gap">выберите вид работ</span>{' · '}</>}{t.aiCreated && <span className="badge b-ai">Создано ИИ</span>}{gap.includes('clar') && <><span className="gap">без уточнения</span>{' · '}</>}<span className="svc">{svc}</span>{` · ${who || (t.status === 'new' ? dispatchText(t.dispatch, now) || 'не назначен' : '—')}`}</small>
      </td>
      <td style={{ width: 132 }}><Left t={t} now={now} /></td>
      <td style={{ width: 200 }}><StateBadge t={t} />{t.wait && <small>{waitLine(t)}</small>}{t.partnerWork && <small>работает {t.partnerWork.partnerTitle}</small>}{t.triage && needsPerson(t) && <small>разбирает {t.triage.by.name}</small>}{sentBack(t) && <small className="need" title={t.returnReason ?? ''}>вернули: {t.returnReason}</small>}{t.residentWaiting && <small className="need">житель написал</small>}{t.handover && <small className="need">{t.handover.state === 'dispute' ? 'спор о службе' : `просим: ${t.handover.toServiceName}`}</small>}</td>
    </tr>
  );
}
