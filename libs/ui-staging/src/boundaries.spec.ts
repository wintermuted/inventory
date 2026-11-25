import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('keeps transferable implementation imports limited to React and local modules', () => {
  const directory = join(import.meta.dirname, 'components');
  for (const file of readdirSync(directory)) {
    if (!file.endsWith('.tsx') || file.endsWith('.spec.tsx')) continue;
    const source = readFileSync(join(directory, file), 'utf8');
    const imports = Array.from(
      source.matchAll(/(?:from\s*|import\s*)['"]([^'"]+)['"]/g),
      (match) => match[1]
    );
    for (const dependency of imports) {
      expect(
        dependency === 'react' || dependency.startsWith('.'),
        `${file}: ${dependency}`
      ).toBe(true);
    }
    expect(source).not.toMatch(
      /@inventory\/|lucide|react-router|localStorage|indexedDB/
    );
  }
});
