// Слова, которых нет в тексте панели (правила текста — docs/design/predlozhenie.md, DESIGN.md).
// «Заявка», а не «задача»; без пустых вежливостей и восклицаний.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BANNED = [/задач/i, /успешно/i, /\bупс\b/i, /пожалуйста/i, /к сожалению/i, /произошла ошибка/i, /[а-яё]!/i];
const files = execSync('git ls-files src', { encoding: 'utf8' }).split('\n').filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith('schema.d.ts'));
const bad = [];
for (const f of files) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    for (const re of BANNED) if (re.test(line)) bad.push(`${f}:${i + 1}: ${line.trim()}`);
  });
}
if (bad.length) {
  console.error('Запрещённые слова в тексте панели:');
  for (const b of bad) console.error(`  ${b}`);
  process.exit(1);
}
console.log(`Слова в порядке (${files.length} файлов).`);
