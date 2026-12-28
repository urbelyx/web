// Название и рисунки, которые видят люди, задаёт сервер (infra: BRAND_NAME и BRAND_DIR), в коде их нет.
// Название caddy подставляет в <meta name="brand">, рисунки отдаёт из /brand/ (deploy/Caddyfile). Без настройки: Urbelyx.
const DEFAULT = 'Urbelyx';

/** Пусто или нетронутая заготовка «{{…}}» (страницу отдал не caddy: разработка, проверки в браузере): обычное название. */
export function brandFrom(raw: string | null | undefined): string {
  const name = raw?.trim() ?? '';
  return name === '' || name.includes('{{') ? DEFAULT : name;
}

export const brand = brandFrom(typeof document === 'undefined' ? null : document.querySelector('meta[name="brand"]')?.getAttribute('content'));
