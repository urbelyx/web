// Формы данных берутся только из договора (src/api/schema.d.ts собирается из contract/openapi.json).
import type { components } from './schema';

type S = components['schemas'];
export type Task = S['Task'];
export type TaskStatus = S['TaskStatus'];
export type TaskHistoryItem = S['TaskHistoryItem'];
export type Me = S['Me'];
export type Person = S['Person'];
export type Service = S['Service'];
export type WorkType = S['WorkType'];
export type HouseService = S['HouseService'];
export type Session = S['Session'];
export type DutyShift = S['DutyShift'];
export type ApiError = S['Error'];
