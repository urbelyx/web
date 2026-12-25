import type { PartnerKind } from '../../api/partners';

/** Функции организаций. Управляющей считается только та, у кого отмечено «управляет домами». */
export const KINDS: [PartnerKind, string][] = [
  ['management', 'управляет домами'], ['maintenance', 'обслуживает дома'], ['supply', 'поставляет ресурсы'],
  ['billing', 'расчёты и квитанции'], ['contractor', 'подрядчик'], ['other', 'прочее'],
];
const TEXT = Object.fromEntries(KINDS) as Record<PartnerKind, string>;
export const kindsText = (kinds: PartnerKind[]) => kinds.map((k) => TEXT[k]).join(', ') || 'функция не подтверждена';
