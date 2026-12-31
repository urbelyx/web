import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { saveSession } from '../api/session';
import type { Me } from '../api/types';
import { JournalScreen } from '../features/journal/JournalScreen';
import { CallsScreen } from '../features/calls/CallsScreen';
import { AccountsScreen } from '../features/accounts/AccountsScreen';
import { DebtsScreen } from '../features/debts/DebtsScreen';
import { PowerScreen } from '../features/power/PowerScreen';
import { handovers } from '../api/handovers';
import { HandoversScreen } from '../features/handovers/HandoversScreen';
import { StandInsScreen } from '../features/standins/StandInsScreen';
import { CalendarScreen } from '../features/calendar/CalendarScreen';
import { HousesScreen } from '../features/houses/HousesScreen';
import { OutagesScreen } from '../features/outages/OutagesScreen';
import { PartnersScreen } from '../features/partners/PartnersScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { ReferenceScreen } from '../features/reference/ReferenceScreen';
import { PeopleScreen } from '../features/people/PeopleScreen';
import { AiBanner } from '../features/settings/AiBanner';
import { SettingsScreen } from '../features/settings/SettingsScreen';
import { ServicesScreen } from '../features/services/ServicesScreen';
import { SignalsScreen } from '../features/signals/SignalsScreen';
import { useSignalAlert } from '../features/signals/useSignalAlert';
import { draftsOf, useKeepDrafts } from '../features/tasks/drafts';
import { TasksScreen } from '../features/tasks/TasksScreen';
import { HelpScreen } from '../features/help/HelpScreen';
import { useDeaf } from '../ui/alarm';
import { Icon, Logo, Mark } from '../ui/icons';
import { makeCan, type Can } from './rights';
import { routesFor, seesHandovers, useRoute, type Route, type RouteKey } from './routes';
import { useLoad } from './useLoad';

const ROLE_TITLE: Record<string, string> = {
  personnel: 'Ответственный за сотрудников', dispatcher: 'Диспетчер', chief: 'Начальник участка', master: 'Мастер', director: 'Директор', admin: 'Администратор', worker: 'Работник',
};

async function loadMe(): Promise<Me> {
  const r = await api.GET('/me');
  if (r.error || !r.data) throw r.error;
  draftsOf(r.data.userId);
  return r.data;
}

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase();

function Nav({ routes, at, go, need }: { routes: Route[]; at: RouteKey; go: (k: RouteKey) => void; need: Partial<Record<RouteKey, number>> }) {
  return (
    <nav className="nav">
      {routes.map((r, i) => (
        <span key={r.key}>
          {i > 0 && routes[i - 1]!.group !== r.group && <hr />}
          <a href={`#/${r.key}`} className={at === r.key ? 'on' : ''} title={r.title} aria-current={at === r.key ? 'page' : undefined}
            onClick={(e) => { e.preventDefault(); go(r.key); }}>
            <Icon name={r.icon} /><span className="lb">{r.title}</span>{(need[r.key] ?? 0) > 0 && <em>{need[r.key]}</em>}
          </a>
        </span>
      ))}
    </nav>
  );
}

interface ScreenProps { at: RouteKey; item: string | null; me: Me; can: Can; onNeed: (n: number) => void; onHands: () => void; onOpen: (taskId: string) => void }

function Screen({ at, item, me, can, onNeed, onHands, onOpen }: ScreenProps) {
  if (at === 'signals') return <SignalsScreen can={can} onOpen={onOpen} />;
  if (at === 'handovers') return <HandoversScreen onChanged={onHands} />;
  if (at === 'standins') return <StandInsScreen can={can} />;
  if (at === 'calendar') return <CalendarScreen can={can} me={me} />;
  if (at === 'people') return <PeopleScreen can={can} />;
  if (at === 'services') return <ServicesScreen />;
  if (at === 'houses') return <HousesScreen />;
  if (at === 'outages') return <OutagesScreen can={can} />;
  if (at === 'partners') return <PartnersScreen />;
  if (at === 'journal') return <JournalScreen />;
  if (at === 'settings') return <SettingsScreen />;
  if (at === 'debts') return <DebtsScreen />;
  if (at === 'accounts') return <AccountsScreen can={can} />;
  if (at === 'power') return <PowerScreen />;
  if (at === 'calls') return <CallsScreen />;
  if (at === 'reference') return <ReferenceScreen />;
  if (at === 'profile') return <ProfileScreen me={me} />;
  if (at === 'help') return <HelpScreen can={can} />;
  return <TasksScreen key={item ?? ''} first={item} can={can} onNeed={onNeed} />;
}

