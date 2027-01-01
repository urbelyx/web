import { useRef, useState } from 'react';
import { errorText, unsure } from '../../../api/errors';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import { plural } from '../format';
import { actions } from '../actions/run';
import { isOpen } from '../model';
import type { TasksState } from '../useTasks';

type Kind = 'assign' | 'transfer' | 'cancel';
const DONE: Record<Kind, string> = { assign: 'Назначено', transfer: 'Передано', cancel: 'Отменено' };

/** Ключи отправок без ответа: записались ли они, неизвестно. Повтор идёт с прежним ключом, и дважды ядро не запишет. */
type Keys = Map<string, string>;

/** Каждая заявка — отдельный запрос со своей версией и ключом. Ядро проверяет каждую само. what — действие и его данные. */
async function each(list: Task[], what: string, old: Keys, fn: (t: Task, key: string) => Promise<void>, step: (n: number) => void) {
  const bad: string[] = [];
  const done: string[] = [];
  for (const t of list) {
    const id = `${t.id}:${what}`;
    const was = old.get(id);
    const key = was ?? crypto.randomUUID();
    old.delete(id);
    try { await fn(t, key); done.push(t.id); } catch (e) {
      if (unsure(e, !!was)) old.set(id, key);
      bad.push(`№${t.number}: ${errorText(e)}`);
    }
    step(done.length + bad.length);
  }
  return { done, bad };
}

interface Props { st: TasksState; can: Can; picked: Task[]; onDrop: (ids: string[]) => void; onClear: () => void; onDone: (text: string) => void }

/** Действие сразу над несколькими отмеченными заявками. */
export function Mass({ st, can, picked, onDrop, onClear, onDone }: Props) {
  const [kind, setKind] = useState<Kind | ''>('');
  const [who, setWho] = useState('');
  const [svc, setSvc] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  const [bad, setBad] = useState<string[]>([]);
  const old = useRef<Keys>(new Map());
  const list = picked.filter(isOpen);
  // Сразу передаёт только диспетчер; начальник просит другую службу по одной заявке, из карточки.
  const targets = (st.dir.data?.services ?? []).filter((s) => can.org('tasks.handover') && !s.isDefault && list.some((t) => t.serviceId !== s.id));
  // Действие предлагаем, если оно доступно хотя бы для одной отмеченной; про остальные ядро ответит по каждой.
  const may = (right: string) => !list.length || list.some((t) => can.task(right, t));
  const ready = kind === 'assign' ? !!who : kind === 'transfer' ? !!svc && !!reason.trim() : kind === 'cancel' ? !!reason.trim() : false;
  async function go() {
    if (!kind) return;
    setBusy(0); setBad([]);
    const fn = kind === 'assign' ? (t: Task, k: string) => actions.assign(t, k, who)
      : kind === 'transfer' ? (t: Task, k: string) => actions.transfer(t, k, svc, reason.trim())
        : (t: Task, k: string) => actions.cancel(t, k, reason.trim());
    const r = await each(list, JSON.stringify([kind, who, svc, reason.trim()]), old.current, fn, setBusy);
    setBusy(null); setBad(r.bad);
    const n = r.done.length;
    if (n) onDone(`${DONE[kind]}: ${n} ${plural(n, 'заявка', 'заявки', 'заявок')}${r.bad.length ? `, не вышло ${r.bad.length}` : ''}`);
    if (!r.bad.length) { setKind(''); setReason(''); onClear(); } else onDrop(r.done); // сделанные второй раз не отправляем
  }
  return (
    <div className="mass" role="region" aria-label="Действие с отмеченными">
      <b>Отмечено {picked.length}{list.length < picked.length ? `, открытых ${list.length}` : ''}</b>
      <select aria-label="Что сделать с отмеченными" value={kind} onChange={(e) => setKind(e.target.value as Kind | '')}>
        <option value="">Что сделать…</option>{may('tasks.assign') && <option value="assign">Назначить</option>}
        {targets.length > 0 && <option value="transfer">Передать в службу</option>}{can('tasks.cancel') && may('tasks.cancel') && <option value="cancel">Отменить</option>}
      </select>
      {kind === 'assign' && <select aria-label="Кому" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Кому…</option>
        {st.dir.data?.people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
      {kind === 'transfer' && <select aria-label="В какую службу" value={svc} onChange={(e) => setSvc(e.target.value)}><option value="">В службу…</option>
        {targets.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>}
      {(kind === 'transfer' || kind === 'cancel') && <input aria-label="Причина" placeholder="Причина" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />}
      {kind && <button className="btn sm main" disabled={!ready || busy !== null || !list.length} onClick={() => void go()}>{busy !== null ? `${busy} из ${list.length}…` : 'Выполнить'}</button>}
      <button className="lnk" onClick={onClear}>Снять отметки</button>
      {bad.length > 0 && <div className="bad" role="alert">Не вышло:<ul>{bad.map((b) => <li key={b}>{b}</li>)}</ul></div>}
    </div>
  );
}
