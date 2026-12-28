import { expect, it } from 'vitest';
import { errorText } from './errors';

it('свой текст об устаревшей карточке не скрывает, что слова об опасности услышаны', () => {
  const stale = { code: 'stale_version', message: 'Заявку уже изменили' };
  expect(errorText(stale)).not.toContain('сигнал об аварии');
  expect(errorText({ ...stale, dangerHeard: true })).toContain('сигнал об аварии отправлен');
});
