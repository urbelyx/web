import { stek } from '../../api/stek';
import { useLoad } from '../../app/useLoad';
import { since, when } from '../tasks/format';
import { AiBudget } from './AiBudget';
import { aiTrouble, WHY } from './aiTrouble';

/** Когда ИИ встал, бот молча отвечает по своим правилам. Здесь причина, что делать, и расход. ИИ не включён — ничего нет. */
export function AiState({ onSaved }: { onSaved: (t: string) => void }) {
  const { data: s, error, at, reload } = useLoad(stek.aiStatus, 60_000);
  if (error != null) return <p className="note" role="status">Не удалось узнать, отвечает ли ИИ-сервис.</p>;
  if (!s || s.state === 'off' || !at) return null;
  const spend: typeof s.spend | undefined = s.spend;
  const trouble = aiTrouble(s);
  return (
    <>
      {s.state === 'failing' && s.reason ? (
        <div className="note" role="alert">
          <b>ИИ-сервис не отвечает{s.since ? ` ${since(s.since, at)}` : ''}: {WHY[s.reason].why}.</b> Бот отвечает жителям по своим правилам. {WHY[s.reason].act}
          {s.lastTriedAt && <p className="small">Последнее обращение {when(s.lastTriedAt, at)}. Починили — строка пропадёт после следующего удачного обращения.</p>}
        </div>
      ) : trouble && <div className="note" role="alert">{trouble}</div>}
      {spend && <AiBudget key={[spend.dailyTokens, spend.tokenRate, spend.warnPercent, spend.balanceAt].join()} s={spend} now={at}
        onSaved={() => { onSaved('Расход ИИ сохранён'); void reload(); }} />}
    </>
  );
}
