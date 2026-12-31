import { describe, expect, it } from 'vitest';
import { ACTION, actionText, SECTION } from './words';

describe('слова журнала', () => {
  it('новое действие ядра без слов — общая фраза, а не код', () => {
    expect(actionText('tasks.something_new')).toBe('Другое действие: заявки');
    expect(actionText('integration.something_new')).toBe('Другое действие: звонки СТЭК');
    expect(actionText('unknown.thing')).toBe('Другое действие');
    expect(actionText('accounts.card_opened')).toBe('Открыл карточку жителя');
  });

  it('в словах нет кодов, у каждого раздела отбора есть действия', () => {
    for (const [code, text] of Object.entries(ACTION)) expect(text, code).toMatch(/^[А-ЯЁ][^_]+$/);
    for (const [key] of SECTION) expect(Object.keys(ACTION).some((a) => a.startsWith(`${key}.`)), key).toBe(true);
  });
});
