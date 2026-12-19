const {
  cpSync,
  copyFileSync,
  existsSync,
  lstatSync,
  readdirSync,
  writeFileSync,
} = require('node:fs');
const { join } = require('node:path');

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

function stagePages({ appDirectory, storybookDirectory, previewDirectory }) {
  rejectSymbolicLinks(storybookDirectory);
  for (const file of ['index.html', 'iframe.html', 'index.json']) {
    if (!lstatSync(join(storybookDirectory, file)).isFile()) {
      throw new Error(`Missing Storybook entry point: ${file}`);
    }
  }
  const previews = previewDirectory && join(previewDirectory, 'pr-preview');
  if (previews && existsSync(previews)) rejectSymbolicLinks(previews);
  copyFileSync(
    join(appDirectory, 'index.html'),
    join(appDirectory, '404.html')
  );
  writeFileSync(join(appDirectory, '.nojekyll'), '');
  cpSync(storybookDirectory, join(appDirectory, 'storybook'), {
    recursive: true,
  });
  if (previews && existsSync(previews)) {
    cpSync(previews, join(appDirectory, 'pr-preview'), { recursive: true });
  }
}

if (require.main === module) {
  const [appDirectory, storybookDirectory, previewDirectory] =
    process.argv.slice(2);
  stagePages({ appDirectory, storybookDirectory, previewDirectory });
}

module.exports = { stagePages };
