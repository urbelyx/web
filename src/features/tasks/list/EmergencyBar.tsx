import { isEmergency, UP } from '../model';
import type { TasksState } from '../useTasks';
import { plural } from '../format';

// Одна строка над списком: по какому дому много обращений. Подробности — во вкладке «Аварии».
export function EmergencyBar({ st, onShow }: { st: TasksState; onShow: () => void }) {
  const emg = st.all.filter(isEmergency);
  if (!emg.length || st.tab === 'emg') return null;
  const groups = new Map<string, typeof emg>();
  for (const t of emg) groups.set(t.emergencyGroup ?? t.id, [...(groups.get(t.emergencyGroup ?? t.id) ?? []), t]);
  const [first] = [...groups.values()];
  const t = first![0]!;
  const n = first!.length;
  const more = groups.size > 1 ? ` Ещё домов: ${groups.size - 1}.` : '';
  return (
    <div className="alert" role="status">
      <span><b>{t.emergencyConfirmed ? 'Авария' : 'Возможная авария'}:</b> {t.address.text} — {n} {plural(n, 'обращение', 'обращения', 'обращений')}, {st.names.workType(t.workTypeId).toLowerCase() || t.title.toLowerCase()}{t.escalationLevel ? `, ${UP[t.escalationLevel]}` : ''}.{more}</span>
      <button className="btn" onClick={onShow}>Показать</button>
    </div>
  );
}
