import type { Task, TaskHistoryItem } from '../../../api/types';
import { when } from '../format';
import { sentBack } from '../model';

/** Что уже сделали по заявке и за что вернули — под словами жителя: принимать, доделывать и ехать после другой службы без этого нельзя. */
export function Result({ t }: { t: Task }) {
  const open = t.status !== 'closed' && t.status !== 'cancelled';
  if (!open || (!t.resultNote && !sentBack(t))) return null;
  return (
    <div className="result" role="note" aria-label="Что сделано">
      {sentBack(t) && <p><b className="t-late">Вернули</b>{t.returnReason}</p>}
      {t.resultNote && <p><b>{t.status === 'done' ? 'Что сделано' : 'Прошлый отчёт'}</b>{t.resultNote}</p>}
    </div>
  );
}

/** Организация закончила, а заявка снова выглядит новой: без этой строки не понять, что осталось только проверить. */
export function PartnerEnded({ t, items, now }: { t: Task; items: TaskHistoryItem[]; now: number }) {
  const last = items.filter((h) => h.action === 'partner_work' || h.action === 'partner_work_ended').at(-1);
  if (t.partnerWork || t.status !== 'new' || last?.action !== 'partner_work_ended' || last.reason !== 'finished') return null;
  return <div className="result" role="note" aria-label="Работа организации"><p><b>Другая организация закончила, {when(last.at, now)}</b>Проверьте результат: отдайте заявку исполнителю, он посмотрит и сдаст отчёт.</p></div>;
}
