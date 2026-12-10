import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/wt.mjs', import.meta.url));
let projects: string;

const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const wt = (...args: string[]) => {
  const result = spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, WT_PROJECTS: projects, WT_LOCK: join(projects, 'lock') }, input: '' });
  return { code: result.status, out: `${result.stdout}${result.stderr}` };
};

beforeAll(() => {
  projects = mkdtempSync(join(tmpdir(), 'dev-panel-wt-'));
  const repo = join(projects, 'api');
  mkdirSync(join(repo, 'node_modules', 'dep'), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'desarrollo', repo]);
  writeFileSync(join(repo, 'package.json'), '{"name":"api"}');
  writeFileSync(join(repo, '.gitignore'), 'node_modules/\n');
  git(repo, 'add', 'package.json', '.gitignore');
  git(repo, 'commit', '-qm', 'base');
  writeFileSync(join(repo, '.env'), 'FAKE=1');
});

describe('wt', () => {
  it('no crea nada sin confirmación', () => {
    const result = wt('crear', '100', 'feature/100', 'desarrollo', 'api');
    expect(result.code).toBe(1);
    expect(result.out).toContain('--si');
    expect(existsSync(join(projects, '_wt', '100'))).toBe(false);
  });

  it('crea la carpeta con la rama, enlaza node_modules y .env sin ensuciar git', () => {
    expect(wt('crear', '100', 'feature/100', 'desarrollo', 'api', '--si').code).toBe(0);
    const folder = join(projects, '_wt', '100', 'api');
    expect(git(folder, 'branch', '--show-current').trim()).toBe('feature/100');
    expect(lstatSync(join(folder, 'node_modules')).isSymbolicLink()).toBe(true);
    expect(lstatSync(join(folder, '.env')).isSymbolicLink()).toBe(true);
    expect(git(folder, 'status', '--porcelain')).toBe('');
    expect(wt('lista').out).toContain('feature/100 · 0 sin commitear');
    expect(wt('crear', '101', 'feature/100', 'desarrollo', 'api', '--si').out).toContain('ya está abierta');
  });

  it('corre los tests dentro de la carpeta y devuelve su código', () => {
    expect(wt('test', '100', 'api', '--', 'node', '-e', 'process.exit(3)').code).toBe(3);
  });

  it('no limpia con cambios sin commitear y al limpiar no toca lo enlazado ni la rama', () => {
    const folder = join(projects, '_wt', '100', 'api');
    writeFileSync(join(folder, 'nuevo.txt'), 'x');
    expect(wt('limpiar', '100').out).toContain('No se borró nada');
    expect(existsSync(folder)).toBe(true);
    git(folder, 'add', 'nuevo.txt');
    git(folder, 'commit', '-qm', 'cambio');
    expect(wt('limpiar', '100').code).toBe(0);
    expect(existsSync(join(projects, '_wt', '100'))).toBe(false);
    expect(existsSync(join(projects, 'api', 'node_modules', 'dep'))).toBe(true);
    expect(readFileSync(join(projects, 'api', '.env'), 'utf8')).toBe('FAKE=1');
    expect(git(join(projects, 'api'), 'branch', '--list', 'feature/100')).toContain('feature/100');
  });

  it('rechaza nombres que salgan de la carpeta', () => {
    expect(wt('limpiar', '../api').out).toContain('inválido');
  });
});
