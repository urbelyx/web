import { useState } from 'react';
import { unparsed, type CloseReason, type UnparsedMessage } from '../../../api/unparsed';
import { useRun } from '../actions/useRun';

/** Что выберет диспетчер, то житель и прочитает: сами слова пишет ядро. */
const REASONS: { id: CloseReason; label: string; text?: 'must' | 'may'; hint?: string }[] = [
  { id: 'answered', label: 'Ответить на вопрос', text: 'must', hint: 'Ответ жителю' },
  { id: 'clarify', label: 'Попросить уточнить', text: 'must', hint: 'Что уточнить. Ответ жителя придёт сюда же' },
  { id: 'by_phone', label: 'Решили по телефону' },
  { id: 'already_registered', label: 'Заявка об этом уже есть' },
  { id: 'no_work', label: 'Мастер не нужен', text: 'may', hint: 'Почему (можно не заполнять)' },
];

/** Закрыть сообщение без заявки. Житель что-то написал — без ответа ему не закрыть. */
export function CloseUnparsed({ m, onDone, onBack }: { m: UnparsedMessage; onDone: () => void; onBack: () => void }) {
  const r = useRun();
  const [why, setWhy] = useState<CloseReason | null>(null);
  const [text, setText] = useState('');
  const chosen = REASONS.find((x) => x.id === why);
  const close = () => void r.run(async () => { await unparsed.close(m.id, why ? { reason: why, ...(chosen?.text && text.trim() ? { text: text.trim() } : {}) } : {}); }, onDone);
  if (!m.waitsAnswer) {
    return <>
      {r.error && <div className="t-late" role="alert">{r.error}</div>}
      <div className="acts"><span>Отвечать некому или не на что. Сообщение уйдёт из списка.</span>
        <button className="btn sm" disabled={r.busy} onClick={close}>Да, закрыть</button><button className="btn sm" onClick={onBack}>Нет</button></div>
    </>;
  }
  return <>
    <b>Что ответить жителю</b>
    <div className="opts" role="radiogroup" aria-label="Что ответить жителю">
      {REASONS.map((x) => <label key={x.id}><input type="radio" name={`why-${m.id}`} checked={why === x.id} onChange={() => setWhy(x.id)} /> {x.label}</label>)}
    </div>
    {chosen?.text && <label className="say">{chosen.hint}<textarea rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></label>}
    {r.error && <div className="t-late" role="alert">{r.error}</div>}
    <div className="acts"><button className="btn sm" disabled={!why || r.busy || (chosen?.text === 'must' && !text.trim())} onClick={close}>Отправить и закрыть</button>
      <button className="btn sm" onClick={onBack}>Не закрывать</button></div>
  </>;
}
