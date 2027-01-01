// Отправка запроса ядру: сколько ждать и что считать ответом. Через неё идут все запросы панели (client.ts).
// Ответ ядра об отказе всегда несёт код. Ошибка без кода пришла не от ядра, а от сервера перед ним: записалось ли действие, неизвестно.

/** Обычный запрос ядро выполняет за доли секунды. */
export const WAIT_MS = 30_000;
/** Снимки, файлы и то, что перебирает много записей. Дольше 120 с запрос к базе не живёт: ядро само его обрывает. */
export const LONG_WAIT_MS = 130_000;
const LONG = [/\/photos\/[^/]+$/, /\/file$/, /\/readings-exports$/, /\/topic-codes$/, /\/tasks\/reassign$/, /\/outages\/[^/]+\/tasks$/];
/** Эти запросы ничего не меняют в работе: их просто повторяют. */
const SAFE = [/\/auth\/login$/, /\/auth\/login\/confirm$/];

const TRY = 'Попробуйте ещё раз.';
const SAME = 'Действие могло уже записаться. Нажмите ещё раз: дважды оно не запишется.';
const CHECK = 'Действие могло уже записаться. Обновите страницу и проверьте, прежде чем повторять.';

/** Ответа ядра нет, и записалось ли действие, неизвестно. Сообщение уже готово для человека. */
export class NoAnswer extends Error {
  readonly code = 'no_answer';
}

function noAnswer(request: Request, why: string): NoAnswer {
  const safe = request.method === 'GET' || SAFE.some((re) => re.test(new URL(request.url).pathname));
  return new NoAnswer(`${why} ${safe ? TRY : request.headers.has('Idempotency-Key') ? SAME : CHECK}`);
}

async function hasCode(response: Response): Promise<boolean> {
  const body = await response.clone().json().catch(() => null) as { code?: unknown } | null;
  return typeof body?.code === 'string';
}

/** Ответ целиком: связь может встать и посреди ответа, предел ожидания действует до последнего байта. */
async function whole(request: Request, signal: AbortSignal): Promise<Response> {
  const r = await fetch(request, { signal });
  const body = await r.arrayBuffer();
  return new Response(body.byteLength ? body : null, { status: r.status, statusText: r.statusText, headers: r.headers });
}

export async function send(request: Request): Promise<Response> {
  const late = new AbortController();
  const path = new URL(request.url).pathname;
  const timer = setTimeout(() => late.abort(), LONG.some((re) => re.test(path)) ? LONG_WAIT_MS : WAIT_MS);
  let r: Response;
  try {
    r = await whole(request, AbortSignal.any([request.signal, late.signal]));
  } catch (e) {
    if (late.signal.aborted) throw noAnswer(request, 'Сервер не ответил вовремя.');
    if (request.signal.aborted || request.method === 'GET') throw e;
    throw noAnswer(request, 'Нет связи с сервером.');
  } finally {
    clearTimeout(timer);
  }
  if (r.ok || await hasCode(r)) return r;
  if (r.status >= 500) throw noAnswer(request, 'Сервер не ответил.');
  // Отказал сервер перед ядром: до ядра запрос не дошёл. Без тела отказ выглядел бы как успех.
  return Response.json({ code: 'not_passed' }, { status: r.status });
}
