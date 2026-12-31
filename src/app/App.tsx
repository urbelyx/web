import { useEffect, useRef, useState } from 'react';
import { whenSecondFactorNeeded, whenSignedOut } from '../api/client';
import { loadSession, type Stored } from '../api/session';
import { ChangePassword } from '../features/auth/ChangePassword';
import { Login } from '../features/auth/Login';
import { SecondFactorGate } from '../features/auth/SecondFactorGate';
import { useDeaf } from '../ui/alarm';
import { APP_URL } from '../ui/AppDownload';
import { brand } from '../ui/brand';
import { Shell } from './Shell';

export function App() {
  const [session, setSession] = useState<Stored | null>(() => loadSession());
  /** Вход закончился сам, а не по кнопке «Выйти»: панель открыта, но сигналов в ней больше нет. */
  const [ended, setEnded] = useState(false);
  const [watch, setWatch] = useState(false);
  useDeaf(ended ? 'Вход закончился. Войдите снова, иначе об авариях здесь не узнать.' : null, watch);
  const enter = (s: Stored) => { setEnded(false); setSession(s); };
  // Опоздавший отказ старому входу после «Выйти» — не повод для тревоги.
  const inside = useRef(false);
  useEffect(() => { inside.current = session !== null; }, [session]);
  useEffect(() => {
    whenSignedOut(() => { if (inside.current) setEnded(true); setSession(null); });
    whenSecondFactorNeeded(() => setSession(loadSession()));
  }, []);
  const gate = !!session && !session.mustChangePassword && !!session.mustSetUpSecondFactor;
  return (
    <>
      <div className="phone">
        <b>Панель работает на компьютере</b>
        На телефоне заявки — в приложении «{brand}».
        <a className="btn main" href={APP_URL} target="_blank" rel="noreferrer">Скачать приложение</a>
      </div>
      {!session && <Login ended={ended} onDone={enter} />}
      {session?.mustChangePassword && <ChangePassword onDone={setSession} session={session} />}
      {gate && <SecondFactorGate session={session} onDone={setSession} onSignOut={() => setSession(null)} />}
      {session && !session.mustChangePassword && !gate && <Shell onSignOut={() => setSession(null)} onWatch={setWatch} />}
    </>
  );
}
