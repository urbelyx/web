import type { Page, Route } from '@playwright/test';
import type { AdminMock } from './mockAdmin';

// Выдуманные словари звонков СТЭК поверх mockAdmin (вызывать после него: этот обработчик проверяется первым).
export async function mockCalls(page: Page, m: AdminMock) {
  const topics = [{ connector: 'accounting', topicCode: 'ГВС', workTypeId: 'w1' }];
  const unknown = [
    { connector: 'accounting', topicCode: 'ГВС', topicText: 'Горячая вода', calls: 40, openTasks: 0, lastAt: '2026-12-19T08:00:00Z' },
    { connector: 'accounting', topicCode: 'Лифт', topicText: 'Лифт', calls: 3, openTasks: 2, lastAt: '2026-12-20T08:00:00Z' },
  ];
  const routes = [{ connector: 'accounting', routedTo: 'Аварийная', serviceId: 's2', priority: true }];
  const hints = [
    { pattern: 'теч', label: 'Течь', workTypeId: null },
    { pattern: 'нет г', label: 'Нет горячей воды', workTypeId: 'w1' },
  ];
  const settings = { honorDispatcherClosed: false, emergencyThreshold: 3, emergencyWindowMinutes: 60 };
  const handle = async (route: Route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, '');
    const method = route.request().method();
    const body = route.request().postDataJSON?.() ?? null;
    m.calls.push({ method, path, body });
    const json = (b: unknown, status = 200) => route.fulfill({ status, json: b });
    if (path === '/integration/topic-codes/unknown') return json({ items: unknown });
    if (path === '/integration/topic-codes' && method === 'GET') return json({ items: topics });
    if (path === '/integration/topic-codes') { topics.splice(0, topics.length, ...body.items); return json({ items: topics, applied: 2 }); }
    if (path === '/integration/route-codes' && method === 'GET') return json({ items: routes });
    if (path === '/integration/route-codes') { routes.splice(0, routes.length, ...body.items); return json({ items: routes }); }
    if (path === '/integration/topic-hints' && method === 'GET') return json({ items: hints });
    if (path === '/integration/topic-hints') {
      if (body.items.some((h: { pattern: string }) => h.pattern.includes('(.*)+'))) return json({ code: 'bad_pattern', message: 'Правило 3: образец может надолго занять сервер' }, 400);
      hints.splice(0, hints.length, ...body.items); return json({ items: hints });
    }
    if (path === '/integration/topic-hints/check') return json({ items: body.items.map((i: { text: string }) => ({ label: /теч/i.test(i.text) ? 'Течь' : null })) });
    if (path === '/settings' && method === 'GET') return json(settings);
    if (path === '/settings') { Object.assign(settings, body); return json(settings); }
    return route.fallback();
  };
  await page.route('**/api/integration/**', handle);
  await page.route('**/api/settings', handle);
}
