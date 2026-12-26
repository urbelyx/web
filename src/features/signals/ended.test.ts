import { describe, expect, it } from 'vitest';
import type { TaskDanger } from '../../api/signals';
import { endedDangers } from './ended';

const d = (title: string, state: TaskDanger['state'], endedAt: string | null = null, name: string | null = 'Иванова Елена'): TaskDanger =>
  ({ id: `${title}${endedAt}`, kind: 'gas', title, state, foundAt: '2026-12-26T09:00:00Z', at: '2026-12-26T09:00:00Z', places: [], source: 'call', endedAt,
    endedBy: endedAt && name ? { id: name, name } : null, basis: endedAt ? 'Проверили' : null, mergedInto: null });

describe('чем закончилась авария', () => {
  it('сняли вместе — одна строка, порознь — каждый под своим именем', () => {
    expect(endedDangers([d('газ', 'resolved', '2026-12-26T10:00:01.100Z'), d('прорыв', 'resolved', '2026-12-26T10:00:01.200Z')]).map((e) => e.titles)).toEqual([['прорыв', 'газ']]);
    expect(endedDangers([d('газ', 'resolved', '2026-12-26T10:00:00Z'), d('прорыв', 'dismissed', '2026-12-26T10:20:00Z', 'Сафин Р. Р.')]))
      .toMatchObject([{ how: 'dismissed', titles: ['прорыв'], by: 'Сафин Р. Р.' }, { how: 'resolved', titles: ['газ'], by: 'Иванова Елена' }]);
  });
  it('та же опасность была дважды — последнее решение', () => {
    expect(endedDangers([d('газ', 'resolved', '2026-12-26T10:00:00Z'), d('газ', 'resolved', '2026-12-26T12:00:00Z', 'Сафин Р. Р.')])).toMatchObject([{ by: 'Сафин Р. Р.', at: '2026-12-26T12:00:00Z' }]);
  });
  it('идущую, объединённую, закрытую вместе с заявкой решением не называет', () => {
    expect(endedDangers([d('газ', 'active'), d('дым', 'merged', '2026-12-26T10:00:00Z'), d('вода', 'closed', '2026-12-26T10:00:00Z', null)])).toEqual([]);
  });
});
