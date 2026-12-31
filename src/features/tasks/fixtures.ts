import type { Task } from '../../api/types';

// Выдуманные заявки для проверок. Никаких настоящих адресов и телефонов.
export const NOW = Date.parse('2026-12-20T09:20:00Z');
const min = (m: number) => new Date(NOW + m * 60000).toISOString();

export function task(over: Partial<Task> & { id: string }): Task {
  return {
    orgId: 'org', workTypeId: 'wt-hot', title: 'Нет горячей воды', description: null,
    address: { text: 'ул. Учебная, 1', houseId: 'h1', premise: 'кв. 1', entrance: null },
    applicantPhone: '+7 900 000-00-01', serviceId: 's-jeu1', status: 'new', source: { kind: 'call', externalId: null },
    assigneeId: null, needsAttention: false, attentionReason: null, quiet: false, escalationLevel: 0, escalatedAt: null,
    startedAt: null, dueAt: min(600), externalDueAt: null, receivedAt: min(-10), emergencyGroup: null, emergency: false, externalState: null,
    resultNote: null, createdAt: min(-10), closedAt: null, number: 1, version: 1, resolution: null,
    cancelReason: null, returnReason: null, transferReason: null, wait: null, partnerWork: null, linked: [], ...over,
  } as Task;
}
export { min };
