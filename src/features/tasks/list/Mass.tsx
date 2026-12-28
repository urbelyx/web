import { useState } from 'react';
import { errorText } from '../../../api/errors';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import { plural } from '../format';
import { actions } from '../actions/run';
import { isOpen } from '../model';
import type { TasksState } from '../useTasks';

type Kind = 'assign' | 'transfer' | 'cancel';
const DONE: Record<Kind, string> = { assign: 'Назначено', transfer: 'Передано', cancel: 'Отменено' };

/** Каждая заявка — отдельный запрос со своей версией и ключом. Ядро проверяет каждую само. */
async function each(list: Task[], fn: (t: Task, key: string) => Promise<void>, step: (n: number) => void) {
  const bad: string[] = [];
  let ok = 0;
  for (const t of list) {
    try { await fn(t, crypto.randomUUID()); ok++; } catch (e) { bad.push(`№${t.number}: ${errorText(e)}`); }
    step(ok + bad.length);
  }
  return { ok, bad };
}

interface Props { st: TasksState; can: Can; picked: Task[]; onClear: () => void; onDone: (text: string) => void }

/** Действие сразу над несколькими отмеченными заявками. */
export function Mass({ st, can, picked, onClear, onDone }: Props) {
  const [kind, setKind] = useState<Kind | ''>('');
  const [who, setWho] = useState('');
  const [svc, setSvc] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  const [bad, setBad] = useState<string[]>([]);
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
    const r = await each(list, fn, setBusy);
    setBusy(null); setBad(r.bad);
    if (r.ok) onDone(`${DONE[kind]}: ${r.ok} ${plural(r.ok, 'заявка', 'заявки', 'заявок')}${r.bad.length ? `, не вышло ${r.bad.length}` : ''}`);
    if (!r.bad.length) { setKind(''); setReason(''); onClear(); }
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
