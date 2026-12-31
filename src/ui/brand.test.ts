import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { brandFrom } from './brand';

describe('название сервера', () => {
  it('берётся из страницы, пустое и нетронутая заготовка дают обычное', () => {
    expect(brandFrom('Ядро')).toBe('Ядро');
    expect(brandFrom('  Наш дом ')).toBe('Наш дом');
    for (const raw of [null, undefined, '', '  ', '{{env `BRAND_NAME` | default `Urbelyx` | html}}']) expect(brandFrom(raw)).toBe('Urbelyx');
  });

  it('страница отдаёт название и во вкладку, и коду панели, с обезвреженными знаками', () => {
    const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const slot = '{{env `BRAND_NAME` | trim | default `Urbelyx` | html}}';
    expect(page).toContain(`<title>${slot}</title>`);
    expect(page).toContain(`<meta name="brand" content="${slot}">`);
  });
});
