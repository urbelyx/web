import { errorText } from '../../api/errors';
import { partners } from '../../api/partners';
import type { Person } from '../../api/types';
import { useLoad } from '../../app/useLoad';

/** Где сотрудник оформлен: простая отметка из справочника организаций, на заявки, смены и права не влияет. */
export function Employer({ now, value, set }: { now: Person['employer']; value: string; set: (id: string) => void }) {
  const data = useLoad(() => partners.list());
  const list = data.data ?? [];
  const old = now && !list.some((x) => x.id === now.id) ? now : null;
  return (
    <label>Где оформлен
      <select value={value} disabled={!data.data} onChange={(e) => set(e.target.value)}>
        <option value="">В нашей организации</option>
        {old && <option value={old.id}>{old.title}</option>}
        {list.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
      </select>
      {data.error != null && <small className="t-late">{errorText(data.error)}</small>}
      {data.data && !list.length && <small className="dim">Другие организации добавляются в разделе «Организации».</small>}
    </label>
  );
}
