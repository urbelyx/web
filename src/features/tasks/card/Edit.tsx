import { useState } from 'react';
import { api } from '../../../api/client';
import type { HouseRef } from '../../../api/admin';
import type { Task } from '../../../api/types';
import { useRun } from '../actions/useRun';
import { House } from '../HousePick';

async function save(t: Task, key: string, body: { address?: Task['address']; description?: string | null }) {
  const r = await api.PATCH('/tasks/{taskId}', { params: { path: { taskId: t.id }, header: { 'Idempotency-Key': key } }, body: { ...body, expectedVersion: t.version } });
  if (r.error !== undefined) throw r.error;
}

/** Исправить адрес и описание. Службу при смене дома ядро меняет само, если заявку ещё никто не взял. */
export function Edit({ t, onDone, onBack, onStale }: { t: Task; onDone: (text: string) => void; onBack: () => void; onStale: () => void }) {
  const [house, setHouse] = useState<HouseRef | null>(t.address.houseId ? { id: t.address.houseId, addressText: t.address.text, active: true } : null);
  const [addr, setAddr] = useState(t.address.text);
  const [premise, setPremise] = useState(t.address.premise ?? '');
  const [entrance, setEntrance] = useState(t.address.entrance ?? '');
  const [text, setText] = useState(t.description ?? '');
  const r = useRun(onStale);
  const address = { text: addr.trim(), houseId: house?.id ?? null, premise: premise.trim() || null, entrance: entrance.trim() || null };
  const addrChanged = address.text !== t.address.text || address.houseId !== (t.address.houseId ?? null)
    || address.premise !== (t.address.premise ?? null) || address.entrance !== (t.address.entrance ?? null);
  const textChanged = text.trim() !== (t.description ?? '').trim();
  const ok = !!address.text && (addrChanged || textChanged);
  const go = () => r.run((k) => save(t, k, { ...(addrChanged ? { address } : {}), ...(textChanged ? { description: text.trim() || null } : {}) }),
    () => onDone(addrChanged && textChanged ? 'Адрес и описание исправлены' : addrChanged ? 'Адрес исправлен' : 'Описание исправлено'));
  return (
    <div className="form edit" role="group" aria-label="Исправить заявку">
      <label>Адрес</label>
      <House value={house} onPick={(h, x) => { setHouse(h); setAddr(x); }} />
      <div className="two">
        <label>Квартира<input value={premise} maxLength={50} onChange={(e) => setPremise(e.target.value)} /></label>
        <label>Подъезд<input value={entrance} maxLength={20} onChange={(e) => setEntrance(e.target.value)} /></label>
      </div>
      <label>Что случилось<textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></label>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main sm" disabled={!ok || r.busy} onClick={() => void go()}>Сохранить</button>
        <button className="btn sm" onClick={onBack}>Не исправлять</button>
      </div>
    </div>
  );
}
