import type { Service } from '../../api/types';
import { standIns, type Responsible } from '../../api/standIns';

/** Кто отвечает за каждую службу сейчас. По одному запросу на службу: их единицы. Не ответила одна — остальные видны. */
export async function responsibleOf(services: Service[]): Promise<{ service: Service; now: Responsible | null }[]> {
  const now = await Promise.all(services.map((s) => standIns.responsible(s.id).catch(() => null)));
  return services.map((service, i) => ({ service, now: now[i] ?? null }));
}

/**
 * Предупреждение: в службе вообще нет того, кто вправе принять работу. Временное отсутствие сюда не входит:
 * его видно в «Замещениях». Настройку это не запрещает — службу заводят раньше, чем в неё назначают людей.
 */
export function NoAcceptor({ rows }: { rows: { service: Service; now: Responsible | null }[] }) {
  const empty = rows.filter((r) => r.now && !r.now.acceptors.length).map((r) => r.service.title);
  if (!empty.length) return null;
  return (
    <div className="note" role="status" aria-label="Некому принимать работу">
      <b>Некому принимать работу: {empty.join(', ')}.</b> Нет начальника, заместителя или мастера, которому поручена приёмка. Выполненные заявки останутся незакрытыми.
      Назначьте начальника в разделе «Сотрудники» или заместителя в разделе «Замещения».
    </div>
  );
}
