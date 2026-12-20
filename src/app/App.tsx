import { useEffect, useState } from 'react';
import { whenSecondFactorNeeded, whenSignedOut } from '../api/client';
import { loadSession, type Stored } from '../api/session';
import { ChangePassword } from '../features/auth/ChangePassword';
import { Login } from '../features/auth/Login';
import { SecondFactorGate } from '../features/auth/SecondFactorGate';
import { APP_URL } from '../ui/AppDownload';
import { Shell } from './Shell';

export function App() {
  const [session, setSession] = useState<Stored | null>(() => loadSession());
  useEffect(() => {
    whenSignedOut(() => setSession(null));
    whenSecondFactorNeeded(() => setSession(loadSession()));
  }, []);
  const gate = !!session && !session.mustChangePassword && !!session.mustSetUpSecondFactor;
  return (
    <>
      <div className="phone">
        <b>Панель работает на компьютере</b>
        На телефоне заявки — в приложении Urbelyx.
        <a className="btn main" href={APP_URL} target="_blank" rel="noreferrer">Скачать приложение</a>
      </div>
      {!session && <Login onDone={setSession} />}
      {session?.mustChangePassword && <ChangePassword onDone={setSession} session={session} />}
      {gate && <SecondFactorGate session={session} onDone={setSession} onSignOut={() => setSession(null)} />}
      {session && !session.mustChangePassword && !gate && <Shell onSignOut={() => setSession(null)} />}
    </>
  );
}
