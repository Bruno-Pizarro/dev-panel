import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { DevPanelConfig } from '../config.js';
import { ticketRepoDir } from './ticketChanges.js';

const projects = mkdtempSync(join(tmpdir(), 'repo-dir-'));
const config = { paths: { projects } } as DevPanelConfig;
mkdirSync(join(projects, '_wt', '34792', 'front', '.git'), { recursive: true });
afterAll(() => rmSync(projects, { recursive: true, force: true }));

describe('ticketRepoDir', () => {
  it('usa la carpeta paralela del ticket si existe (por número o por nombre de carpeta)', () => {
    const parallel = join(projects, '_wt', '34792', 'front');
    expect(ticketRepoDir(config, 'front', '34792')).toBe(parallel);
    expect(ticketRepoDir(config, 'front', '34792-mensajes-cortes')).toBe(parallel);
  });

  it('usa la carpeta principal si el ticket no trabaja en paralelo en ese repo', () => {
    expect(ticketRepoDir(config, 'front', '34769-seguridad')).toBe(join(projects, 'front'));
    expect(ticketRepoDir(config, 'liquidacion', '34792')).toBe(join(projects, 'liquidacion'));
    expect(ticketRepoDir(config, 'front')).toBe(join(projects, 'front'));
  });
});
