import { day } from '../../api/accounts';
import { errorText } from '../../api/errors';
import { houseChats, type HouseChatTopics } from '../../api/houseChats';
import { useLoad } from '../../app/useLoad';

type Topic = HouseChatTopics['topics'][number];
const REASON: Record<string, string> = {
  few_reporters: 'пока мало жителей', low_confidence: 'помощник не уверен', not_present: 'сейчас проблемы нет', daily_limit: 'дневной предел заявок из чата',
};

function state(t: Topic): string {
  if (t.taskNumber && t.status === 'task') return `заявка №${t.taskNumber}`;
  if (t.taskNumber) return `заявка №${t.taskNumber}, ${t.status === 'muted' ? 'отменена' : 'закрыта'}`;
  if (t.status === 'resolved') return 'жители пишут, что решено';
  if (t.status === 'closed') return 'закончено';
  return t.reason ? `заявки нет: ${REASON[t.reason]}` : 'заявки нет';
}

// О чём пишут в чате дома за 7 дней: только темы. Переписка не хранится. Чата нет — блока нет.
export function HouseTalk({ houseId }: { houseId: string }) {
  const r = useLoad(() => houseChats.ofHouse(houseId));
  if (r.error != null) return <div className="err" role="alert">{errorText(r.error)}</div>;
  if (!r.data?.length) return null;
  return (
    <>{r.data.map((c) => (
      <div key={c.id} className="hist">
        <h3>Домовой чат{c.title ? ` «${c.title}»` : ''}</h3>
        {!c.topics.length && <p className="dim small">За 7 дней о проблемах не писали.</p>}
        {c.topics.map((t) => (
          <div key={t.id} className="line"><span>{t.summary}</span><span>{day(t.lastAt)}</span>
            <small className={t.hazard ? 't-late' : ''}>{`${t.hazard ? 'возможна опасность · ' : ''}жителей ${t.reporters} · ${state(t)}`}</small></div>))}
      </div>))}</>
  );
}
