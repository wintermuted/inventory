// Finds and removes pull request previews staged under `pr-preview/` in the
// gh-pages branch, so only open pull requests' previews stay there.

const { execFileSync } = require('node:child_process');
const { existsSync, mkdtempSync, readdirSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

/** The folder in gh-pages that holds one `pr-<number>` folder per preview. */
const PREVIEWS_FOLDER = 'pr-preview';

/**
 * Returns the set of pull request numbers in a list such as `"247 249"`,
 * separated by spaces or commas. An empty list means no pull request is open.
 *
 * @throws `Error` if the list is missing or holds anything but positive
 *   whole numbers, so a broken lookup can't pass as "no open pull requests".
 */
function parseOpenPullRequests(list) {
  if (typeof list !== 'string') {
    throw new Error('The list of open pull requests is required.');
  }
  const numbers = new Set();
  for (const item of list.split(/[\s,]+/).filter(Boolean)) {
    if (!/^[1-9]\d*$/.test(item) || !Number.isSafeInteger(Number(item))) {
      throw new Error(`Invalid open pull request number: ${item}`);
    }
    numbers.add(Number(item));
  }
  return numbers;
}

/**
 * Returns the pull request number of a preview folder named `pr-<number>`, or
 * `undefined` for any other name.
 */
function previewNumber(name) {
  const match = /^pr-([1-9]\d*)$/.exec(name);
  return match ? Number(match[1]) : undefined;
}

/**
 * Deletes, with everything in them, the preview folders under
 * `pr-preview/` in a gh-pages checkout whose pull requests aren't open.
 * Folders with other names are left alone.
 *
 * @param stagingDirectory - The root of the gh-pages checkout.
 * @param openPullRequests - The numbers of the open pull requests.
 * @returns The names of the deleted folders, such as `pr-3`, in number order.
 */
function removeClosedPreviews({ stagingDirectory, openPullRequests }) {
  const previews = join(stagingDirectory, PREVIEWS_FOLDER);
  if (!existsSync(previews)) return [];
  const removed = readdirSync(previews, { withFileTypes: true })
    .map((entry) => ({ entry, number: previewNumber(entry.name) }))
    .filter(
      ({ entry, number }) =>
        number !== undefined &&
        entry.isDirectory() &&
        !openPullRequests.has(number)
    )
    .sort((a, b) => a.number - b.number)
    .map(({ entry }) => entry.name);
  for (const name of removed) {
    rmSync(join(previews, name), { recursive: true, force: true });
  }
  return removed;
}

/** Runs git in `cwd` and returns its trimmed output. */
function git(cwd, args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

/**
 * Removes the previews of pull requests that aren't open from a remote's
 * gh-pages branch, in one commit, using the clone in `repositoryDirectory`
 * and its git identity and credentials. Only the branch's latest commit is
 * fetched, so the clone should be shallow already, as the Actions checkout
 * is. A push that fails, because another job pushed to the branch first, is
 * tried again from the branch's new head.
 *
 * @param repositoryDirectory - A clone of the repository.
 * @param openPullRequests - The numbers of the open pull requests.
 * @param remote - The remote to read and push. Defaults to `origin`.
 * @param branch - The staging branch. Defaults to `gh-pages`.
 * @param attempts - How many times to try the push. Defaults to 5.
 * @param pause - Called with the attempt number before trying again.
 *   Defaults to waiting 5 seconds per attempt so far.
 * @returns The names of the removed folders, or an empty list when the
 *   branch doesn't exist or holds no previews of closed pull requests.
 * @throws `Error` from git if the last attempt fails.
 */
async function removeClosedPreviewsFromBranch({
  repositoryDirectory,
  openPullRequests,
  remote = 'origin',
  branch = 'gh-pages',
  attempts = 5,
  pause = (attempt) =>
    new Promise((resolve) => setTimeout(resolve, attempt * 5000)),
}) {
  if (
    !git(repositoryDirectory, [
      'ls-remote',
      '--heads',
      remote,
      `refs/heads/${branch}`,
    ])
  ) {
    return [];
  }
  const parent = mkdtempSync(join(tmpdir(), 'inventory-previews-'));
  const worktree = join(parent, 'gh-pages');
  try {
    for (let attempt = 1; ; attempt += 1) {
      git(repositoryDirectory, [
        'fetch',
        '--depth=1',
        remote,
        `refs/heads/${branch}`,
      ]);
      git(repositoryDirectory, [
        'worktree',
        'add',
        '--detach',
        worktree,
        'FETCH_HEAD',
      ]);
      try {
        const removed = removeClosedPreviews({
          stagingDirectory: worktree,
          openPullRequests,
        });
        if (removed.length === 0) return [];
        git(worktree, ['add', '--all', PREVIEWS_FOLDER]);
        git(worktree, [
          'commit',
          '--quiet',
          '--message',
          'Remove previews of closed PRs 🛬',
          '--message',
          removed.join('\n'),
        ]);
        try {
          git(worktree, ['push', remote, `HEAD:refs/heads/${branch}`]);
          return removed;
        } catch (error) {
          if (attempt >= attempts) throw error;
        }
      } finally {
        git(repositoryDirectory, ['worktree', 'remove', '--force', worktree]);
      }
      await pause(attempt);
    }
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

if (require.main === module) {
  removeClosedPreviewsFromBranch({
    repositoryDirectory: process.cwd(),
    openPullRequests: parseOpenPullRequests(process.env.OPEN_PULL_REQUESTS),
  }).then(
    (removed) => {
      console.log(
        removed.length > 0
          ? `Removed the previews of closed pull requests: ${removed.join(', ')}`
          : 'No previews of closed pull requests to remove.'
      );
    },
    (error) => {
      console.error(error);
      process.exitCode = 1;
    }
  );
}

module.exports = {
  parseOpenPullRequests,
  previewNumber,
  removeClosedPreviews,
  removeClosedPreviewsFromBranch,
};
