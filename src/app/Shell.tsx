import { useState } from 'react';
import { api } from '../api/client';
import { saveSession } from '../api/session';
import type { Me } from '../api/types';
import { TasksScreen } from '../features/tasks/TasksScreen';
import { Icon, Logo } from '../ui/icons';
import { makeCan } from './rights';
import { useLoad } from './useLoad';

const ROLE_TITLE: Record<string, string> = {
  dispatcher: 'Диспетчер', chief: 'Начальник участка', master: 'Мастер', director: 'Директор', admin: 'Администратор', worker: 'Работник',
};

async function loadMe(): Promise<Me> {
  const r = await api.GET('/me');
  if (r.error || !r.data) throw r.error;
  return r.data;
}

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase();

export function Shell({ onSignOut }: { onSignOut: () => void }) {
  const me = useLoad(loadMe, 60_000);
  const [mini, setMini] = useState<boolean | null>(null);
  const isMini = mini ?? (typeof window !== 'undefined' && window.innerWidth < 1600);
  const [need, setNeed] = useState(0);
  async function signOut() {
    await api.POST('/auth/logout').catch(() => undefined);
    saveSession(null);
    onSignOut();
  }
  const m = me.data;
  const role = m?.roles.map((r) => ROLE_TITLE[r] ?? r).join(', ') ?? '';
  return (
    <div className={`app ${isMini ? 'mini' : ''}`}>
      <aside className="side">
        <div className="logo"><Logo /><span className="lb">Urbelyx</span>
          <button className="tog" onClick={() => setMini(!isMini)} title={isMini ? 'Развернуть меню' : 'Свернуть меню'}>{isMini ? '»' : '«'}</button>
        </div>
        <nav className="nav">
          <a href="#" className="on" title="Заявки" onClick={(e) => e.preventDefault()}><Icon name="tasks" /><span className="lb">Заявки</span>{need > 0 && <em>{need}</em>}</a>
        </nav>
        <div className="user">
          <span className="ava" title={m ? `${m.name}, ${role}` : ''}>{m ? initials(m.name) : ''}</span>
          <div><b>{m?.name ?? '…'}</b>{role}</div>
        </div>
        <button className="out" onClick={() => void signOut()} title="Выйти"><Icon name="out" /><span className="lb">Выйти</span></button>
      </aside>
      {m ? <TasksScreen me={m} can={makeCan(m)} onNeed={setNeed} />
        : <div className="body"><div className="empty">{me.error ? 'Нет связи с сервером. Пробуем снова…' : 'Загрузка…'}</div></div>}
    </div>
  );
}
