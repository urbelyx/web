import { errorText } from '../../api/errors';
import { standing, type HouseStanding } from '../../api/partners';
import { useLoad } from '../../app/useLoad';
import { kindsText } from '../partners/kinds';

type Rec = HouseStanding['records'][number];
const who = (r: Rec) => {
  if (r.partner) return `${r.partner.title}, ${kindsText(r.partner.kinds)}`;
  return r.role === 'own' ? 'наш раздел' : r.role === 'service' ? 'служебный раздел' : 'организации нет в справочнике';
};

/** Есть ли у адреса записи других организаций. Это не противоречие, просто сведения. */
export const hasOthers = (s: HouseStanding) => s.records.some((r) => r.role === 'other');

export function RecordLines({ items }: { items: Rec[] }) {
  return <>{items.map((r, i) => <div key={i} className="line"><span>{r.address}</span><small>{who(r)}{r.live ? '' : ' · не действует'}</small></div>)}</>;
}

// Блок карточки дома: записи СТЭК по адресу, как они есть. Одна своя запись — показывать нечего.
export function HouseRecords({ houseId }: { houseId: string }) {
  const s = useLoad(() => standing.get(houseId));
  if (s.error != null) return <div className="err" role="alert">{errorText(s.error)}</div>;
  if (!s.data || !hasOthers(s.data)) return null;
  return <div className="hist" role="region" aria-label="Записи СТЭК"><h3>Записи СТЭК по этому адресу</h3><RecordLines items={s.data.records} /></div>;
}
