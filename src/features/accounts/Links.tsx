import { useState } from 'react';
import { accountsApi, day, type LinkStatus } from '../../api/accounts';
import { errorText } from '../../api/errors';
import { useLoad } from '../../app/useLoad';
import { useRun } from '../tasks/actions/useRun';
import { flat } from '../tasks/format';

const REASON: Record<string, string> = {
  no_phone: 'в учётной системе нет телефона', phone_mismatch: 'телефон не совпал', payer_changed: 'сменился плательщик',
  phone_removed: 'телефон убран из учётной системы', by_resident: 'отвязал житель', by_staff: 'снял сотрудник',
};
const TABS: [LinkStatus, string][] = [['pending', 'Ждут решения'], ['confirmed', 'Действуют'], ['rejected', 'Отказано'], ['revoked', 'Сняты']];

// Привязки жителей из бота к лицевым счетам. Сумма квитанции уже совпала; сотрудник решает, когда телефон не совпал.
// Перед подтверждением — позвонить по телефону из карточки жителя или проверить паспорт в офисе.
export function Links({ onOpen }: { onOpen: (accountId: string) => void }) {
  const [tab, setTab] = useState<LinkStatus>('pending');
  const list = useLoad(() => accountsApi.links(tab));
  const r = useRun();
  const act = (id: string, a: 'confirm' | 'reject' | 'revoke') => r.run(() => accountsApi.decide(id, a).then(() => undefined), () => void list.reload());
  return (
    <div className="box">
      <div className="tabs" role="tablist" aria-label="Привязки">
        {TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}
      </div>
      {(list.error != null || r.error) && <div className="err" role="alert">{r.error || errorText(list.error)}</div>}
      <table>
        <thead><tr><th>Адрес</th><th style={{ width: 120 }}>Лицевой счёт</th><th style={{ width: 130 }}>Житель в MAX</th><th style={{ width: 170 }}>Причина</th><th style={{ width: 110 }}>Когда</th><th style={{ width: 210 }} /></tr></thead>
        <tbody>{!list.data ? <tr><td colSpan={6}><div className="empty">Загрузка…</div></td></tr>
          : !list.data.items.length ? <tr><td colSpan={6}><div className="empty"><b>Пусто</b></div></td></tr>
            : list.data.items.map((l) => (
              <tr key={l.id}>
                <td className="wrap"><button className="lnk" style={{ textAlign: 'left', whiteSpace: 'normal' }} onClick={() => onOpen(l.accountId)}>{l.address}{l.premise ? `, ${flat(l.premise)}` : ''}</button></td>
                <td className="num" style={{ paddingLeft: 12 }}>{l.accountNumber}</td><td>{l.residentName ?? '—'}</td>
                <td>{l.reason ? REASON[l.reason] : l.status === 'pending' ? 'плательщик умер по учётной системе' : '—'}</td>
                <td className="num">{day(l.decidedAt ?? l.createdAt)}</td>
                <td>{l.status === 'pending' && <span className="row2">
                  <button className="btn sm main" disabled={r.busy} onClick={() => void act(l.id, 'confirm')}>Подтвердить</button>
                  <button className="btn sm" disabled={r.busy} onClick={() => void act(l.id, 'reject')}>Отказать</button></span>}
                  {l.status === 'confirmed' && <button className="btn sm" disabled={r.busy} onClick={() => void act(l.id, 'revoke')}>Снять</button>}</td>
              </tr>))}</tbody>
      </table>
    </div>
  );
}
