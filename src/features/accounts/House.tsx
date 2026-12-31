import { accountsApi, day, rub2 } from '../../api/accounts';
import { errorText } from '../../api/errors';
import { useLoad } from '../../app/useLoad';
import { HouseRecords } from '../houses/Records';
import { HouseTalk } from './HouseTalk';

// Карточка дома: без личных данных, только числа и заявки.
export function House({ id, onBack }: { id: string; onBack: () => void }) {
  const h = useLoad(() => accountsApi.house(id));
  const d = h.data;
  if (h.error != null) return <div className="in"><div className="err" role="alert">{errorText(h.error)}</div></div>;
  if (!d) return <div className="in"><div className="empty">Загрузка…</div></div>;
  return (
    <div className="in">
      <div className="no"><button className="lnk" onClick={onBack}>‹ к лицевому счёту</button></div>
      <h2>{d.address}</h2>
      <dl>
        <dt>Участок</dt><dd>{d.serviceName ?? '—'}</dd>
        <dt>Этажей</dt><dd>{d.floors ?? '—'}</dd><dt>Подъездов</dt><dd>{d.entrances ?? '—'}</dd><dt>Год</dt><dd>{d.builtYear ?? '—'}</dd>
        <dt>Лицевых счетов</dt><dd>{d.accounts}</dd>
        <dt>Должники</dt><dd>{d.debtors.accounts ? `${d.debtors.accounts} сч.${d.debtors.amount == null ? '' : `, всего ${rub2(d.debtors.amount)}`}` : 'нет'}</dd>
        <dt>Поверка просрочена</dt><dd className={d.metersOverdue ? 't-late' : ''}>{d.metersOverdue} счётчиков</dd>
        <dt>Открытых заявок</dt><dd>{d.openTasks}</dd>
      </dl>
      {d.tasks.length > 0 && <div className="hist"><h3>Последние заявки</h3>
        {d.tasks.map((t) => <div key={t.id} className="line"><span>{t.number ? `№${t.number}` : '—'} {day(t.createdAt)}</span><span>{t.title}</span></div>)}</div>}
      <HouseRecords houseId={id} />
      <HouseTalk houseId={id} />
    </div>
  );
}
