import { useEffect, useState } from 'react';
import { loadHistory } from '../../../api/load';
import type { Task, TaskHistoryItem } from '../../../api/types';
import { when } from '../format';
import { declinedText } from '../dispatch';
import { reasonText, UP, type Names } from '../model';
import { WAIT_ENDED, waitText } from '../wait';
import { Times } from './Facts';

const PARTNER_END: Record<string, string> = { finished: 'закончила', refused: 'отказалась', silent: 'не отвечает' };

const ACTION: Record<string, string> = {
  created: 'Создана', assign: 'Отдана', take: 'Взята себе', start: 'Начата работа', complete: 'Выполнена',
  confirm: 'Подтверждена, закрыта', return: 'Возвращена на доработку', resolve: 'Закрыта без выезда', referral: 'Отдана другой организации',
  transfer: 'Передана в другую службу', cancel: 'Отменена', classify: 'Выбран вид работ', escalate: 'Не взяли вовремя',
  emergency: 'Возможная авария: много обращений по дому', note: 'Запись о ходе работы',
  photo_added: 'Добавлено фото', photo_removed: 'Убрано фото', ai_suggested: 'Подсказка помощника', ai_decided: 'Решение по подсказке',
  triage: 'Взята на разбор', triage_release: 'Возвращена с разбора', signal_accepted: 'Сигнал принят', signal_released: 'Сигнал передан дальше',
  signal_handover: 'Сигнал передан со сменой', emergency_confirmed: 'Авария подтверждена', emergency_dismissed: 'Пометка аварии снята', emergency_resolved: 'Авария устранена',
  emergency_joined: 'Присоединена к известной аварии',
  danger_resolved: 'Одна из опасностей устранена', danger_dismissed: 'Одна из опасностей не подтвердилась',
  dangers_merged: 'Опасности объединены в одну', danger_split: 'Опасность разделена на две',
  handover_request: 'Просьба передать', handover_decline: 'Служба отказалась', handover_dispute: 'Нет ответа в срок, решает диспетчер',
  handover_withdraw: 'Просьба о передаче отозвана', handover_keep: 'Диспетчер оставил у прежней службы', handover_close: 'Просьба о передаче закрыта вместе с заявкой',
  edit: 'Исправлено', resident_reply: 'Ответ жителю', resident_message: 'Сообщение жителя', resident_rated: 'Житель оценил работу',
  outage_check: 'Похожа на отключение, ждёт проверки', outage_off: 'Связь с отключением снята',
  outage_link: 'Связана с отключением, закрыта', outage_repair: 'Направлена на ремонт',
  complexity: 'Поправлена сложность', offer_note: 'Изменены слова для работника',
  report_received: 'Пришёл отчёт работника', report_held: 'Отчёт сохранён, ждёт решения', report_confirmed: 'Работник подтвердил отчёт',
  report_other_work: 'Работник сделал другое', report_moved: 'Отчёт передан вместе с заявкой', report_opinion: 'Заключение по отчёту',
  report_taken: 'Отчёт взяли на разбор', report_accepted: 'Отчёт принят', report_rejected: 'Отчёт не принят', report_recheck: 'Назначена повторная проверка', report_replaced: 'Отчёт заменён исправленным',
};

// Ход подбора: кому предложили, кто отказался, чего ждём.
function dispatchLine(h: TaskHistoryItem, now: number): string | null {
  const who = h.people?.join(', ') ?? '';
  switch (h.action) {
    case 'offered': return `Предложена: ${who}`;
    case 'offer_declined': return `Отказ: ${who}, ${declinedText(h.reason)}`;
    case 'offers_closed': return `Предложение отозвано: ${who}`;
    case 'dispatch_waiting': return `Ожидает начала смены${h.until ? `, ${when(h.until, now)}` : ''}`;
    case 'dispatch_alerted': return `Сообщили ответственным: ${reasonText(h.reason).toLowerCase()}`;
    default: return null;
  }
}

// В этих записях важно, о какой службе речь.
const SERVICE = new Set(['transfer', 'classify', 'handover_request', 'handover_decline']);

function text(h: TaskHistoryItem, now: number): string {
  const line = dispatchLine(h, now);
  if (line) return line;
  if (h.action === 'wait') return `Отложена: ${waitText(h.reason, h.waitUntil)}`;
  if (h.action === 'wait_ended') return WAIT_ENDED[h.reason ?? ''] ?? 'Больше не ждёт';
  if (h.action === 'split') return `Отделена вторая заявка${h.reason ? `: ${h.reason}` : ''}`;
  if (h.action === 'partner_work') return `Работу отдали: ${h.reason ?? 'другая организация'}`;
  if (h.action === 'partner_work_ended') return `Другая организация ${PARTNER_END[h.reason ?? ''] ?? 'больше не работает'}`;
  if (h.action === 'escalate') return h.level && UP[h.level] ? `Не взяли вовремя, ${UP[h.level]}` : ACTION.escalate!;
  if (h.action === 'edit' && h.changes?.length) {
    const parts = h.changes.map((c) => (c.field === 'description' ? 'описание' : c.from && c.to ? `адрес: ${c.from} → ${c.to}` : 'адрес'));
    return `Исправлено ${parts.join(', ')}${h.serviceName ? `; служба: ${h.serviceName}` : ''}`;
  }
  const base = ACTION[h.action] ?? h.action;
  const to = SERVICE.has(h.action) ? h.serviceName : h.action === 'assign' || h.action === 'take' ? h.assigneeName : null;
  return [to ? `${base}: ${to}` : base, h.reason].filter(Boolean).join('. ');
}

// История из ядра. Если ядро её не отдало — отметки времени из самой заявки.
export function History({ t, names, now, onItems }: { t: Task; names: Names; now: number; onItems?: (items: TaskHistoryItem[]) => void }) {
  const [items, setItems] = useState<TaskHistoryItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    loadHistory(t.id).then((x) => { if (live) { setItems(x); onItems?.(x); } }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [t.id, t.version, onItems]);
  if (failed) return <Times t={t} names={names} now={now} />;
  return (
    <div className="hist">
      <h3>История</h3>
      {!items ? <div className="dim">Загружается…</div> : items.map((h, i) => (
        <div key={i}><span>{when(h.at, now)}</span><span>{text(h, now)} <span className="who">· {h.actorName ?? 'программа'}</span></span></div>
      ))}
      {t.resultNote && <div><span /><span>Отчёт: {t.resultNote}</span></div>}
    </div>
  );
}
