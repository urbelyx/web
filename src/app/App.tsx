import { useEffect, useState } from 'react';
import { whenSignedOut } from '../api/client';
import { loadSession, type Stored } from '../api/session';
import { ChangePassword } from '../features/auth/ChangePassword';
import { Login } from '../features/auth/Login';
import { Shell } from './Shell';

export function App() {
  const [session, setSession] = useState<Stored | null>(() => loadSession());
  useEffect(() => whenSignedOut(() => setSession(null)), []);
  return (
    <>
      <div className="phone">
        <b>Панель работает на компьютере</b>
        На телефоне заявки — в приложении Urbelyx.
      </div>
      {!session && <Login onDone={setSession} />}
      {session?.mustChangePassword && <ChangePassword onDone={setSession} session={session} />}
      {session && !session.mustChangePassword && <Shell onSignOut={() => setSession(null)} />}
    </>
  );
}
