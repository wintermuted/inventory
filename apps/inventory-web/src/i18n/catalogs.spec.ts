import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { checkCatalogs, readSourceFiles } from './catalog-check';
import { resources } from './config';

const workspace = resolve(import.meta.dirname, '../../../..');
// The catalog serves the app and the UI libraries it shows, so their keys are
// checked too.
const sources = [
  'apps/inventory-web/src',
  'libs/ui/src',
  'libs/feature-inventory/src',
  'libs/feature-recipes/src',
];

test('every key the code uses is in English, and every locale matches English', async () => {
  const files = (
    await Promise.all(
      sources.map((source) =>
        readSourceFiles(resolve(workspace, source), { cwd: workspace })
      )
    )
  ).flat();
  expect(
    checkCatalogs({
      resources,
      files,
      ignoreLanguages: ['en-XA', 'en-Arab'],
    })
  ).toEqual([]);
});
