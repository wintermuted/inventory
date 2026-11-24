import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const workspaceRoot = fileURLToPath(new URL('../../../../', import.meta.url));

describe('Oxlint module boundaries', () => {
  it('allows local imports and enforces cycles and tag constraints', () => {
    const fixtureDirectory = mkdtempSync(
      join(workspaceRoot, 'libs/domain/.oxlint-fixtures-')
    );
    const uiFixtureDirectory = mkdtempSync(
      join(workspaceRoot, 'libs/ui/.oxlint-fixtures-')
    );
    const lint = (directory: string, name: string, source: string) => {
      const path = join(directory, name);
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
      const allowed = lint(
        fixtureDirectory,
        'allowed.ts',
        "import '../src/index';\n"
      );
      expect(allowed.status, allowed.stdout + allowed.stderr).toBe(0);

      const forbidden = lint(
        fixtureDirectory,
        'forbidden.ts',
        "import '@inventory/data-access';\n"
      );
      expect(forbidden.status, forbidden.stdout + forbidden.stderr).toBe(1);
      expect(JSON.parse(forbidden.stdout).diagnostics).toContainEqual(
        expect.objectContaining({
          code: '@nx(enforce-module-boundaries)',
          message: expect.stringContaining(
            'Circular dependency between "@inventory/domain" and "@inventory/data-access"'
          ),
        })
      );

      const forbiddenUiImport = lint(
        uiFixtureDirectory,
        'forbidden.ts',
        "import '@inventory/data-access';\n"
      );
      expect(
        forbiddenUiImport.status,
        forbiddenUiImport.stdout + forbiddenUiImport.stderr
      ).toBe(1);
      expect(JSON.parse(forbiddenUiImport.stdout).diagnostics).toContainEqual(
        expect.objectContaining({
          code: '@nx(enforce-module-boundaries)',
          message: expect.stringContaining(
            'A project tagged with "type:ui" can only depend on libs tagged with'
          ),
        })
      );
    } finally {
      rmSync(fixtureDirectory, { recursive: true, force: true });
      rmSync(uiFixtureDirectory, { recursive: true, force: true });
    }
  }, 30_000);
});
