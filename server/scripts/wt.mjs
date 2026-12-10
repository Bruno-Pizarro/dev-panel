#!/usr/bin/env node
// Trabajo en paralelo con `git worktree`: una carpeta por ticket en <proyectos>/_wt/<ticket>/<repo>.
// Plan y reglas: docs/PLAN_PARALELO.md. Variables: WT_PROJECTS (carpeta de repos), WT_LOCK (turno de tests).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';

const PROJECTS = resolve(process.env.WT_PROJECTS || '/root/projects');
const ROOT = join(PROJECTS, '_wt');
const LOCK = process.env.WT_LOCK || join(tmpdir(), 'wt-tests.lock');
const DEPENDENCY_FILES = ['package.json', 'yarn.lock', 'package-lock.json'];
/** Enlaces que crea `crear`; son lo único que `limpiar` quita a mano. */
const LINKS = ['node_modules', '.env'];

const USAGE = `Uso:
  wt crear <ticket> <rama> <base> <repo...> [--si]   crea las carpetas del ticket (pide confirmación)
  wt lista                                           tickets abiertos y estado de sus repos
  wt test <ticket> <repo> -- <comando...>            corre el comando con el turno único de tests
  wt limpiar <ticket>                                quita las carpetas si no hay nada sin commitear (las ramas quedan)`;

class Failure extends Error {}
const fail = (message) => {
  throw new Failure(message);
};

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const gitOk = (cwd, ...args) => spawnSync('git', ['-C', cwd, ...args], { stdio: 'ignore' }).status === 0;

const safeName = (value, what) => (/^[A-Za-z0-9][\w.-]*$/.test(value ?? '') && !value.includes('..') ? value : fail(`${what} inválido: «${value ?? ''}»`));

const sameFile = (a, b) => (existsSync(a) && existsSync(b) ? readFileSync(a).equals(readFileSync(b)) : existsSync(a) === existsSync(b));

