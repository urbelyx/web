import type { Signal } from '../../api/signals';
import { when } from '../tasks/format';
import { aboutAcceptance, dangerText, TARGET } from './texts';

/** Кто принял и кому сообщили. «Ушло на телефон» — это ещё не «принял». */
export function State({ s, now }: { s: Signal; now: number }) {
  if (s.acceptedBy) return <><b>{aboutAcceptance(s.kind) ? 'Проверит' : 'Принял'}: {s.acceptedBy.name}</b><small>{s.acceptedAt ? when(s.acceptedAt, now) : ''}{s.nextAt && s.state === 'accepted' ? `, проверка в ${when(s.nextAt, now)}` : ''}</small></>;
  if (s.state === 'ended') return <><b>Никто не принимал</b><small>закончился {s.endedAt ? when(s.endedAt, now) : ''}</small></>;
  return <><b className="need">{s.handover ? 'Передан, ждёт нового' : aboutAcceptance(s.kind) ? 'Ещё никто не проверяет' : 'Никто не принял'}</b><small>{s.nextAt ? `повторится или пойдёт выше в ${when(s.nextAt, now)}` : ''}</small></>;
}

export function Warnings({ s }: { s: Signal }) {
  if (s.state === 'ended') return null;
  const dangers = s.dangers ?? [];
  return <>
    {dangers.length > 0 && <small className="t-late">{dangers.length > 1 ? 'Опасности' : 'Опасность'}: {dangers.map((d) => dangerText(d)).join(', ')}</small>}
    {s.unreached && <small className="t-late">Все получатели недоступны, сигнал повторяется всем ответственным</small>}
    {!s.unreached && s.noDuty && <small className="gap">Дежурного диспетчера не было</small>}
  </>;
}

export function Recipients({ s, now }: { s: Signal; now: number }) {
  if (!s.recipients.length) return <p className="dim small">Пока никому не ушёл.</p>;
  return (
    <ul className="sigwho">
      {s.recipients.map((r) => <li key={r.personId}><span>{r.name}, {TARGET[r.reason]}</span><small>{when(r.notifiedAt, now)}{r.sentAt ? ', ушло на телефон' : ', только в панели и приложении'}</small></li>)}
    </ul>
  );
}
