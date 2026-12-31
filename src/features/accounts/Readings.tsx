import { useState } from 'react';
import { day } from '../../api/accounts';
import { errorText } from '../../api/errors';
import { readingsApi, type ReadingsExport, type SubmissionStatus } from '../../api/readings';
import { useLoad } from '../../app/useLoad';
import { useRun } from '../tasks/actions/useRun';
import { flat } from '../tasks/format';

const PROBLEM: Record<string, string> = {
  no_previous: 'нет прошлого показания', jump: 'расход намного больше обычного', less_than_previous: 'меньше прошлого',
  too_long: 'цифр больше разрядности', verification_overdue: 'прошёл срок поверки', inactive: 'счётчик не действует',
  multi_tariff: 'многотарифный', by_staff: 'отказал сотрудник',
};
const TABS: [SubmissionStatus, string][] = [['review', 'На проверке'], ['accepted', 'Готовы к файлу'], ['exported', 'В файле'], ['rejected', 'Не приняты']];
const FILE: Record<ReadingsExport['status'], string> = { built: 'ждёт проверки', checked: 'проверен и загружен', discarded: 'отброшен' };
const num = (v: string | null) => (v ? v.replace('.', ',') : '—');

function Files({ onChange }: { onChange: () => void }) {
  const list = useLoad(() => readingsApi.exports());
  const r = useRun();
  const [note, setNote] = useState('');
  const done = () => { setNote(''); void list.reload(); onChange(); };
  const pending = list.data?.items.find((e) => e.status === 'built');
  return (
    <div className="box">
      <div className="boxhead"><b>Файлы показаний</b>
        <button className="btn sm main" disabled={r.busy || Boolean(pending)} onClick={() => void r.run(() => readingsApi.build().then(() => undefined), done)}>Собрать файл</button></div>
      <p className="dim">Файл для «Обмена с Android» учётной системы. Сами мы туда не пишем: скачайте, проверьте на копии базы и отметьте результат. Пока файл не отмечен, новый не собрать.</p>
      {(list.error != null || r.error) && <div className="err" role="alert">{r.error || errorText(list.error)}</div>}
      {pending && <div className="row2">
        <input aria-label="Что показала проверка" placeholder="Что показала проверка (необязательно)" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        <button className="btn sm main" disabled={r.busy} onClick={() => void r.run(() => readingsApi.mark(pending.id, 'checked', note).then(() => undefined), done)}>Проверен и загружен</button>
        <button className="btn sm" disabled={r.busy} onClick={() => void r.run(() => readingsApi.mark(pending.id, 'discard', note).then(() => undefined), done)}>Отбросить</button></div>}
      <table>
        <thead><tr><th>Файл</th><th style={{ width: 90 }}>Приборов</th><th style={{ width: 190 }}>Состояние</th><th style={{ width: 110 }}>Собран</th><th style={{ width: 110 }} /></tr></thead>
        <tbody>{!list.data ? <tr><td colSpan={5}><div className="empty">Загрузка…</div></td></tr>
          : !list.data.items.length ? <tr><td colSpan={5}><div className="empty"><b>Файлов ещё не было</b></div></td></tr>
            : list.data.items.map((e) => (
              <tr key={e.id}><td><b>{e.fileName}</b>{e.note && <small>{e.note}</small>}</td><td className="num">{e.rows}</td>
                <td>{FILE[e.status]}{e.decidedByName && <small>{e.decidedByName}</small>}</td><td className="num">{day(e.createdAt)}</td>
                <td><button className="btn sm" disabled={r.busy} onClick={() => void r.run(() => readingsApi.download(e), () => void list.reload())}>Скачать</button></td></tr>))}</tbody>
      </table>
    </div>
  );
}

// Показания жителей из бота: необычные решает сотрудник, принятые уходят в файл, который сотрудник проверяет сам.
export function Readings({ onOpen }: { onOpen: (accountId: string) => void }) {
  const [tab, setTab] = useState<SubmissionStatus>('review');
  const list = useLoad(() => readingsApi.list(tab));
  const r = useRun();
  const act = (id: string, a: 'accept' | 'reject') => r.run(() => readingsApi.decide(id, a).then(() => undefined), () => void list.reload());
  return <>
    <Files onChange={() => void list.reload()} />
    <div className="box">
      <div className="tabs" role="tablist" aria-label="Показания">
        {TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}
      </div>
      {(list.error != null || r.error) && <div className="err" role="alert">{r.error || errorText(list.error)}</div>}
      <table>
        <thead><tr><th>Адрес</th><th style={{ width: 150 }}>Показание</th><th style={{ width: 140 }}>Причина</th><th style={{ width: 150 }} /></tr></thead>
        <tbody>{!list.data ? <tr><td colSpan={4}><div className="empty">Загрузка…</div></td></tr>
          : !list.data.items.length ? <tr><td colSpan={4}><div className="empty"><b>Пусто</b></div></td></tr>
            : list.data.items.map((s) => (
              <tr key={s.id}>
                <td><button className="lnk" style={{ textAlign: 'left', whiteSpace: 'normal', padding: 0 }} onClick={() => onOpen(s.accountId)}>{s.address}{s.premise ? `, ${flat(s.premise)}` : ''}</button><small style={{ whiteSpace: 'normal' }}>счёт {s.accountNumber} · {day(s.createdAt)}</small></td>
                <td><b>{num(s.value)}</b><small title={s.serialNumber ?? undefined}>{s.service}{s.serialNumber && ` №${s.serialNumber}`}</small>
                  <small>{s.previousValue ? `было ${num(s.previousValue)}` : 'прошлого нет'}</small>{s.previousReadOn && <small>{day(s.previousReadOn)}</small>}</td>
                <td>{s.problem ? PROBLEM[s.problem] : '—'}</td>
                <td>{(s.status === 'review' || s.status === 'accepted') && <span className="row2">
                  {s.status === 'review' && <button className="btn sm main" disabled={r.busy} onClick={() => void act(s.id, 'accept')}>Принять</button>}
                  <button className="btn sm" disabled={r.busy} onClick={() => void act(s.id, 'reject')}>Не принимать</button></span>}</td>
              </tr>))}</tbody>
      </table>
    </div>
  </>;
}
