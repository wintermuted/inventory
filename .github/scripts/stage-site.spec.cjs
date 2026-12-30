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
const { stageSite } = require('./stage-site.cjs');

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'inventory-site-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const options = {
    appDirectory: join(root, 'app'),
    storybookDirectory: join(root, 'catalog'),
  };
  function write(directory, file, content) {
    const path = join(directory, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  write(
    options.appDirectory,
    'index.html',
    '<script src="/assets/app.js"></script>'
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
  return options;
}

test('copies the catalog under storybook/ and leaves the app as it is', (t) => {
  const options = fixture(t);
  stageSite(options);
  const read = (path) => readFileSync(join(options.appDirectory, path), 'utf8');
  assert.equal(read('index.html'), '<script src="/assets/app.js"></script>');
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
  assert.deepEqual(readdirSync(options.appDirectory).sort(), [
    'assets',
    'index.html',
    'storybook',
  ]);
});

test('fails when the production catalog build is missing', (t) => {
  const options = fixture(t);
  options.storybookDirectory = join(options.storybookDirectory, 'missing');
  assert.throws(() => stageSite(options), /ENOENT/);
  assert.equal(existsSync(join(options.appDirectory, 'storybook')), false);
});

test('rejects incomplete catalogs rather than publishing the app alone', (t) => {
  for (const file of ['index.html', 'iframe.html', 'index.json']) {
    const options = fixture(t);
    rmSync(join(options.storybookDirectory, file));
    assert.throws(() => stageSite(options), /ENOENT/);
    assert.equal(existsSync(join(options.appDirectory, 'storybook')), false);
  }
});

test('rejects a linked catalog tree before copying it', (t) => {
  const options = fixture(t);
  symlinkSync(
    options.appDirectory,
    join(options.storybookDirectory, 'linked'),
    process.platform === 'win32' ? 'junction' : 'dir'
  );
  assert.throws(() => stageSite(options), /symbolic links/);
  assert.equal(existsSync(join(options.appDirectory, 'storybook')), false);
});
