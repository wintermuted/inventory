import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const workspaceRoot = fileURLToPath(new URL('../../../../', import.meta.url));

describe('Oxlint module boundaries', () => {
  it('allows domain-local imports and rejects data-access imports', () => {
    const fixtureDirectory = mkdtempSync(
      join(workspaceRoot, 'libs/domain/.oxlint-fixtures-')
    );
    const lint = (name: string, source: string) => {
      const path = join(fixtureDirectory, name);
      writeFileSync(path, source);
      const result = spawnSync(
        process.execPath,
        [
          join(workspaceRoot, 'node_modules/oxlint/bin/oxlint'),
          '--no-ignore',
          '--format=json',
          path,
        ],
        { cwd: workspaceRoot, encoding: 'utf8' }
      );
      if (result.error) {
        throw result.error;
      }
      return result;
    };

    try {
      const allowed = lint('allowed.ts', "import '../src/index';\n");
      expect(allowed.status, allowed.stdout + allowed.stderr).toBe(0);

      const forbidden = lint(
        'forbidden.ts',
        "import '@inventory/data-access';\n"
      );
      expect(forbidden.status, forbidden.stdout + forbidden.stderr).toBe(1);
      expect(forbidden.stdout).toContain('@nx/enforce-module-boundaries');
      expect(forbidden.stdout).toContain(
        'A project tagged with "type:domain" can only depend on libs tagged with "type:domain"'
      );
    } finally {
      rmSync(fixtureDirectory, { recursive: true, force: true });
    }
  }, 30_000);
});
