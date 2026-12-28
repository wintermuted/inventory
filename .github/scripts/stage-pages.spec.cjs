const assert = require('node:assert/strict');
const {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join } = require('node:path');
const test = require('node:test');
const { stagePages } = require('./stage-pages.cjs');

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'inventory-pages-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const options = {
    appDirectory: join(root, 'app'),
    storybookDirectory: join(root, 'catalog'),
    previewDirectory: join(root, 'staging'),
  };
  function write(directory, file, content) {
    const path = join(directory, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  write(
    options.appDirectory,
    'index.html',
    '<script src="/inventory/assets/app.js"></script>'
  );
  write(options.appDirectory, 'assets/app.js', 'app');
  write(
    options.storybookDirectory,
    'index.html',
    '<script src="./sb-manager/manager.js"></script>'
  );
  write(
    options.storybookDirectory,
    'iframe.html',
    '<script src="./assets/story.js"></script>'
  );
  write(options.storybookDirectory, 'index.json', '{"entries":{}}');
  write(options.storybookDirectory, 'sb-manager/manager.js', 'manager');
  write(options.storybookDirectory, 'assets/story.js', 'story');
  return { options, write };
}

test('stages the stable catalog and assets without replacing the root app or PR catalogs', (t) => {
  const { options, write } = fixture(t);
  write(options.previewDirectory, 'pr-preview/pr-79/index.html', 'preview app');
  write(
    options.previewDirectory,
    'pr-preview/pr-79/storybook/index.html',
    'preview catalog'
  );
  write(
    options.previewDirectory,
    'storybook/index.html',
    'stale staging catalog'
  );
  stagePages({ ...options, openPullRequests: new Set([79]) });
  const read = (path) => readFileSync(join(options.appDirectory, path), 'utf8');
  assert.equal(read('404.html'), read('index.html'));
  assert.equal(read('assets/app.js'), 'app');
  assert.equal(
    read('storybook/index.html'),
    '<script src="./sb-manager/manager.js"></script>'
  );
  assert.equal(
    read('storybook/iframe.html'),
    '<script src="./assets/story.js"></script>'
  );
  assert.equal(read('storybook/index.json'), '{"entries":{}}');
  assert.equal(read('storybook/sb-manager/manager.js'), 'manager');
  assert.equal(read('storybook/assets/story.js'), 'story');
  assert.equal(read('pr-preview/pr-79/index.html'), 'preview app');
  assert.equal(
    read('pr-preview/pr-79/storybook/index.html'),
    'preview catalog'
  );
  assert.equal(read('.nojekyll'), '');
});

test('publishes only the previews of open pull requests', (t) => {
  const { options, write } = fixture(t);
  write(options.previewDirectory, 'pr-preview/pr-247/index.html', 'open');
  write(options.previewDirectory, 'pr-preview/pr-249/index.html', 'open');
  write(options.previewDirectory, 'pr-preview/pr-3/index.html', 'closed');
  write(options.previewDirectory, 'pr-preview/pr-237/.nojekyll', '');
  write(options.previewDirectory, 'pr-preview/notes/index.html', 'other');

  const result = stagePages({
    ...options,
    openPullRequests: new Set([247, 249, 250]),
  });

  assert.deepEqual(result.published.sort(), ['pr-247', 'pr-249']);
  assert.deepEqual(result.leftOut.sort(), ['notes', 'pr-237', 'pr-3']);
  assert.deepEqual(
    readdirSync(join(options.appDirectory, 'pr-preview')).sort(),
    ['pr-247', 'pr-249']
  );
  assert.equal(
    readFileSync(
      join(options.appDirectory, 'pr-preview/pr-247/index.html'),
      'utf8'
    ),
    'open'
  );
});

test('publishes no previews when no pull request is open', (t) => {
  const { options, write } = fixture(t);
  write(options.previewDirectory, 'pr-preview/pr-3/index.html', 'closed');
  const result = stagePages({ ...options, openPullRequests: new Set() });
  assert.deepEqual(result, { published: [], leftOut: ['pr-3'] });
  assert.equal(existsSync(join(options.appDirectory, 'pr-preview')), false);
  assert.equal(existsSync(join(options.appDirectory, '404.html')), true);
});

test('refuses to stage previews without the list of open pull requests', (t) => {
  const { options, write } = fixture(t);
  write(options.previewDirectory, 'pr-preview/pr-3/index.html', 'closed');
  assert.throws(() => stagePages(options), /open pull requests are required/);
  assert.equal(existsSync(join(options.appDirectory, '404.html')), false);
});

test('publishes the stable catalog without a staging branch or after all previews are removed', (t) => {
  for (const staging of [undefined, 'empty']) {
    const { options } = fixture(t);
    if (staging) mkdirSync(options.previewDirectory);
    else options.previewDirectory = undefined;
    stagePages(options);
    assert.equal(
      existsSync(join(options.appDirectory, 'storybook/index.json')),
      true
    );
    assert.equal(existsSync(join(options.appDirectory, 'pr-preview')), false);
  }
});

test('fails when the production catalog build is missing', (t) => {
  const { options } = fixture(t);
  options.storybookDirectory = join(options.storybookDirectory, 'missing');
  assert.throws(() => stagePages(options), /ENOENT/);
  assert.equal(existsSync(join(options.appDirectory, '404.html')), false);
});

test('rejects incomplete catalogs rather than publishing the app alone', (t) => {
  for (const file of ['index.html', 'iframe.html', 'index.json']) {
    const { options } = fixture(t);
    rmSync(join(options.storybookDirectory, file));
    assert.throws(() => stagePages(options), /ENOENT/);
    assert.equal(existsSync(join(options.appDirectory, '404.html')), false);
  }
});

test('rejects linked catalog or preview trees before assembly', (t) => {
  for (const source of ['catalog', 'preview']) {
    const { options } = fixture(t);
    const link =
      source === 'catalog'
        ? join(options.storybookDirectory, 'linked')
        : join(options.previewDirectory, 'pr-preview');
    mkdirSync(options.previewDirectory, { recursive: true });
    symlinkSync(
      options.appDirectory,
      link,
      process.platform === 'win32' ? 'junction' : 'dir'
    );
    assert.throws(() => stagePages(options), /symbolic links/);
    assert.equal(existsSync(join(options.appDirectory, '404.html')), false);
  }
});
