import { useCallback } from 'react';
import { errorText } from '../../../api/errors';
import { reports, type TaskReport } from '../../../api/reports';
import { useLoad } from '../../../app/useLoad';
import { when } from '../format';
import { Gallery, type Fetch } from '../card/Gallery';
import { Decide } from './Decide';
import { clockNote, EVENT, FIELD, HOLD, incomplete, STATE } from './text';

const blank = (x: string | null) => x || 'не указано';

function Changes({ r }: { r: TaskReport }) {
  if (!r.changes?.length) return null;
  return <div className="hist changes">
    <h3>Что изменилось в заявке</h3>
    {r.changes.map((c) => <div key={c.field}><span>{FIELD[c.field]}</span><span><s>{blank(c.from)}</s><br /><b>{blank(c.to)}</b></span></div>)}
  </div>;
}

function Timeline({ r, now }: { r: TaskReport; now: number }) {
  const clock = clockNote(r);
  return <div className="hist times">
    <h3>Порядок событий</h3>
    {(r.timeline ?? []).map((e, i) => <div key={i}><span>{when(e.at, now)}</span><span>{EVENT[e.event]}{e.clock === 'phone' && <span className="who"> · по часам телефона</span>}</span></div>)}
    {clock && <p className="need">{clock}</p>}
  </div>;
}

function Pictures({ r, now }: { r: TaskReport; now: number }) {
  const reportId = r.id;
  const get: Fetch = useCallback((photoId, size) => reports.photo(reportId, photoId, size), [reportId]);
  const pics = r.photos.filter((x) => x.uploaded).map((x) => ({ id: x.id, author: r.authorName ?? '', at: r.composedAt }));
  if (!r.photosExpected) return null;
  return <div className="photos"><h3>Фото<span className="dim"> · {r.photosUploaded} из {r.photosExpected}</span></h3>{pics.length > 0 && <Gallery pics={pics} get={get} now={now} />}</div>;
}

function Body({ r, now }: { r: TaskReport; now: number }) {
  return <>
    <span className={`badge ${STATE[r.state][1]}`}>{STATE[r.state][0]}</span>
    {r.holdReason && r.state !== 'accepted' && r.state !== 'rejected' && <p className="need">{HOLD[r.holdReason]}</p>}
    {incomplete(r) && <p className="need">{incomplete(r)}</p>}
    {r.state === 'uploading' && <p className="dim">Принять отчёт можно, когда придут все фото.</p>}
    <div className="q full">{r.text || 'Работник не описал, что сделано.'}</div>
    <dl>
      <dt>Работник</dt><dd>{[r.authorName, r.serviceName].filter(Boolean).join(', ')}</dd>
      {r.authorOffAt && <><dt>Отключён</dt><dd>{when(r.authorOffAt, now)}</dd></>}
      {r.otherWork && <><dt>Сделал другое</dt><dd>{r.otherWork}</dd></>}
      {r.opinion && <><dt>Заключение</dt><dd>{r.opinion}{r.opinionByName && <span className="dim"> · {r.opinionByName}</span>}</dd></>}
      {r.decidedByName && <><dt>Решил</dt><dd>{r.decidedByName}{r.decidedAt && `, ${when(r.decidedAt, now)}`}</dd></>}
      {r.decisionNote && <><dt>{r.state === 'recheck' ? 'Что проверить' : 'Причина'}</dt><dd>{r.decisionNote}</dd></>}
    </dl>
    <Changes r={r} />
    <Pictures r={r} now={now} />
    <Timeline r={r} now={now} />
  </>;
}

/** Отчёт целиком на месте карточки. Нужен и тогда, когда сама заявка уже в другой службе и в списке её нет. */
export function ReportSide({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: (text: string, taskId: string) => void }) {
  const data = useLoad(() => reports.get(id));
  const r = data.data;
  return <>
    <div className="shade open" onClick={onClose} />
    <aside className="card open" aria-label="Отчёт работника">
      <div className="in">
        <div className="no">{r ? <><b>Отчёт по №{r.taskNumber}</b>{r.revision > 1 && ` · версия ${r.revision}`}</> : 'Отчёт'} <button className="lnk" onClick={onClose}>Закрыть отчёт</button></div>
        {r ? <><h2>{r.workTypeTitle ?? 'Заявка'}</h2><Body r={r} now={data.at ?? 0} /></>
          : data.error ? <div className="note" role="alert">{errorText(data.error)} <button className="lnk" onClick={() => void data.reload()}>Повторить</button></div>
          : <div className="dim">Загружается…</div>}
      </div>
      {r && <Decide key={`${r.id}:${r.state}`} r={r} onStale={() => void data.reload()} onDone={(text) => { void data.reload(); onDone(text, r.taskId); }} />}
    </aside>
  </>;
}
