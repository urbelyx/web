import { useState } from 'react';
import { api } from '../../api/client';
import { errorText } from '../../api/errors';
import type { components } from '../../api/schema.d';
import { useLoad } from '../../app/useLoad';
import { Toast, useToast } from '../../ui/Toast';
import { useRun } from '../tasks/actions/useRun';

type Topic = components['schemas']['ReferenceTopic'];
type Status = Topic['status'];
type Btn = components['schemas']['ReferenceButton'];
const STATUS: Record<Status, string> = { draft: 'Ждёт согласования', agreed: 'Согласована — бот отвечает', off: 'Выключена' };
const BUTTONS: Record<Btn, string> = { new_request: 'Оставить заявку', my_requests: 'Мои заявки', main_menu: 'Главное меню' };

async function load(): Promise<Topic[]> {
  const r = await api.GET('/reference/topics');
  if (r.error || !r.data) throw r.error;
  return r.data.items;
}

function Edit({ t, onSaved }: { t: Topic; onSaved: (text: string) => void }) {
  const [title, setTitle] = useState(t.title);
  const [hint, setHint] = useState(t.hint ?? '');
  const [answer, setAnswer] = useState(t.answer ?? '');
  const [buttons, setButtons] = useState<Btn[]>(t.buttons ?? []);
  const [status, setStatus] = useState<Status>(t.status);
  const r = useRun();
  const flip = (b: Btn) => setButtons(buttons.includes(b) ? buttons.filter((x) => x !== b) : [...buttons, b]);
  const save = () => r.run(async () => {
    const res = await api.PUT('/reference/topics/{code}', { params: { path: { code: t.code } },
      body: { title: title.trim(), hint: hint.trim() || null, answer: answer.trim() || null, buttons, status } });
    if (res.error) throw res.error;
  }, () => onSaved(`Сохранено: ${title.trim()}`));
  return (
    <aside className="card open" aria-label="Тема справки">
      <div className="in form">
        <h2>{t.title}</h2>
        <label>Название<input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>О чём вопрос (подсказка для разбора)<input value={hint} maxLength={300} onChange={(e) => setHint(e.target.value)} /></label>
        <label>Ответ жителю<textarea rows={7} maxLength={2000} value={answer} onChange={(e) => setAnswer(e.target.value)} /></label>
        <b>Кнопки под ответом</b>
        <div className="chks">{(Object.keys(BUTTONS) as Btn[]).map((b) => <label key={b}><input type="checkbox" checked={buttons.includes(b)} onChange={() => flip(b)} /> {BUTTONS[b]}</label>)}</div>
        <label>Состояние<select value={status} onChange={(e) => setStatus(e.target.value as Status)}>{(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s} disabled={s === 'agreed' && !answer.trim()}>{STATUS[s]}</option>)}</select></label>
        {r.error && <div className="note" role="alert">{r.error}</div>}
      </div>
      <div className="foot"><button className="btn main" disabled={!title.trim() || r.busy} onClick={() => void save()}>Сохранить</button></div>
    </aside>
  );
}

// «Справка бота» (администратор): темы, на которые бот MAX отвечает жителям. Бот на 207 не включён — тексты готовятся заранее.
export function ReferenceScreen() {
  const data = useLoad(load);
  const toast = useToast();
  const [sel, setSel] = useState<string | null>(null);
  const t = data.data?.find((x) => x.code === sel) ?? null;
  return (
    <div className="body">
      <div className="content">
        <div className="mainc">
          {data.error != null && <div className="err" role="alert"><span>{errorText(data.error)}</span></div>}
          <div className="box">
            <h1 className="h">Справка бота{data.data && <span className="dim"> · {data.data.length}</span>}</h1>
            <p className="hint">Ответы на частые вопросы жителей. Бот отвечает только согласованными темами.</p>
            <table>
              <thead><tr><th>Тема</th><th style={{ width: 230 }}>Состояние</th></tr></thead>
              <tbody>
                {(data.data ?? []).map((x) => (
                  <tr key={x.code} className={x.code === sel ? 'on' : ''} onClick={() => setSel(x.code)} tabIndex={-1}>
                    <td><b>{x.title}</b><small>{x.answer ? x.answer.slice(0, 90) : 'ответа нет'}</small></td>
                    <td><span className={`badge ${x.status === 'agreed' ? 'b-ok' : x.status === 'draft' ? 'b-need' : ''}`}>{STATUS[x.status]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        {t && <Edit key={`${t.code}:${t.updatedAt}`} t={t} onSaved={(text) => { toast.say(text); void data.reload(); }} />}
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
