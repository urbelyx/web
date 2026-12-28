import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Сервер панели (deploy/Caddyfile) не пускает запросы программ, но не должен закрыть ни одного запроса человека.
// Список сверяется с договором: появится новая операция программы или человека — проверка скажет, что поправить.
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const words = (line: RegExp) => (line.exec(read('deploy/Caddyfile').split('@programs {')[1]!)?.[1] ?? '').trim().split(/\s+/);
const closed = words(/^\s*path (.+)$/m);
const open = words(/^\s*not path (.+)$/m);
const fits = (path: string, list: string[]) => list.some((p) => (p.endsWith('*') ? path.startsWith(p.slice(0, -1)) : path === p));

const PROGRAMS = ['agent', 'messenger', 'assistant'];
const rights = JSON.parse(read('contract/rights.json')) as { roles: { code: string; grants: { permission: string }[] }[] };
const holders = (permission: string) => rights.roles.filter((r) => r.grants.some((g) => g.permission === permission)).map((r) => r.code);
const api = JSON.parse(read('contract/openapi.json')) as { paths: Record<string, Record<string, { operationId?: string; 'x-permission'?: string }>> };

it('через панель закрыты все запросы программ и ни одного запроса человека', () => {
  const wrong: string[] = [];
  let programs = 0;
  for (const [path, ops] of Object.entries(api.paths)) {
    for (const [method, op] of Object.entries(ops)) {
      if (!op.operationId) continue;
      const who = holders(op['x-permission'] ?? '');
      const byProgram = who.length > 0 && who.every((r) => PROGRAMS.includes(r));
      const shut = fits(`/api${path}`, closed) && !fits(`/api${path}`, open);
      if (byProgram) programs += 1;
      if (byProgram !== shut) wrong.push(`${method.toUpperCase()} ${path}: ${byProgram ? 'запрос программы открыт' : 'запрос человека закрыт'}`);
    }
  }
  // POST /ai/suggestions: тем же адресом люди читают подсказки, поэтому он открыт; ключ помощника там всё равно нужен.
  expect(wrong).toEqual(['POST /ai/suggestions: запрос программы открыт']);
  expect(programs).toBeGreaterThan(15);
});
