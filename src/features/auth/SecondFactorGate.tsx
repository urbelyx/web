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
        <div className="logo"><Logo />Urbelyx</div>
        <h1>Подключите второй шаг входа</h1>
        <p>Для вашей должности вход защищён кодом с телефона. Это займёт минуту, подключить нужно один раз.</p>
        <SetupSecondFactor onDone={done} />
        <button className="lnk" onClick={() => void out()}>Выйти</button>
      </div>
    </div>
  );
}
