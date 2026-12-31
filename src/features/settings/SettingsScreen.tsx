import { useState } from 'react';
import { errorText } from '../../api/errors';
import { stek, type OrgSettings } from '../../api/stek';
import { useLoad } from '../../app/useLoad';
import { CHATS, HANDOVER, Limits } from './Limits';
import { Toast, useToast } from '../../ui/Toast';
import { AiState } from './AiState';
import { BotHours } from './Hours';
import { SignalRulesForm } from './SignalRules';
import { useRun } from '../tasks/actions/useRun';

type Flag = 'messengerLogin' | 'aiSuggestions' | 'residentReplies' | 'residentAccounts' | 'meterReminders' | 'readingsExport' | 'houseChats' | 'taskOffers';
const FLAGS: { key: Flag; title: string; on: string; off: string }[] = [
  { key: 'messengerLogin', title: 'Вход в приложение через MAX',
    on: 'Сотрудник, который связал свой MAX в профиле приложения, может входить без пароля: подтверждает вход в MAX.',
    off: 'Сотрудники входят в приложение только по логину и паролю (или по коду от начальника).' },
  { key: 'aiSuggestions', title: 'Подсказки помощника в заявках',
    on: 'В новой заявке без вида работ помощник предлагает вид, человек соглашается или отклоняет. Слова заявки уходят внешнему ИИ-сервису без адресов, имён и телефонов.',
    off: 'Подсказок нет, всё выбирают люди.' },
  { key: 'residentReplies', title: 'Ответ жителю из заявки',
    on: 'В заявке из чата MAX появится поле «Ответить жителю». Сообщение отправит бот, житель его увидит.',
    off: 'Из панели жителям ничего не отправляется.' },
  { key: 'residentAccounts', title: 'Лицевой счёт жителя в боте',
    on: 'В боте появится «Мой лицевой счёт». Житель делится номером кнопкой MAX, называет номер счёта и сумму из квитанции; если телефон не совпал с учётной системой — решает сотрудник в разделе «Жители». После этого житель видит долг, квитанцию и сроки поверки.',
    off: 'Бот о счетах и долгах ничего не говорит.' },
  { key: 'meterReminders', title: 'Напоминания о поверке счётчиков',
    on: 'Жителям с подтверждённым лицевым счётом бот один раз напомнит о поверке за 30 дней до срока, днём. Работает только вместе с «Лицевой счёт жителя в боте».',
    off: 'Бот о поверке не напоминает.' },
  { key: 'readingsExport', title: 'Показания счётчиков и файл для учётной системы',
    on: 'Жители с подтверждённым лицевым счётом передают показания в боте. Директор вручную собирает файл для «Обмена с Android» учётной системы, проверяет его на копии базы и загружает сам. Каждый шаг — в журнале.',
    off: 'Бот показания не принимает, файл не собирается.' },
  { key: 'houseChats', title: 'Домовые чаты',
    on: 'Помощник (ИИ) читает чаты, привязанные к домам. Если об одной проблеме пишут несколько жителей, появляется настоящая заявка с пометкой «Создано ИИ». В чат бот ничего не пишет. В ИИ уходит текст без имён, телефонов, адресов и квартир; переписка не хранится.',
    off: 'Сообщения домовых чатов не читаются.' },
  { key: 'taskOffers', title: 'Предложение заявок исполнителям',
    on: 'В службах с порядком «Предложить дежурным» заявка уходит двум наименее загруженным подходящим сотрудникам на смене, кто первым принял — за тем и закрепится. Нужны графики смен, специальности сотрудников и видов работ. Включайте только после того, как уведомления проверены на настоящих телефонах: без них сотрудник увидит предложение с опозданием.',
    off: 'Заявка сразу назначается первому дежурному, как раньше.' },
];

function Row({ f, value, onSaved }: { f: (typeof FLAGS)[number]; value: boolean; onSaved: (t: string) => void }) {
  const [sure, setSure] = useState(false);
  const r = useRun();
  const set = (v: boolean) => r.run(() => stek.setSettings({ [f.key]: v }), () => { setSure(false); onSaved(v ? `Включено: ${f.title}` : `Выключено: ${f.title}`); });
  return (
    <div className="flag">
      <div><b>{f.title}</b> <span className={`badge ${value ? 'b-ok' : ''}`}>{value ? 'Включено' : 'Выключено'}</span>
        <p className="dim small">{value ? f.on : f.off}</p></div>
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {value ? <button className="btn sm" disabled={r.busy} onClick={() => void set(false)}>Выключить</button>
        : !sure ? <button className="btn sm" onClick={() => setSure(true)}>Включить…</button>
          : <div className="row2"><span>После включения: {f.on} Включить?</span>
            <button className="btn sm main" disabled={r.busy} onClick={() => void set(true)}>Да, включить</button>
            <button className="btn sm" onClick={() => setSure(false)}>Нет</button></div>}
    </div>
  );
}

// «Возможности»: что программа делает сверх основного. По умолчанию всё выключено; включает администратор по решению руководителя.
export function SettingsScreen() {
  const data = useLoad<OrgSettings>(stek.settings);
  const toast = useToast();
  return (
    <div className="body">
      <div className="content">
        <div className="mainc wide">
          {data.error != null && <div className="err" role="alert"><span>{errorText(data.error)}</span><button className="btn sm" onClick={() => void data.reload()}>Повторить</button></div>}
          <div className="box pad">
            <h2>Возможности</h2>
            <p className="dim">Сначала всё выключено. Включайте только по решению руководителя.</p>
            <AiState onSaved={toast.say} />
            {!data.data ? <div className="empty">Загрузка…</div>
              : FLAGS.map((f) => <Row key={`${f.key}:${String(data.data?.[f.key])}`} f={f} value={!!data.data?.[f.key]} onSaved={(t) => { toast.say(t); void data.reload(); }} />)}
            {data.data?.houseChats && <Limits key={JSON.stringify(data.data)} s={data.data} fields={CHATS} title="Пороги домовых чатов" said="Пороги домовых чатов сохранены" onSaved={(t) => { toast.say(t); void data.reload(); }} />}
            {data.data && <div className="flag"><div><b>Передача заявки в другую службу</b>
              <p className="dim small">Сколько ждать ответа службы, которую попросили. Не ответила в срок — решает диспетчер.</p></div>
              <Limits key={JSON.stringify(data.data)} s={data.data} fields={HANDOVER} title="Срок ответа на передачу" said="Сроки ответа сохранены" onSaved={(t) => { toast.say(t); void data.reload(); }} /></div>}
            {data.data?.botHours && <BotHours key={JSON.stringify(data.data.botHours)} value={data.data.botHours} onSaved={(t) => { toast.say(t); void data.reload(); }} />}
          </div>
          {data.data?.signalRules && <SignalRulesForm key={JSON.stringify(data.data.signalRules)} value={data.data.signalRules} onSaved={(t) => { toast.say(t); void data.reload(); }} />}
        </div>
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
