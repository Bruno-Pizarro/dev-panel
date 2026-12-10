import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { DevPanelConfig } from '../config.js';
import { clearBaseCache, readFileDiff, readFileSignature } from './ticketChanges.js';

const projects = mkdtempSync(join(tmpdir(), 'env-file-'));
const repoDir = join(projects, 'api');
const git = (...args: string[]) => execFileSync('git', ['-C', repoDir, ...args], { stdio: 'pipe' });
mkdirSync(repoDir);
git('init', '-q', '-b', 'desarrollo');
git('config', 'user.email', 'test@example.com');
git('config', 'user.name', 'Test');
writeFileSync(join(repoDir, '.env'), 'VALOR=oculto\n');
git('add', '.');
git('commit', '-q', '-m', 'base');
git('checkout', '-q', '-b', 'hotfix/x');
git('rm', '-q', '--cached', '.env');
git('commit', '-q', '-m', 'sacar .env');

const config = { paths: { projects }, git: { baseBranch: 'desarrollo' }, envProfiles: { api: { file: '.env' } } } as unknown as DevPanelConfig;
clearBaseCache();
afterAll(() => rmSync(projects, { recursive: true, force: true }));

describe('.env commiteado entre los cambios', () => {
  it('se puede marcar como visto', async () => {
    expect((await readFileSignature(config, 'api', '.env', 'committed')).ok).toBe(true);
  });

  it('no muestra su contenido', async () => {
    const outcome = await readFileDiff(config, 'api', '.env', 'committed');
    expect(outcome).toMatchObject({ ok: true, value: { diff: '', reason: 'Archivo de variables de entorno: su contenido no se muestra' } });
  });

  it('sin commitear sigue sin atenderse', async () => {
    expect((await readFileDiff(config, 'api', '.env', 'working')).ok).toBe(false);
  });
});
