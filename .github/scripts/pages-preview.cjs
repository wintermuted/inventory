/**
 * Returns whether the gh-pages branch, which holds the staged previews, exists.
 *
 * @throws The API's error for anything but a missing branch.
 */
async function stagedPreviewsExist(github, repository) {
  try {
    await github.rest.git.getRef({
      ...repository,
      ref: 'heads/gh-pages',
    });
    return true;
  } catch (error) {
    if (error.status !== 404) throw error;
    return false;
  }
}

/**
 * Returns the numbers of the repository's open pull requests, in ascending
 * order, reading every page. Only their previews are published.
 */
async function openPullRequestNumbers(github, repository) {
  const pullRequests = await github.paginate(github.rest.pulls.list, {
    owner: repository.owner,
    repo: repository.repo,
    state: 'open',
    per_page: 100,
  });
  return pullRequests.map(({ number }) => number).sort((a, b) => a - b);
}

module.exports = { openPullRequestNumbers, stagedPreviewsExist };
