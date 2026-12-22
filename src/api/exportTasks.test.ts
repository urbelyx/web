import { describe, expect, it } from 'vitest';
import { cell, csv } from './exportTasks';

describe('выгрузка для Excel', () => {
  it('кавычки, точка с запятой и перевод строки берутся в кавычки', () => {
    expect(cell('ул. Учебная; 5')).toBe('"ул. Учебная; 5"');
    expect(cell('сказал "срочно"')).toBe('"сказал ""срочно"""');
    expect(cell('две\nстроки')).toBe('"две\nстроки"');
    expect(cell(null)).toBe('');
  });
  it('текст, похожий на формулу, не запускается', () => {
    expect(cell('=1+1')).toBe("'=1+1");
    expect(cell('-5')).toBe("'-5");
    expect(cell(1405)).toBe('1405');
  });
  it('метка BOM и строки через CRLF', () => {
    expect(csv([['№', 'Адрес'], [1, 'Учебная, 1']])).toBe('\uFEFF№;Адрес\r\n1;Учебная, 1\r\n');
  });
});
