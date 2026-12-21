import { api } from './client';
import type { components } from './schema.d';

// Карточка жителя (лицевой счёт) и дома, привязки жителей из бота (договор 0.30). Телефоны и плательщик — личные данные:
// только на экране, в адрес страницы и журнал браузера не попадают.
type S = components['schemas'];
export type AccountRef = S['AccountRef'];
export type AccountCard = S['AccountCard'];
export type HouseCard = S['HouseCard'];
export type AccountLink = S['AccountLink'];
export type LinkStatus = S['AccountLinkStatus'];
export const PAGE = 50;

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}

export const accountsApi = {
  find: async (q: string, offset: number) => take(await api.GET('/accounts', { params: { query: { q, offset, limit: PAGE } } })),
  card: async (id: string) => take(await api.GET('/accounts/{accountId}', { params: { path: { accountId: id } } })),
  house: async (id: string) => take(await api.GET('/houses/{houseId}/card', { params: { path: { houseId: id } } })),
  links: async (status: LinkStatus) => take(await api.GET('/account-links', { params: { query: { status, limit: PAGE } } })),
  decide: async (id: string, action: 'confirm' | 'reject' | 'revoke') => {
    const path = { params: { path: { linkId: id } } };
    if (action === 'confirm') return take(await api.POST('/account-links/{linkId}/confirm', path));
    if (action === 'reject') return take(await api.POST('/account-links/{linkId}/reject', path));
    return take(await api.POST('/account-links/{linkId}/revoke', path));
  },
};

const RUB = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const rub2 = (n: number) => `${RUB.format(n)} ₽`;
export const day = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('ru-RU') : '—');
const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
export const month = (p: string) => `${MONTHS[Number(p.slice(5, 7)) - 1] ?? ''} ${p.slice(0, 4)}`;
