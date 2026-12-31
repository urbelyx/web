import { useEffect, useSyncExternalStore } from 'react';
import { createTask, type HouseRef, type NewTask } from '../../api/admin';
import { errorText } from '../../api/errors';
import type { Task } from '../../api/types';
import { unparsed, type UnparsedMessage } from '../../api/unparsed';

// Черновики новых заявок живут вне экрана: их не стирают ни другая строка, ни другой раздел, ни окончание входа.
// Только в памяти вкладки: в черновике телефон и слова жителя, на диск их не кладём. Чужой черновик не виден никому.

export interface Fields { house: HouseRef | null; addr: string; premise: string; phone: string; text: string; note: string; q: string; wt: string; svc: string }
export interface Draft {
  fields: Fields;
  /** Ключ операции — один на черновик: сколько бы раз ни нажали «Создать», ядро заведёт одну заявку. */
  key: string;
  busy: boolean;
  error: string;
  /** Ответа нет, заявка могла уже появиться. Повторяем ровно эти данные: другие с тем же ключом ядро не примет. */
  sent: NewTask | null;
  /** Заявка уже есть, осталось связать её с сообщением жителя. */
  made: Task | null;
}

const blank = (from: UnparsedMessage | null): Draft => ({
  fields: { house: null, addr: '', premise: '', phone: from?.phone ?? '', text: from?.text?.slice(0, 2000) ?? '', note: '', q: '', wt: '', svc: '' },
  key: crypto.randomUUID(), busy: false, error: '', sent: null, made: null,
});

let owner = '';
let drafts = new Map<string, Draft>();
const watchers = new Set<() => void>();
function put(id: string, d: Draft | null): void {
  drafts = new Map(drafts);
  if (d) drafts.set(id, d); else drafts.delete(id);
  watchers.forEach((w) => w());
}
const watch = (w: () => void) => { watchers.add(w); return () => { watchers.delete(w); }; };

/** Чьи черновики. Вошёл другой сотрудник (или нажали «Выйти») — прежних больше нет. */
export function draftsOf(personId: string): void {
  if (owner === personId) return;
  owner = personId;
  drafts = new Map();
  watchers.forEach((w) => w());
}

/** Номер черновика: у заявки по сообщению жителя свой, у обычной новой — один. */
export const draftId = (from: UnparsedMessage | null) => from?.id ?? 'new';
export const useDraft = (id: string): Draft | undefined => useSyncExternalStore(watch, () => drafts.get(id));
/** Обновить или закрыть вкладку с черновиком: браузер переспросит. */
export function useKeepDrafts(): void {
  const any = useSyncExternalStore(watch, () => drafts.size > 0);
  useEffect(() => {
    if (!any) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', ask);
    return () => removeEventListener('beforeunload', ask);
  }, [any]);
}
export const dropDraft = (id: string) => put(id, null);

const isBlank = (f: Fields) => !f.house && ![f.addr, f.premise, f.phone, f.text, f.note, f.q, f.wt, f.svc].some((x) => x.trim());

export function setFields(from: UnparsedMessage | null, change: Partial<Fields>): void {
  const id = draftId(from);
  const d = drafts.get(id) ?? blank(from);
  const fields = { ...d.fields, ...change };
  put(id, !from && isBlank(fields) ? null : { ...d, fields, error: '' });
}

/** Что показать в форме: черновик, а пока его нет — пустые поля или слова жителя. */
export const fieldsOf = (d: Draft | undefined, from: UnparsedMessage | null): Fields => (d ?? blank(from)).fields;

/** Связать новую заявку с сообщением жителя, по которому её завели. Ответ — что сказать диспетчеру. */
async function linkMessage(messageId: string, t: Task): Promise<string> {
  const linked = await unparsed.close(messageId, { taskId: t.id }).catch((e: unknown) => {
    throw Object.assign(new Error(`Заявка №${t.number} создана, но сообщение жителя к ней не приложено: ${errorText(e)} Нажмите ещё раз, вторая заявка не появится.`), { code: 'not_linked' });
  });
  return linked ? `Заявка №${t.number} создана, жителю отправлен номер` : `Заявка №${t.number} создана. Сообщение к этому времени уже закрыли: проверьте, нет ли второй заявки`;
}

/** Отказы до самой заявки: они ничего не говорят о том, дошла ли прошлая отправка. */
const NOT_ABOUT_TASK = ['unauthorized', 'too_many_requests', 'second_factor_required', 'second_factor_setup_required', 'internal'];
const codeOf = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? String(e.code) : '');
const unsure = (e: unknown, before: boolean) => codeOf(e) === 'no_answer' || (before && NOT_ABOUT_TASK.includes(codeOf(e)));

/**
 * Создать заявку по черновику. Черновик стирается только после ответа ядра. null — не вышло, причина в черновике.
 * Второе нажатие, пока идёт первое, ничего не отправляет, даже если форму закрыли и открыли снова.
 */
export async function sendDraft(from: UnparsedMessage | null, body: NewTask): Promise<{ text: string; task: Task } | null> {
  const id = draftId(from);
  const who = owner;
  const d = drafts.get(id) ?? blank(from);
  if (d.busy) return null;
  let now: Draft = { ...d, busy: true, error: '' };
  // Пока ждали ответа, могли выйти из панели: чужому сотруднику этот черновик не возвращаем.
  const save = (next: Draft | null) => { if (owner === who) put(id, next); };
  save(now);
  const sent = d.sent ?? body;
  try {
    const task = d.made ?? await createTask(sent, d.key);
    now = { ...now, made: task, sent: null };
    const text = from ? await linkMessage(from.id, task) : `Заявка №${task.number} создана`;
    save(null);
    return { text, task };
  } catch (e) {
    save({ ...now, busy: false, error: errorText(e), sent: !now.made && unsure(e, !!d.sent) ? sent : null });
    return null;
  }
}
