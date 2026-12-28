const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const test = require('node:test');
const {
  parseOpenPullRequests,
  previewNumber,
  removeClosedPreviews,
  removeClosedPreviewsFromBranch,
} = require('./prune-previews.cjs');

function git(cwd, ...args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function bare(remote, ...args) {
  return git(dirname(remote), `--git-dir=${remote}`, ...args);
}

function write(directory, file, content = '') {
  const path = join(directory, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function temporaryDirectory(t) {
  const root = mkdtempSync(join(tmpdir(), 'inventory-prune-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function identify(repository) {
  git(repository, 'config', 'user.name', 'Preview test');
  git(repository, 'config', 'user.email', 'preview-test@example.invalid');
}

/**
 * Creates a bare remote whose gh-pages branch holds `files`, and a clone of
 * its main branch, like the workflow's checkout.
 */
function remoteWithStagedPreviews(t, files) {
  const root = temporaryDirectory(t);
  const remote = join(root, 'remote.git');
  const seed = join(root, 'seed');
  git(root, 'init', '--quiet', '--bare', remote);
  git(root, 'init', '--quiet', '--initial-branch=main', seed);
  identify(seed);
  write(seed, 'README.md', 'main');
  git(seed, 'add', '--all');
  git(seed, 'commit', '--quiet', '--message', 'main');
  git(seed, 'switch', '--quiet', '--orphan', 'gh-pages');
  for (const file of files) write(seed, file, file);
  git(seed, 'add', '--all');
  git(seed, 'commit', '--quiet', '--message', 'Stage previews');
  const url = pathToFileURL(remote).href;
  git(seed, 'push', '--quiet', url, 'main', 'gh-pages');
  const checkout = join(root, 'checkout');
  git(root, 'clone', '--quiet', '--branch', 'main', url, checkout);
  identify(checkout);
  const stagedFiles = () =>
    bare(remote, 'ls-tree', '-r', '--name-only', 'gh-pages').split('\n').sort();
  return { root, remote, url, checkout, stagedFiles };
}

const stagedPreviews = [
  'index.html',
  'pr-preview/pr-3/.nojekyll',
  'pr-preview/pr-3/index.html',
  'pr-preview/pr-237/.nojekyll',
  'pr-preview/pr-247/.nojekyll',
  'pr-preview/pr-247/index.html',
  'pr-preview/pr-247/storybook/index.html',
];

test('reads open pull request numbers', () => {
  assert.deepEqual([...parseOpenPullRequests('247 249')], [247, 249]);
  assert.deepEqual([...parseOpenPullRequests(' 247,249\n')], [247, 249]);
  assert.equal(parseOpenPullRequests('').size, 0);
});

test('rejects a missing or malformed list of open pull requests', () => {
  assert.throws(() => parseOpenPullRequests(undefined), /is required/);
  for (const list of ['0', '07', '1.5', 'pr-247', '247 abc']) {
    assert.throws(() => parseOpenPullRequests(list), /Invalid open pull/);
  }
});

test('reads the pull request number of preview folders only', () => {
  assert.equal(previewNumber('pr-247'), 247);
  for (const name of ['pr-0', 'pr-07', 'pr-', 'notes', 'pr-3.old']) {
    assert.equal(previewNumber(name), undefined);
  }
});

test('deletes closed pull requests’ previews, including what removal used to leave', (t) => {
  const root = temporaryDirectory(t);
  for (const file of [...stagedPreviews, 'pr-preview/notes/index.html']) {
    write(root, file);
  }

  const removed = removeClosedPreviews({
    stagingDirectory: root,
    openPullRequests: new Set([247, 249]),
  });

  assert.deepEqual(removed, ['pr-3', 'pr-237']);
  assert.deepEqual(readdirSync(join(root, 'pr-preview')).sort(), [
    'notes',
    'pr-247',
  ]);
  assert.equal(existsSync(join(root, 'pr-preview/pr-247/.nojekyll')), true);
  assert.deepEqual(
    removeClosedPreviews({
      stagingDirectory: join(root, 'missing'),
      openPullRequests: new Set(),
    }),
    []
  );
});

test('removes a closed pull request’s preview from the gh-pages branch', async (t) => {
  const { checkout, stagedFiles } = remoteWithStagedPreviews(t, stagedPreviews);

  const removed = await removeClosedPreviewsFromBranch({
    repositoryDirectory: checkout,
    openPullRequests: new Set([247]),
  });

  assert.deepEqual(removed, ['pr-3', 'pr-237']);
  assert.deepEqual(stagedFiles(), [
    'index.html',
    'pr-preview/pr-247/.nojekyll',
    'pr-preview/pr-247/index.html',
    'pr-preview/pr-247/storybook/index.html',
  ]);
  assert.equal(git(checkout, 'worktree', 'list').split('\n').length, 1);
  assert.deepEqual(
    await removeClosedPreviewsFromBranch({
      repositoryDirectory: checkout,
      openPullRequests: new Set([247]),
    }),
    []
  );
});

test('tries again from the new head when another job pushes first', async (t) => {
  const { root, remote, url, checkout, stagedFiles } = remoteWithStagedPreviews(
    t,
    stagedPreviews
  );
  const hook = join(remote, 'hooks', 'pre-receive');
  writeFileSync(
    hook,
    '#!/bin/sh\n[ -f rejected-once ] && exit 0\ntouch rejected-once\nexit 1\n'
  );
  chmodSync(hook, 0o755);
  const other = join(root, 'other');
  git(root, 'clone', '--quiet', '--branch', 'gh-pages', url, other);
  identify(other);
  const pauses = [];

  const removed = await removeClosedPreviewsFromBranch({
    repositoryDirectory: checkout,
    openPullRequests: new Set([247, 250]),
    pause: async (attempt) => {
      pauses.push(attempt);
      write(other, 'pr-preview/pr-250/index.html', 'new preview');
      git(other, 'add', '--all');
      git(other, 'commit', '--quiet', '--message', 'Deploy preview for PR 250');
      git(other, 'push', '--quiet', 'origin', 'gh-pages');
    },
  });

  assert.deepEqual(pauses, [1]);
  assert.deepEqual(removed, ['pr-3', 'pr-237']);
  assert.deepEqual(stagedFiles(), [
    'index.html',
    'pr-preview/pr-247/.nojekyll',
    'pr-preview/pr-247/index.html',
    'pr-preview/pr-247/storybook/index.html',
    'pr-preview/pr-250/index.html',
  ]);
});

test('fails once every push attempt is refused', async (t) => {
  const { remote, checkout, stagedFiles } = remoteWithStagedPreviews(
    t,
    stagedPreviews
  );
  const hook = join(remote, 'hooks', 'pre-receive');
  writeFileSync(hook, '#!/bin/sh\nexit 1\n');
  chmodSync(hook, 0o755);

  await assert.rejects(
    removeClosedPreviewsFromBranch({
      repositoryDirectory: checkout,
      openPullRequests: new Set([247]),
      attempts: 2,
      pause: () => Promise.resolve(),
    })
  );
  assert.deepEqual(stagedFiles(), [...stagedPreviews].sort());
  assert.equal(git(checkout, 'worktree', 'list').split('\n').length, 1);
});

test('does nothing without a gh-pages branch', async (t) => {
  const { remote, checkout } = remoteWithStagedPreviews(t, stagedPreviews);
  bare(remote, 'branch', '--delete', '--force', 'gh-pages');
  assert.deepEqual(
    await removeClosedPreviewsFromBranch({
      repositoryDirectory: checkout,
      openPullRequests: new Set(),
    }),
    []
  );
});