const hm = (at: number) => new Date(at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

/** onWatch — следит ли человек за авариями всей организации: такому о пропаже сигналов напоминаем, пока её не исправят. */
export function Shell({ onSignOut, onWatch }: { onSignOut: () => void; onWatch: (on: boolean) => void }) {
  const me = useLoad(loadMe, 60_000);
  const [mini, setMini] = useState<boolean | null>(null);
  useKeepDrafts();
  const isMini = mini ?? (typeof window !== 'undefined' && window.innerWidth < 1600);
  const [need, setNeed] = useState(0);
  async function signOut() {
    await api.POST('/auth/logout').catch(() => undefined);
    saveSession(null);
    draftsOf('');
    onSignOut();
  }
  const m = me.data;
  const can = useMemo(() => makeCan(m), [m]);
  const routes = m ? routesFor(can) : [];
  const [at, go, item] = useRoute(routes);
  const signal = useSignalAlert(m?.userId ?? null, (s) => (s.taskId && s.addressText ? go('tasks', s.taskId) : go('signals')));
  const watches = can.org('tasks.assign');
  useEffect(() => { if (m) onWatch(watches); }, [m, watches, onWatch]);
  const silent = signal.silentSince === null ? null : `Сервер не отвечает с ${hm(signal.silentSince)}. Новые заявки и сигналы об авариях сюда не приходят.`;
  useDeaf(silent, watches);
  // Число у «Передач»: сколько ждёт ответа или решения именно этого человека.
  const hands = useLoad(() => handovers.list(true), 30_000, !!m && seesHandovers(can));
  const c = hands.data?.counts;
  const mine = c ? c.incoming + (can.org('tasks.handover') ? c.disputes : 0) : 0;
  const role = m?.roles.map((r) => ROLE_TITLE[r] ?? r).join(', ') ?? '';
  return (
    <div className={`app ${isMini ? 'mini' : ''}`}>
      <aside className="side">
        <div className="logo"><Logo on="dark" /><Mark />
          <button className="tog" onClick={() => setMini(!isMini)} title={isMini ? 'Развернуть меню' : 'Свернуть меню'}>{isMini ? '»' : '«'}</button>
        </div>
        <Nav routes={routes.filter((r) => r.group !== 'me')} at={at} go={go} need={{ tasks: need, signals: signal.waiting, handovers: mine }} />
        <a className={`user ${at === 'profile' ? 'on' : ''}`} href="#/profile" title="Профиль и пароль" aria-label={`Профиль: ${m?.name ?? ""}`} onClick={(e) => { e.preventDefault(); go('profile'); }}>
          <span className="ava">{m ? initials(m.name) : ''}</span>
          <div><b>{m?.name ?? '…'}</b>{role}</div>
        </a>
        <button className="out" onClick={() => void signOut()} title="Выйти"><Icon name="out" /><span className="lb">Выйти</span></button>
      </aside>
      <div className="pane">
        {at !== 'settings' && can.org('settings.manage') && <AiBanner onOpen={() => go('settings')} />}
        {m ? <Screen at={at} item={item} me={m} can={can} onNeed={setNeed} onHands={() => void hands.reload()} onOpen={(id) => go('tasks', id || undefined)} />
          : <div className="body"><div className="empty">{me.error ? 'Нет связи с сервером. Пробуем снова…' : 'Загрузка…'}</div></div>}
        {silent && <div className="deaf" role="alert">{silent}</div>}
      </div>
    </div>
  );
}
