import { api } from './client';
import type { components } from './schema.d';

// Долги (договор 0.17+): по последнему снимку учётной системы. Без ФИО и номеров лицевых счетов.
export type DebtSummary = components['schemas']['DebtSummary'];
export type HouseDebt = components['schemas']['HouseDebt'];
export type PremiseDebt = components['schemas']['PremiseDebt'];
export interface HouseQuery { minMonths: number; q?: string; serviceId?: string; sort: 'amount' | 'debtors' | 'address'; offset: number }
export interface PremiseQuery { minMonths: number; q?: string; houseId?: string; serviceId?: string; power?: 'off'; newDays?: number; sort: 'amount' | 'months' | 'address' | 'seen'; offset: number }
export const PAGE = 50;

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}
const clean = <T extends object>(q: T) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== '')) as T;

export const debts = {
  summary: async (minMonths: number) => take(await api.GET('/debts/summary', { params: { query: { minMonths } } })),
  houses: async (q: HouseQuery) => take(await api.GET('/debts/houses', { params: { query: { ...clean(q), limit: PAGE } } })),
  premises: async (q: PremiseQuery) => take(await api.GET('/debts/premises', { params: { query: { ...clean(q), limit: PAGE } } })),
  premise: async (premiseId: string) => take(await api.GET('/debts/premises/{premiseId}', { params: { path: { premiseId } } })),
};

const RUB = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
export const rub = (n: number) => `${RUB.format(Math.round(n))} ₽`;
export const months = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? `${n} месяц` : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? `${n} месяца` : `${n} месяцев`);
export const fromMonths = (n: number) => `от ${n} ${n % 10 === 1 && n % 100 !== 11 ? 'месяца' : 'месяцев'}`;
export const accounts = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'счёт' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'счёта' : 'счетов'}`;
