#!/usr/bin/env node
// Smoke de SSR (C-05 / T-12): levanta el servidor de producción ya compilado y comprueba
// que las rutas públicas responden 200 con el HTML renderizado en el servidor, es decir,
// que un buscador o un enlace compartido ve título, descripción, canónica e idioma sin JS.
//
// También corre axe-core (C-06) sobre el HTML del servidor y falla si hay violaciones
// graves o críticas. El contraste de color no se mide aquí porque jsdom no calcula estilos;
// ese chequeo se hace en un navegador real.
//
// Uso: npm run build && npm run smoke:ssr
// Variables opcionales: SMOKE_PORT (4100), SMOKE_TENANT_SLUG (ruta de un negocio real; requiere API).
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

async function axeViolations(html, url) {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  dom.window.eval(axeSource);
  const result = await dom.window.axe.run(dom.window.document, {
    rules: { 'color-contrast': { enabled: false } },
    resultTypes: ['violations'],
  });
  dom.window.close();
  if (process.env.SMOKE_VERBOSE) {
    const all = result.violations.map((v) => `${v.id}(${v.impact},${v.nodes.length})`).join(' ') || 'ninguna';
    console.log(`      axe ${new URL(url).pathname}: ${result.passes.length} reglas pasan; violaciones: ${all}`);
  }
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

const root = fileURLToPath(new URL('..', import.meta.url));
const serverEntry = `${root}dist/reserwaya/server/server.mjs`;
const port = Number(process.env.SMOKE_PORT ?? 4100);
const base = `http://localhost:${port}`;

// Cada ruta indica qué metadatos debe traer el HTML del servidor.
const routes = [
  { path: '/', title: /ReservaYa/, description: true, canonical: true },
  { path: '/privacidad', title: /Habeas Data/, description: true, canonical: true },
  { path: '/crear-negocio', title: /\S/ },
  { path: '/crear-cuenta', title: /\S/ },
];
if (process.env.SMOKE_TENANT_SLUG) {
  routes.push({ path: `/${process.env.SMOKE_TENANT_SLUG}`, title: /\S/, description: true, canonical: true });
}

if (!existsSync(serverEntry)) {
  console.error(`No existe ${serverEntry}. Ejecuta antes: npm run build`);
  process.exit(1);
}

const server = spawn(process.execPath, [serverEntry], {
  env: { ...process.env, PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d));
server.stderr.on('data', (d) => (serverLog += d));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(base, { redirect: 'manual' });
      return;
    } catch {
      await sleep(500);
    }
  }
  throw new Error(`el servidor SSR no respondió en ${base}\n${serverLog}`);
}

const attr = (html, re) => html.match(re)?.[1]?.trim() ?? '';

async function check(route) {
  const problems = [];
  const res = await fetch(base + route.path, { redirect: 'manual' });
  const html = await res.text();
  if (res.status !== 200) problems.push(`status ${res.status}`);
  if (!/<app-root[^>]*>[\s\S]*?<\/app-root>/.test(html) || /<app-root[^>]*>\s*<\/app-root>/.test(html)) {
    problems.push('app-root vacío: la página no se renderizó en el servidor');
  }
  const title = attr(html, /<title>([^<]*)<\/title>/i);
  if (!route.title.test(title)) problems.push(`title inesperado: "${title}"`);
  const lang = attr(html, /<html[^>]*\slang="([^"]+)"/i);
  if (!['es', 'en'].includes(lang)) problems.push(`html lang inválido: "${lang}"`);
  if (route.description) {
    const desc = attr(html, /<meta[^>]+name="description"[^>]+content="([^"]*)"/i);
    if (desc.length < 20) problems.push('meta description ausente o muy corta');
  }
  if (route.canonical) {
    const canonical = attr(html, /<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i);
    if (!canonical.endsWith(route.path === '/' ? '/' : route.path)) {
      problems.push(`canonical inesperada: "${canonical}"`);
    }
  }
  for (const v of await axeViolations(html, base + route.path)) {
    const where = v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ');
    problems.push(`a11y ${v.impact} ${v.id}: ${v.help} (${v.nodes.length}) en ${where}`);
  }
  return { route: route.path, status: res.status, title, problems };
}

let failed = 0;
try {
  await waitForServer();
  for (const route of routes) {
    const r = await check(route);
    const ok = r.problems.length === 0;
    if (!ok) failed++;
    console.log(`${ok ? 'OK ' : 'ERR'} ${r.status} ${r.route}  ${r.title}`);
    for (const p of r.problems) console.log(`      - ${p}`);
  }
} catch (err) {
  console.error(err.message);
  failed++;
} finally {
  server.kill();
}

if (failed) {
  console.error(`\nsmoke SSR: ${failed} ruta(s) con problemas`);
  process.exit(1);
}
console.log(`\nsmoke SSR: ${routes.length} rutas públicas OK`);
