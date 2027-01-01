import { api } from './client';
import type { HouseService, Person, Service, Task, TaskHistoryItem, TaskStatus, WorkType } from './types';

// Ответ openapi-fetch: данные или ошибка ядра. Ошибку пробрасываем как есть (код и текст).
function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}

const OPEN: TaskStatus[] = ['new', 'assigned', 'in_progress', 'done'];
const FINISHED: TaskStatus[] = ['closed', 'cancelled'];
const MAX_PAGES = 10;

// «Тихие» заявки из прошлого ядро само не отдаёт (quiet=false по умолчанию). Общее число списку не нужно: ядро его не считает (total=false).
async function tasksByStatus(status: TaskStatus[], pages: number, q?: string): Promise<Task[]> {
  const out: Task[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < pages; i++) {
    const page = take(await api.GET('/tasks', { params: { query: { status, limit: 200, cursor, q, total: false } } }));
    out.push(...page.items);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return out;
}

// Открытые заявки целиком, последние 200 закрытых и отменённых и все, где житель ждёт ответа (в том числе давно закрытые).
export async function loadTasks(): Promise<Task[]> {
  const waiting = api.GET('/tasks', { params: { query: { residentWaiting: true, limit: 200, total: false } } }).then((r) => take(r).items);
  const [open, finished, wrote] = await Promise.all([tasksByStatus(OPEN, MAX_PAGES), tasksByStatus(FINISHED, 1), waiting]);
  const seen = new Set([...open, ...finished].map((t) => t.id));
  return [...open, ...finished, ...wrote.filter((t) => !seen.has(t.id))];
}

// Поиск в ядре по всем заявкам, в том числе старым закрытым: номер, адрес, телефон, текст.
export async function searchTasks(q: string): Promise<Task[]> {
  return tasksByStatus([...OPEN, ...FINISHED], 1, q);
}

export interface Directory {
  services: Service[];
  people: Person[];
  workTypes: WorkType[];
  houseService: HouseService[];
}

// Справочники для названий: что нельзя прочитать по правам, остаётся пустым.
export async function loadDirectory(can: (p: string) => boolean): Promise<Directory> {
  const empty = { items: [] };
  const [services, people, workTypes, houseService] = await Promise.all([
    can('services.view') ? api.GET('/services').then(take) : empty,
    can('people.view') ? api.GET('/people').then(take) : empty,
    can('services.view') ? api.GET('/work-types').then(take) : empty,
    can('services.view') ? api.GET('/houses/services').then(take) : empty,
  ]);
  return { services: services.items, people: people.items, workTypes: workTypes.items, houseService: houseService.items };
}

// История заявки: кто, что и когда сделал. Пустой actorName — программа.
export async function loadHistory(taskId: string): Promise<TaskHistoryItem[]> {
  return take(await api.GET('/tasks/{taskId}/history', { params: { path: { taskId } } })).items;
}

// Сколько «тихих» заявок из прошлого скрыто (только число).
export async function loadQuietTotal(): Promise<number> {
  return take(await api.GET('/tasks', { params: { query: { quiet: true, limit: 1 } } })).total ?? 0;
}

// Сотрудники службы: на смене ли и сколько у каждого открытых заявок (считает ядро).
export async function loadWorkload(serviceId: string) {
  return take(await api.GET('/tasks/workload', { params: { query: { serviceId } } })).items;
}

// Доходят ли звонки из СТЭК и сообщения жителей из MAX. stale — нет.
export async function loadConnections() {
  return take(await api.GET('/integration/status')).items;
}
