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
        { cwd: workspaceRoot, encoding: 'utf8', timeout: 10_000 }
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
      const allowedUiImport = lint(
        uiFixtureDirectory,
        'allowed.ts',
        "import type { Ingredient } from '@inventory/domain';\nexport type { Ingredient };\n"
      );
      expect(
        allowedUiImport.status,
        allowedUiImport.stdout + allowedUiImport.stderr
      ).toBe(0);

      const forbidden = lint(
        fixtureDirectory,
        'forbidden.ts',
        "import '@inventory/data-access';\n"
      );
      expect(forbidden.status, forbidden.stdout + forbidden.stderr).toBe(1);
      expect(JSON.parse(forbidden.stdout).diagnostics).toContainEqual(
        expect.objectContaining({
          code: 'inventory(enforce-module-boundaries)',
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
          code: 'inventory(enforce-module-boundaries)',
          message: expect.stringContaining(
            'A project tagged with "type:ui" can only depend on libs tagged with'
          ),
        })
      );
      const relativeImport = lint(
        uiFixtureDirectory,
        'relative.ts',
        "export * from '../../domain/src/index';\n"
      );
      expect(
        relativeImport.status,
        relativeImport.stdout + relativeImport.stderr
      ).toBe(1);
      expect(JSON.parse(relativeImport.stdout).diagnostics).toContainEqual(
        expect.objectContaining({
          code: 'inventory(enforce-module-boundaries)',
          message: 'Import other projects through their package names.',
        })
      );

      for (const [name, source] of [
        ['dynamic.ts', "void import('@inventory/data-access');\n"],
        ['require.ts', "require('@inventory/data-access');\n"],
        ['export.ts', "export * from '@inventory/data-access';\n"],
        [
          'import-equals.ts',
          "import data = require('@inventory/data-access');\nexport { data };\n",
        ],
      ]) {
        const result = lint(uiFixtureDirectory, name, source);
        expect(result.status, result.stdout + result.stderr).toBe(1);
        expect(JSON.parse(result.stdout).diagnostics).toContainEqual(
          expect.objectContaining({
            code: 'inventory(enforce-module-boundaries)',
            message: expect.stringContaining('A project tagged with "type:ui"'),
          })
        );
      }
    } finally {
      rmSync(fixtureDirectory, { recursive: true, force: true });
      rmSync(uiFixtureDirectory, { recursive: true, force: true });
    }
  }, 30_000);
});
