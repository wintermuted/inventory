const { cpSync, lstatSync, readdirSync } = require('node:fs');
const { join } = require('node:path');

/**
 * Checks that `directory`, and everything inside it, is a real file or
 * folder rather than a symbolic link.
 *
 * @throws `Error` if it finds a symbolic link.
 */
function rejectSymbolicLinks(directory) {
  const stat = lstatSync(directory);
  if (stat.isSymbolicLink()) {
    throw new Error('The catalog must not contain symbolic links.');
  }
  if (stat.isDirectory()) {
    for (const entry of readdirSync(directory)) {
      rejectSymbolicLinks(join(directory, entry));
    }
  }
}

/**
 * Copies the production catalog into the app's build, under `storybook/`, so
 * the build becomes the site the Worker serves.
 *
 * @param appDirectory - The app's production build.
 * @param storybookDirectory - The production catalog's build.
 * @throws `Error` if the catalog is missing an entry point or holds a
 *   symbolic link. The app's build is left unchanged then.
 */
function stageSite({ appDirectory, storybookDirectory }) {
  rejectSymbolicLinks(storybookDirectory);
  for (const file of ['index.html', 'iframe.html', 'index.json']) {
    if (!lstatSync(join(storybookDirectory, file)).isFile()) {
      throw new Error(`Missing Storybook entry point: ${file}`);
    }
  }
  cpSync(storybookDirectory, join(appDirectory, 'storybook'), {
    recursive: true,
  });
}

if (require.main === module) {
  const [appDirectory, storybookDirectory] = process.argv.slice(2);
  stageSite({ appDirectory, storybookDirectory });
}

module.exports = { stageSite };
