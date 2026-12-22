import { useState } from 'react';
import { houses, type HouseRef } from '../../api/admin';
import { errorText } from '../../api/errors';
import { houseChats, type ChatState, type HouseChat } from '../../api/houseChats';
import { stek } from '../../api/stek';
import { useLoad } from '../../app/useLoad';
import { useRun } from '../tasks/actions/useRun';

const load = async () => {
  const [chats, settings] = await Promise.all([houseChats.list(), stek.settings()]);
  return { chats, on: settings.houseChats === true };
};
const ORDER: Record<ChatState, number> = { unlinked: 0, linked: 1, hidden: 2 };
const seen = (at: string | null) => (at ? `последнее сообщение ${new Date(at).toLocaleDateString('ru-RU')}` : 'сообщений ещё не было');

/** Выбор дома по адресу. */
function PickHouse({ start, busy, onPick, onCancel }: { start: string; busy: boolean; onPick: (id: string) => void; onCancel: () => void }) {
  const [q, setQ] = useState(start);
  const [found, setFound] = useState<HouseRef[] | null>(null);
  const r = useRun();
  const find = () => r.run(async () => setFound(await houses.find(q.trim())), () => undefined);
  return (
    <form className="pickhouse" onSubmit={(e) => { e.preventDefault(); void find(); }}>
      <div className="row2"><input aria-label="Адрес дома" placeholder="Улица и дом" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn sm" disabled={r.busy || q.trim().length < 2}>Найти</button><button type="button" className="btn sm" onClick={onCancel}>Отмена</button></div>
      {r.error && <small className="t-late">{r.error}</small>}
      {found && <div className="opts">{found.length ? found.slice(0, 8).map((h) => <button key={h.id} type="button" className="opt" disabled={busy} onClick={() => onPick(h.id)}>{h.addressText}</button>)
        : <span className="dim">Дом не найден. Проверьте улицу и номер.</span>}</div>}
    </form>
  );
}

function ChatRow({ c, onSaved }: { c: HouseChat; onSaved: (t: string) => void }) {
  const [pick, setPick] = useState(false);
  const r = useRun();
  const name = c.title ?? 'Чат без названия';
  const save = (houseId: string | null, hidden: boolean, text: string) => r.run(async () => { await houseChats.update(c.id, { houseId, hidden }); }, () => { setPick(false); onSaved(`${text}: ${name}`); });
  const s = c.suggestedHouse;
  return (
    <tr className={c.state === 'hidden' ? 'off' : ''}>
      <td><b>{name}</b><small>{c.botPresent ? seen(c.lastMessageAt) : 'бота в чате нет'}</small></td>
      <td>
        {pick ? <PickHouse start={s?.addressText ?? ''} busy={r.busy} onPick={(id) => void save(id, false, 'Чат привязан')} onCancel={() => setPick(false)} />
          : c.state === 'linked' ? <b>{c.addressText}</b>
            : c.state === 'hidden' ? <span className="dim">скрыт, не домовой</span>
              : <><b className="need">Дом не указан</b>{s && <small>похоже, {s.addressText}</small>}</>}
        {r.error && <small className="t-late">{r.error}</small>}
      </td>
      <td className="ops" style={{ width: 330 }}>{!pick && <div className="row2">
        {c.state === 'unlinked' && s && <button className="btn sm main" disabled={r.busy} onClick={() => void save(s.id, false, 'Чат привязан')}>Привязать</button>}
        {c.state !== 'hidden' && <button className="btn sm" onClick={() => setPick(true)}>{c.state === 'linked' ? 'Другой дом' : 'Выбрать дом'}</button>}
        {c.state === 'linked' && <button className="lnk" disabled={r.busy} onClick={() => void save(null, false, 'Чат отвязан')}>Отвязать</button>}
        {c.state === 'unlinked' && <button className="lnk" disabled={r.busy} onClick={() => void save(null, true, 'Чат скрыт')}>Скрыть</button>}
        {c.state === 'hidden' && <button className="lnk" disabled={r.busy} onClick={() => void save(null, false, 'Чат возвращён')}>Вернуть</button>}
      </div>}</td>
    </tr>
  );
}

// Вкладка «Домовые чаты»: чат появляется сам, когда бота добавили или в чате написали; дом указывает человек.
export function HouseChats({ onSay }: { onSay: (t: string) => void }) {
  const data = useLoad(load);
  const d = data.data;
  const chats = d ? [...d.chats].sort((a, b) => ORDER[a.state] - ORDER[b.state]) : [];
  return (
    <>
      <p className="hint">Чат появляется здесь, когда в него добавили бота. Пока дом не указан, сообщения не читаются. Бот в чаты ничего не пишет.</p>
      {d && !d.on && <p className="hint need">«Домовые чаты» выключены в разделе «Возможности»: новые чаты не появляются, сообщения не читаются.</p>}
      {data.error != null && <div className="err" role="alert"><span>{errorText(data.error)}</span></div>}
      <table>
        <thead><tr><th>Чат</th><th>Дом</th><th style={{ width: 330 }} /></tr></thead>
        <tbody>
          {!d ? <tr><td colSpan={3}><div className="empty">{data.error == null && 'Загрузка…'}</div></td></tr>
            : chats.length ? chats.map((c) => <ChatRow key={`${c.id}:${c.state}:${c.houseId ?? ''}`} c={c} onSaved={(t) => { onSay(t); void data.reload(); }} />)
              : <tr><td colSpan={3}><div className="empty"><b>Чатов нет</b>Добавьте бота в домовой чат MAX.</div></td></tr>}
        </tbody>
      </table>
    </>
  );
}
