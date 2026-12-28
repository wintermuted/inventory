const {
  cpSync,
  copyFileSync,
  existsSync,
  lstatSync,
  readdirSync,
  writeFileSync,
} = require('node:fs');
const { join } = require('node:path');
const {
  parseOpenPullRequests,
  previewNumber,
} = require('./prune-previews.cjs');

/**
 * Checks that `directory`, and everything inside it, is a real file or
 * folder rather than a symbolic link.
 *
 * @throws `Error` if it finds a symbolic link.
 */
function rejectSymbolicLinks(directory) {
  const stat = lstatSync(directory);
  if (stat.isSymbolicLink()) {
    throw new Error('Pages sources must not contain symbolic links.');
  }
  if (stat.isDirectory()) {
    for (const entry of readdirSync(directory)) {
      rejectSymbolicLinks(join(directory, entry));
    }
  }
}

/**
 * Adds the 404 page, `.nojekyll`, the production catalog under `storybook/`
 * and the staged previews of open pull requests to the app's build, which
 * becomes the Pages artifact. gh-pages can still hold previews of closed pull
 * requests, and those are left out.
 *
 * @param appDirectory - The app's production build.
 * @param storybookDirectory - The production catalog's build.
 * @param previewDirectory - A gh-pages checkout, or `undefined` when there's
 *   no staging branch.
 * @param openPullRequests - The numbers of the open pull requests. Required
 *   when `previewDirectory` holds previews.
 * @returns The names of the published and left-out preview folders.
 * @throws `Error` if the catalog is incomplete, a source holds a symbolic
 *   link, or previews are staged but `openPullRequests` is missing.
 */
function stagePages({
  appDirectory,
  storybookDirectory,
  previewDirectory,
  openPullRequests,
}) {
  rejectSymbolicLinks(storybookDirectory);
  for (const file of ['index.html', 'iframe.html', 'index.json']) {
    if (!lstatSync(join(storybookDirectory, file)).isFile()) {
      throw new Error(`Missing Storybook entry point: ${file}`);
    }
  }
  const previews = previewDirectory && join(previewDirectory, 'pr-preview');
  const staged = previews && existsSync(previews) ? readdirSync(previews) : [];
  if (staged.length > 0) {
    rejectSymbolicLinks(previews);
    if (!(openPullRequests instanceof Set)) {
      throw new Error('The open pull requests are required to stage previews.');
    }
  }
  const published = staged.filter((name) =>
    openPullRequests?.has(previewNumber(name))
  );
  copyFileSync(
    join(appDirectory, 'index.html'),
    join(appDirectory, '404.html')
  );
  writeFileSync(join(appDirectory, '.nojekyll'), '');
  cpSync(storybookDirectory, join(appDirectory, 'storybook'), {
    recursive: true,
  });
  for (const name of published) {
    cpSync(join(previews, name), join(appDirectory, 'pr-preview', name), {
      recursive: true,
    });
  }
  return {
    published,
    leftOut: staged.filter((name) => !published.includes(name)),
  };
}

if (require.main === module) {
  const [appDirectory, storybookDirectory, previewDirectory, openList] =
    process.argv.slice(2);
  const { published, leftOut } = stagePages({
    appDirectory,
    storybookDirectory,
    previewDirectory,
    openPullRequests: parseOpenPullRequests(openList),
  });
  console.log(`Published previews: ${published.join(', ') || 'none'}`);
  console.log(`Left out, not open: ${leftOut.join(', ') || 'none'}`);
}

module.exports = { stagePages };