/** Qué se hará con la rama en un repo, sin tocar nada todavía. */
const planBranch = (main, branch, base) => {
  const inUse = git(main, 'worktree', 'list', '--porcelain').split('\n').includes(`branch refs/heads/${branch}`);
  if (inUse) fail(`La rama ${branch} ya está abierta en otra carpeta de ${main}`);
  if (gitOk(main, 'show-ref', '--verify', '--quiet', `refs/heads/${branch}`)) return { text: 'usa la rama local', args: [branch] };
  if (gitOk(main, 'show-ref', '--verify', '--quiet', `refs/remotes/origin/${branch}`)) return { text: `crea la rama siguiendo origin/${branch}`, args: ['--track', '-b', branch], from: `origin/${branch}` };
  const from = [`origin/${base}`, base].find((ref) => gitOk(main, 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`));
  if (!from) fail(`No existe la base ${base} en ${main}`);
  return { text: `crea la rama NUEVA desde ${from}`, args: ['--no-track', '-b', branch], from };
};

/** Un enlace que git no ignora podría terminar commiteado: se excluye en el repo antes de usarlo. */
const ensureIgnored = (folder, name) => {
  if (gitOk(folder, 'check-ignore', '-q', name)) return;
  const exclude = resolve(folder, git(folder, 'rev-parse', '--git-common-dir'), 'info', 'exclude');
  mkdirSync(join(exclude, '..'), { recursive: true });
  const current = existsSync(exclude) ? readFileSync(exclude, 'utf8') : '';
  writeFileSync(exclude, `${current}${current && !current.endsWith('\n') ? '\n' : ''}/${name}\n`);
};

const link = (main, folder, name) => {
  symlinkSync(join(main, name), join(folder, name));
  ensureIgnored(folder, name);
};

const prepare = (main, folder) => {
  const notes = [];
  if (existsSync(join(folder, 'package.json'))) {
    if (!existsSync(join(main, 'node_modules'))) notes.push('sin node_modules en la carpeta principal: correr «yarn install --frozen-lockfile» acá');
    else if (DEPENDENCY_FILES.every((file) => sameFile(join(main, file), join(folder, file)))) {
      link(main, folder, 'node_modules');
      notes.push('node_modules enlazado');
    } else notes.push('las dependencias difieren de la carpeta principal: correr «yarn install --frozen-lockfile» acá');
  }
  // Solo si la rama no lo trae: no se copian claves, se enlaza el original.
  if (!existsSync(join(folder, '.env')) && existsSync(join(main, '.env'))) {
    link(main, folder, '.env');
    notes.push('.env enlazado al original (editarlo acá modifica el de siempre)');
  }
  return notes;
};

const confirm = async (question) => {
  if (!process.stdin.isTTY) fail('Sin terminal interactiva: confirmá con el usuario y repetí el comando con --si');
  const reader = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await reader.question(`${question} [s/N] `);
  reader.close();
  return /^s[ií]?$/i.test(answer.trim());
};

const rules = (ticket, repos) => `# Ticket ${ticket} (carpeta de trabajo en paralelo)

Repos: ${repos.join(', ')}.

Reglas para quien trabaje acá:
- Trabajar solo dentro de esta carpeta; no tocar las carpetas principales de ${PROJECTS}.
- No cambiar de rama, no pushear, no levantar servicios.
- Tests pesados con turno: \`wt test ${ticket} <repo> -- <comando>\`.
- No abrir ni editar los .env (pueden ser enlaces a los originales).
- No usar \`git stash\`: la pila se comparte entre todas las carpetas.
`;

const create = async (args) => {
  const yes = args.includes('--si');
  const [ticket, branch, base, ...repos] = args.filter((arg) => arg !== '--si');
  safeName(ticket, 'Ticket');
  if (!branch || !base || repos.length === 0) fail(USAGE);
  if (!gitOk(PROJECTS, 'check-ref-format', '--branch', branch) && !/^[\w./-]+$/.test(branch)) fail(`Rama inválida: ${branch}`);
  const plan = repos.map((repo) => {
    const main = join(PROJECTS, safeName(repo, 'Repo'));
    if (!existsSync(join(main, '.git'))) fail(`${repo} no es un repo de ${PROJECTS}`);
    const folder = join(ROOT, ticket, repo);
    if (existsSync(folder)) fail(`Ya existe ${folder}`);
    return { repo, main, folder, step: planBranch(main, branch, base) };
  });
  console.log(`Ticket ${ticket}, rama ${branch}:`);
  for (const { repo, folder, step } of plan) console.log(`  ${repo}: ${step.text} → ${folder}`);
  if (!yes && !(await confirm('¿Crear?'))) return console.log('No se creó nada.');
  mkdirSync(join(ROOT, ticket), { recursive: true });
  for (const { repo, main, folder, step } of plan) {
    git(main, 'worktree', 'add', '--quiet', ...(step.from ? [...step.args, folder, step.from] : [folder, ...step.args]));
    console.log(`✔ ${repo}: ${prepare(main, folder).join('; ') || 'lista'}`);
  }
  writeFileSync(join(ROOT, ticket, 'LEEME.md'), rules(ticket, repos));
  console.log(`Listo: ${join(ROOT, ticket)}`);
};

const folders = (path) => (existsSync(path) ? readdirSync(path, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name) : []);

const status = (folder) => ({
  branch: git(folder, 'branch', '--show-current') || '(sin rama)',
  dirty: git(folder, 'status', '--porcelain').split('\n').filter(Boolean).length,
  unpushed: Number(git(folder, 'rev-list', '--count', 'HEAD', '--not', '--remotes')),
});

const list = () => {
  const tickets = folders(ROOT);
  if (tickets.length === 0) return console.log('No hay tickets en paralelo.');
  for (const ticket of tickets) {
    console.log(`#${ticket}`);
    for (const repo of folders(join(ROOT, ticket))) {
      const { branch, dirty, unpushed } = status(join(ROOT, ticket, repo));
      console.log(`  ${repo.padEnd(16)} ${branch} · ${dirty} sin commitear · ${unpushed} sin pushear`);
    }
  }
};

const test = (args) => {
  const separator = args.indexOf('--');
  const [ticket, repo] = args;
  const command = separator === -1 ? [] : args.slice(separator + 1);
  if (separator !== 2 || command.length === 0) fail(USAGE);
  const folder = join(ROOT, safeName(ticket, 'Ticket'), safeName(repo, 'Repo'));
  if (!existsSync(folder)) fail(`No existe ${folder}`);
  if (spawnSync('flock', ['--nonblock', LOCK, 'true'], { stdio: 'ignore' }).status !== 0) console.error('Otro test está corriendo: esperando el turno…');
  const result = spawnSync('flock', [LOCK, ...command], { cwd: folder, stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
};

const clean = (args) => {
  const ticket = safeName(args[0], 'Ticket');
  const base = join(ROOT, ticket);
  const repos = folders(base);
  if (repos.length === 0) fail(`No hay carpetas para ${ticket}`);
  // Primero se revisa todo: o se limpia entero o no se toca nada.
  const dirty = repos.filter((repo) => status(join(base, repo)).dirty > 0);
  if (dirty.length) fail(`Hay cambios sin commitear en: ${dirty.join(', ')}. No se borró nada.`);
  for (const repo of repos) {
    const folder = join(base, repo);
    // `unlink` quita el enlace, nunca lo enlazado. Una carpeta real (instalación propia) la borra git por estar ignorada.
    for (const name of LINKS) {
      const path = join(folder, name);
      if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) unlinkSync(path);
    }
    git(join(PROJECTS, repo), 'worktree', 'remove', folder);
    console.log(`✔ ${repo} quitado (la rama queda)`);
  }
  if (existsSync(join(base, 'LEEME.md'))) unlinkSync(join(base, 'LEEME.md'));
  if (readdirSync(base).length === 0) rmdirSync(base);
};

const [command, ...args] = process.argv.slice(2);
const commands = { crear: create, lista: list, test, limpiar: clean };
try {
  if (!commands[command]) fail(USAGE);
  await commands[command](args);
} catch (error) {
  console.error(error instanceof Failure ? error.message : String(error.stderr || error.message).trim());
  process.exitCode = 1;
}
