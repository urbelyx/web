import type { Outage, OutageEvent, OutagePlace, PlaceInput } from '../../api/outages';

type Resource = Outage['resource'];
type SourceKind = Outage['source']['kind'];

export const RESOURCE: Record<Resource, string> = {
  cold_water: 'Холодная вода', hot_water: 'Горячая вода', heating: 'Отопление', electricity: 'Электричество', gas: 'Газ',
};
export const KIND: Record<Outage['kind'], string> = { planned: 'Плановое', emergency: 'Аварийное' };
// ПТО и приборы учёта пока не подключены: показываем, если запись пришла оттуда, но выбрать нельзя.
export const SOURCE: Record<SourceKind, string> = {
  dispatcher: 'Диспетчерская', accounting: 'СТЭК', resident: 'Жители', supplier: 'Поставщик ресурса', production: 'ПТО', metering: 'Приборы учёта', other: 'Другое',
};

export function stateOf(o: Outage): [string, string] {
  if (o.state === 'draft') return ['Ждёт подтверждения', 'b-need'];
  if (o.state === 'finished') return ['Восстановлено', 'b-done'];
  if (o.state === 'cancelled') return ['Отменено', 'b-canc'];
  if (o.overdue) return ['Срок прошёл', 'b-emg'];
  if (o.places.some((p) => !p.confirmed)) return ['Есть новые места', 'b-need'];
  return o.active ? ['Действует', 'b-work'] : ['Запланировано', 'b-new'];
}

export const day = (iso: string | null | undefined) =>
  (iso ? new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null);

export const partText = (p: { part: OutagePlace['part']; name: string | null }) =>
  (p.part === 'house' ? 'весь дом' : p.part === 'entrance' ? `подъезд ${p.name}` : `стояк ${p.name}`);

/** Места по домам — в порядке, в котором их прислало ядро. */
export function byHouse(places: OutagePlace[]): { houseId: string; address: string; places: OutagePlace[] }[] {
  const out = new Map<string, { houseId: string; address: string; places: OutagePlace[] }>();
  for (const p of places) {
    const h = out.get(p.houseId) ?? { houseId: p.houseId, address: p.addressText, places: [] };
    h.places.push(p);
    out.set(p.houseId, h);
  }
  return [...out.values()];
}

/** Отмеченные места — в виде, который принимает ядро. Весь дом — без подъездов и стояков, отдельной строкой. */
export function toInput(places: OutagePlace[]): PlaceInput[] {
  const out: PlaceInput[] = [];
  for (const h of byHouse(places)) {
    if (h.places.some((p) => p.part === 'house')) { out.push({ houseId: h.houseId }); continue; }
    const of = (part: OutagePlace['part']) => h.places.filter((p) => p.part === part).map((p) => p.name ?? '');
    const [entrances, risers] = [of('entrance'), of('riser')];
    out.push({ houseId: h.houseId, ...(entrances.length && { entrances }), ...(risers.length && { risers }) });
  }
  return out;
}

const two = (n: number) => String(n).padStart(2, '0');
/** Значение для поля «дата и время» и обратно. Время — местное, как на компьютере диспетчера. */
export function toField(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}
export const fromField = (v: string): string | null => (v ? new Date(v).toISOString() : null);

export const words = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

const ACTION: Record<string, string> = {
  registered: 'Зарегистрировано', updated: 'Исправлено', places_added: 'Добавлены места', confirmed: 'Подтверждено', terms: 'Изменены сроки или причина',
  restored: 'Восстановлено частично', finished: 'Восстановлено, отключение завершено', cancelled: 'Отменено',
  overdue: 'Срок прошёл, нужно уточнить', tasks_linked: 'Связаны обращения',
};
const FIELD: Record<string, string> = {
  resource: 'ресурс', kind: 'вид', reason: 'причина', sourceKind: 'источник', sourceNote: 'кто сообщил', serviceId: 'служба',
  plannedStartAt: 'начало по плану', actualStartAt: 'началось', plannedEndAt: 'срок', actualEndAt: 'восстановлено',
};

function shown(field: string, v: string | null): string {
  if (!v) return 'не указано';
  if (field.endsWith('At')) return day(v)!;
  if (field === 'resource') return RESOURCE[v as Resource] ?? v;
  if (field === 'kind') return KIND[v as Outage['kind']] ?? v;
  if (field === 'sourceKind') return SOURCE[v as SourceKind] ?? v;
  return v;
}

export function eventText(e: OutageEvent): string {
  const changes = e.changes.map((c) => `${FIELD[c.field] ?? c.field}: ${c.from ? `${shown(c.field, c.from)} → ` : ''}${shown(c.field, c.to)}`);
  return [ACTION[e.action] ?? e.action, (e.places ?? []).join('; '), changes.join('; '), e.note].filter(Boolean).join('. ');
}

