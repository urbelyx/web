import { api } from './client';
import type { HouseService, Person, Service, Task, TaskStatus, WorkType } from './types';

// Ответ openapi-fetch: данные или ошибка ядра. Ошибку пробрасываем как есть (код и текст).
function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}

const OPEN: TaskStatus[] = ['new', 'assigned', 'in_progress', 'done'];
const MAX_PAGES = 10;

async function tasksByStatus(status: TaskStatus, pages: number): Promise<Task[]> {
  const out: Task[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < pages; i++) {
    const page = take(await api.GET('/tasks', { params: { query: { status, limit: 200, cursor } } }));
    out.push(...page.items);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return out;
}

// Открытые заявки целиком и последние закрытые/отменённые (первая страница).
export async function loadTasks(): Promise<Task[]> {
  const open = await Promise.all(OPEN.map((s) => tasksByStatus(s, MAX_PAGES)));
  const finished = await Promise.all((['closed', 'cancelled'] as TaskStatus[]).map((s) => tasksByStatus(s, 1)));
  return [...open.flat(), ...finished.flat()];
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
