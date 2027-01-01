import { api } from './client';
import type { Task } from './types';

const PAGES = 50; // до 10 000 заявок за раз

/** Заявки за период по времени поступления, все состояния, без старых «тихих». */
export async function tasksForPeriod(from: Date, to: Date, serviceId?: string, onPage?: (n: number) => void): Promise<{ items: Task[]; cut: boolean }> {
  const items: Task[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < PAGES; i++) {
    const r = await api.GET('/tasks', { params: { query: { from: from.toISOString(), to: to.toISOString(), serviceId, limit: 200, cursor, total: false } } });
    if (r.error !== undefined || !r.data) throw r.error ?? new Error('empty');
    items.push(...r.data.items);
    onPage?.(items.length);
    if (!r.data.nextCursor) return { items, cut: false };
    cursor = r.data.nextCursor;
  }
  return { items, cut: true };
}

/** Ячейка для Excel: точка с запятой — разделитель, кавычки удваиваем; формулы не даём запустить. */
export function cell(v: string | number | null | undefined): string {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function csv(rows: (string | number | null | undefined)[][]): string {
  // BOM — чтобы Excel узнал русские буквы.
  return '\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
