#!/usr/bin/env node
// Verifica los archivos de traducción (C-07):
//   1. que es.json y en.json sean JSON válido,
//   2. que ambos tengan exactamente las mismas claves (paridad es/en),
//   3. que ningún valor esté vacío,
//   4. que toda clave literal usada en el código exista en los diccionarios.
// Sale con código 1 si encuentra algún problema, para que el CI falle.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const i18nDir = join(root, 'src', 'assets', 'i18n');
const langs = ['es', 'en'];
const errors = [];

function flatten(obj, prefix = '', out = new Map()) {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) flatten(value, path, out);
    else out.set(path, value);
  }
  return out;
}

const dicts = {};
for (const lang of langs) {
  const file = join(i18nDir, `${lang}.json`);
  try {
    dicts[lang] = flatten(JSON.parse(readFileSync(file, 'utf8')));
  } catch (err) {
    errors.push(`${lang}.json no es un JSON válido: ${err.message}`);
  }
}

if (Object.keys(dicts).length === langs.length) {
  const [a, b] = langs;
  for (const key of dicts[a].keys()) if (!dicts[b].has(key)) errors.push(`falta en ${b}.json: ${key}`);
  for (const key of dicts[b].keys()) if (!dicts[a].has(key)) errors.push(`falta en ${a}.json: ${key}`);
  for (const lang of langs) {
    for (const [key, value] of dicts[lang]) {
      if (typeof value !== 'string' || value.trim() === '') errors.push(`valor vacío o no textual en ${lang}.json: ${key}`);
    }
  }

  // Claves literales usadas en plantillas y código: 'a.b' | translate, translate.instant('a.b'), etc.
  const used = new Map();
  const patterns = [
    /['"]([a-z0-9_]+(?:\.[a-z0-9_]+)+)['"]\s*\|\s*translate\b/gi,
    // Solo literales completos: 'a.b' seguido de coma o paréntesis (no prefijos dinámicos como 'a.b_' + x).
    /\b(?:instant|get|stream)\(\s*['"]([a-z0-9_]+(?:\.[a-z0-9_]+)+)['"]\s*[,)]/gi,
  ];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(ts|html)$/.test(name) && !name.endsWith('.spec.ts')) {
        const text = readFileSync(full, 'utf8');
        for (const re of patterns) for (const m of text.matchAll(re)) {
          if (!used.has(m[1])) used.set(m[1], relative(root, full));
        }
      }
    }
  };
  walk(join(root, 'src', 'app'));
  for (const [key, file] of used) {
    if (!dicts[a].has(key)) errors.push(`clave usada en ${file} y no definida: ${key}`);
  }
  console.log(`i18n: ${dicts[a].size} claves en ${a}.json, ${dicts[b].size} en ${b}.json, ${used.size} claves literales usadas en el código`);
}

if (errors.length) {
  console.error(`\ni18n: ${errors.length} problema(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('i18n: OK, paridad es/en completa');
