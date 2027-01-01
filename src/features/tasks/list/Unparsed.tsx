import { useState } from 'react';
import type { UnparsedList, UnparsedMessage } from '../../../api/unparsed';
import type { Loaded } from '../../../app/useLoad';
import { plural, since, when } from '../format';
import { CloseUnparsed } from './CloseUnparsed';

const ABOUT: Record<UnparsedMessage['about'], string> = {
  message: '', button: 'Нажал кнопку', contact: 'Прислал номер телефона', attachment: 'Прислал вложение без слов', started: 'Открыл разговор', unknown: 'Сообщение неизвестного вида',
};
/** Обычно сообщение разбирается за секунды. Столько стоит на месте — значит, встал сам разбор. */
const STUCK_MS = 5 * 60_000;

function Item({ m, now, onTask, onDone }: { m: UnparsedMessage; now: number; onTask?: (m: UnparsedMessage) => void; onDone: () => void }) {
  const [asked, setAsked] = useState(false);
  const about = [ABOUT[m.about], m.photos ? `снимков: ${m.photos}` : ''].filter(Boolean).join(', ');
  return (
    <li>
      <div><b>{m.residentName ?? 'Житель'}</b><span className="dim"> · {when(m.sentAt ?? m.receivedAt, now)}{m.phone ? ` · ${m.phone}` : ''}</span>{m.danger && <b className="t-late"> · есть признак опасности</b>}</div>
      {m.reason === 'asked' && <div className="dim">Бот его не понял, житель просит ответить диспетчера</div>}
      {m.text && <div className="txt">{m.text}</div>}
      {about && <div className="dim">{about}</div>}
      {asked
        ? <CloseUnparsed m={m} onDone={onDone} onBack={() => setAsked(false)} />
        : <div className="acts">{onTask && <button className="btn sm" onClick={() => onTask(m)}>Завести заявку</button>}<button className="btn sm" onClick={() => setAsked(true)}>Заявка не нужна</button></div>}
    </li>
  );
}

function Stuck({ data, now }: { data: UnparsedList; now: number }) {
  const { count, oldestAt } = data.waiting;
  if (!count || !oldestAt || now - Date.parse(oldestAt) < STUCK_MS) return null;
  return (
    <div className="alert" role="status">
      <span><b>Сообщения жителей записаны, но не разбираются</b> {since(oldestAt, now)}: {count}. Ничего не пропало, но заявок по ним пока нет. Сообщите администратору.</span>
    </div>
  );
}

/** Не разобрала программа и просил прочитать сам житель — разное: во втором случае человек ждёт ответа. */
function headline(list: UnparsedMessage[]): string {
  const asked = list.filter((m) => m.reason === 'asked').length;
  const n = `${list.length} ${plural(list.length, 'сообщение', 'сообщения', 'сообщений')} от жителей`;
  if (!asked) return `${n} программа не разобрала.`;
  return `${n}. ${asked === list.length ? 'Жители ждут' : 'Из них ждут'} ответа диспетчера${asked === list.length ? '' : `: ${asked}`}.`;
}

/** Сообщения, на которых программа споткнулась или которые житель просил передать. Видно диспетчеру над списком заявок: прочитать, завести заявку или закрыть. */
export function Unparsed({ data, onTask }: { data: Loaded<UnparsedList>; onTask?: (m: UnparsedMessage) => void }) {
  const [open, setOpen] = useState<boolean | null>(null);
  if (!data.data) return null;
  const now = data.at ?? 0;
  const list = data.data.items;
  const danger = list.filter((m) => m.danger).length;
  const shown = open ?? (danger > 0 || list.length <= 3);
  return <>
    <Stuck data={data.data} now={now} />
    {list.length > 0 && (
      <div className={`alert undel ${danger ? '' : 'warn'}`} role="status" aria-label="Неразобранные сообщения жителей">
        <span><b>Прочитайте сами:</b> {headline(list)}{danger ? ` С признаком опасности: ${danger}.` : ''}</span>
        <button className="btn" onClick={() => setOpen(!shown)}>{shown ? 'Скрыть' : 'Показать'}</button>
        {shown && <ul>{list.map((m) => <Item key={m.id} m={m} now={now} onTask={onTask} onDone={() => void data.reload()} />)}</ul>}
      </div>)}
  </>;
}
