import { api } from '../../api/client';
import { saveSession, type Stored } from '../../api/session';
import { Logo } from '../../ui/icons';
import { SetupSecondFactor } from './SetupSecondFactor';

// Для роли второй шаг обязателен, а он не подключён: до подключения ядро больше никуда не пускает.
export function SecondFactorGate({ session, onDone, onSignOut }: { session: Stored; onDone: (s: Stored) => void; onSignOut: () => void }) {
  const done = () => { const s = { ...session, mustSetUpSecondFactor: false }; saveSession(s); onDone(s); };
  const out = async () => { await api.POST('/auth/logout').catch(() => undefined); saveSession(null); onSignOut(); };
  return (
    <div className="login">
      <div className="form wide2">
        <div className="logo"><Logo on="light" /></div>
        <h1>Защитите вход кодом с телефона</h1>
        <p>Для вашей должности при входе нужен ещё код с телефона: так чужой не войдёт, даже если узнает пароль. Настроить нужно один раз, это займёт пару минут.</p>
        <SetupSecondFactor onDone={done} />
        <button className="lnk" onClick={() => void out()}>Выйти</button>
      </div>
    </div>
  );
}
