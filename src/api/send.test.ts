import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Task } from './types';

// Вместо ядра отвечает шлюз: пустые 502 и 504, страница вместо ответа, тишина. Ни одно действие не должно выглядеть сделанным.
let answer: (r: Request, signal: AbortSignal) => Promise<Response>;
let sent: Request[] = [];
const NodeRequest = globalThis.Request;
beforeEach(() => {
  sent = [];
  vi.stubGlobal('Request', class extends NodeRequest {
    constructor(u: string | URL | Request, init?: RequestInit) { super(typeof u === 'string' ? new URL(u, 'http://panel.test') : u, init); }
  });
  vi.stubGlobal('fetch', (r: Request, init: { signal: AbortSignal }) => { sent.push(r); return answer(r, init.signal); });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules(); });

const empty = (status: number) => async () => new Response(null, { status, headers: { 'Content-Length': '0' } });
const silent = (_: Request, signal: AbortSignal) => new Promise<Response>((_ok, no) => { signal.addEventListener('abort', () => no(signal.reason)); });
const t = { id: 't1', version: 3 } as Task;

/** Все действия панели, у которых нет данных в ответе: раньше пустая ошибка шлюза считалась успехом. */
async function writes(): Promise<[string, () => Promise<unknown>][]> {
  const { actions } = await import('../features/tasks/actions/run');
  const { admin, houses } = await import('./admin');
  const { devices } = await import('./devices');
  const p = await import('./partners');
  const { secondFactor } = await import('./secondFactor');
  const { sessions } = await import('./sessions');
  const { failed } = await import('./failed');
  const { staff } = await import('./staff');
  const { staffWork } = await import('./staffWork');
  const { unparsed } = await import('./unparsed');
  return [
    ['назначить', () => actions.assign(t, 'key-12345', 'p1')], ['начать', () => actions.start(t, 'key-12345')], ['отменить', () => actions.cancel(t, 'key-12345', 'x')],
    ['передать', () => actions.transfer(t, 'key-12345', 's', 'x')], ['закрыть', () => actions.confirm(t, 'key-12345')], ['продолжить', () => actions.resume(t, 'key-12345')],
    ['отложить', () => actions.wait(t, 'key-12345', { reason: 'material', until: '2027-01-02', note: '' })], ['разделить', () => actions.split(t, 'key-12345', 'w', 'x')],
    ['сотрудник', () => admin.updatePerson('p', {})], ['смена', () => admin.addShift('s', 'p', 'a', 'b')], ['чьи дома', () => houses.setLinks([])],
    ['телефон сотрудника', () => devices.approve('p', 'd')], ['организация', () => p.partners.update('p', {})], ['передать организации', () => p.refer(t, 'key-12345', {} as never)],
    ['второй шаг', () => secondFactor.confirm('123456')], ['чужой вход', () => sessions.endAll('p')], ['повтор жителю', () => failed.retry('m')],
    ['отсутствие', () => staff.removeAbsence('a')], ['отвязать MAX', () => staffWork.unlinkMax('p')], ['сообщение жителя', () => unparsed.close('m', {} as never)],
  ];
}

it.each([
  ['пустой 502', empty(502)], ['пустой 504', empty(504)], ['пустой 503 без длины', async () => new Response('', { status: 503 })],
  ['страница шлюза', async () => new Response('<h1>Bad Gateway</h1>', { status: 502 })], ['чужой JSON', async () => Response.json({ error: 'x' }, { status: 500 })],
])('%s: ни одно действие не выглядит сделанным, повтор возможен с тем же ключом', async (_, how) => {
  answer = how;
  const { unsure } = await import('./errors');
  for (const [name, act] of await writes()) {
    const e: unknown = await act().then(() => null, (x: unknown) => x);
    expect(e, name).toMatchObject({ code: 'no_answer' });
    expect(unsure(e), name).toBe(true);
  }
});

it('отказ без тела от сервера перед ядром — тоже не успех, но действие точно не записано', async () => {
  answer = empty(413);
  const { unsure } = await import('./errors');
  for (const [name, act] of await writes()) {
    const e: unknown = await act().then(() => null, (x: unknown) => x);
    expect(e, name).toMatchObject({ code: 'not_passed' });
    expect(unsure(e), name).toBe(false);
  }
});

it('ответы самого ядра доходят как были', async () => {
  const { actions } = await import('../features/tasks/actions/run');
  answer = async () => Response.json({ code: 'stale_version', message: 'Заявку уже изменили' }, { status: 409 });
  await expect(actions.start(t, 'key-12345')).rejects.toEqual({ code: 'stale_version', message: 'Заявку уже изменили' });
  answer = async () => Response.json({ code: 'internal', message: 'Ошибка сервера' }, { status: 500 });
  await expect(actions.start(t, 'key-12345')).rejects.toMatchObject({ code: 'internal' });
  answer = async () => new Response(null, { status: 204 });
  await expect(actions.start(t, 'key-12345')).resolves.toBeUndefined();
});

it('ядро зависло: ждём не дольше предела, и текст говорит, что действие могло записаться', async () => {
  vi.useFakeTimers();
  answer = silent;
  const { actions } = await import('../features/tasks/actions/run');
  const { admin } = await import('./admin');
  const { WAIT_MS } = await import('./send');
  const run = [actions.assign(t, 'key-12345', 'p1'), admin.addShift('s', 'p', 'a', 'b'), admin.people()].map((p) => p.then(() => '', (e: Error) => e.message));
  await vi.advanceTimersByTimeAsync(WAIT_MS - 1);
  expect(vi.getTimerCount()).toBe(3);
  await vi.advanceTimersByTimeAsync(1);
  const [keyed, plain, read] = await Promise.all(run);
  expect(keyed).toContain('могло уже записаться. Нажмите ещё раз: дважды оно не запишется');
  expect(plain).toContain('могло уже записаться. Обновите страницу и проверьте');
  expect(read).toBe('Сервер не ответил вовремя. Попробуйте ещё раз.');
});

it('ответ начался и замер: предел действует и на него', async () => {
  vi.useFakeTimers();
  answer = async (_, signal) => new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array([123])); signal.addEventListener('abort', () => c.error(signal.reason)); } }));
  const { actions } = await import('../features/tasks/actions/run');
  const { WAIT_MS } = await import('./send');
  const end = actions.start(t, 'key-12345').then(() => null, (e: unknown) => e);
  await vi.advanceTimersByTimeAsync(WAIT_MS);
  expect(await end).toMatchObject({ code: 'no_answer' });
});

it('снимки и файлы ждём дольше обычного', async () => {
  vi.useFakeTimers();
  answer = silent;
  const { reports } = await import('./reports');
  const { LONG_WAIT_MS, WAIT_MS } = await import('./send');
  let over = false;
  const end = reports.photo('r', 'f', 'full').then(() => null, () => { over = true; });
  await vi.advanceTimersByTimeAsync(WAIT_MS * 2);
  expect(over).toBe(false);
  await vi.advanceTimersByTimeAsync(LONG_WAIT_MS - WAIT_MS * 2);
  await end;
  expect(over).toBe(true);
});

it('повтор после неясного ответа идёт с прежним ключом, пока ядро не ответит про само действие', async () => {
  const { unsure } = await import('./errors');
  expect(unsure({ code: 'too_many_requests' }, true)).toBe(true);
  expect(unsure({ code: 'too_many_requests' })).toBe(false);
  expect(unsure({ code: 'stale_version' }, true)).toBe(false);
  expect(unsure({ code: 'busy', message: 'Сервер занят' })).toBe(true);
  expect(unsure(new TypeError('x'))).toBe(true);
});
