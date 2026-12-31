import { stek, type AiStatus } from '../../api/stek';
import { useLoad } from '../../app/useLoad';
import { since, when } from '../tasks/format';

const WHY: Record<NonNullable<AiStatus['reason']>, { why: string; act: string }> = {
  quota: { why: 'кончился лимит', act: 'Продлите лимит в кабинете ИИ-сервиса.' },
  auth: { why: 'ключ не принят', act: 'Проверьте ключ ИИ-сервиса на сервере.' },
  refused: { why: 'сервис отклоняет запросы', act: 'Проверьте название модели и адрес ИИ-сервиса на сервере.' },
  network: { why: 'нет связи или он отвечает слишком долго', act: 'Обычно это проходит само. Если нет, проверьте интернет на сервере.' },
  helper: { why: 'не работает программа помощника', act: 'Перезапустите программу помощника на сервере.' },
};

/** Когда ИИ встал, бот молча отвечает по своим правилам: заметить это можно только здесь. Пока всё в порядке или ИИ не включён — строки нет. */
export function AiState() {
  const { data: s, error, at } = useLoad(stek.aiStatus, 60_000);
  if (error != null) return <p className="note" role="status">Не удалось узнать, отвечает ли ИИ-сервис.</p>;
  if (s?.state !== 'failing' || !s.reason || !at) return null;
  const { why, act } = WHY[s.reason];
  return (
    <div className="note" role="alert">
      <b>ИИ-сервис не отвечает{s.since ? ` ${since(s.since, at)}` : ''}: {why}.</b> Бот отвечает жителям по своим правилам. {act}
      {s.lastTriedAt && <p className="small">Последнее обращение {when(s.lastTriedAt, at)}. Починили — строка пропадёт после следующего удачного обращения.</p>}
    </div>
  );
}
