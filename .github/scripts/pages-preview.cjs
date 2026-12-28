function isCurrentPreview(run, claimed, pullRequest) {
  return (
    pullRequest.head.sha === run.head_sha &&
    (claimed.action === 'closed') === (pullRequest.state === 'closed')
  );
}

async function resolvePreviewContext({ github, repository, run, claimed }) {
  if (
    typeof claimed !== 'object' ||
    claimed === null ||
    !Number.isSafeInteger(claimed.number) ||
    claimed.number <= 0 ||
    !['opened', 'reopened', 'synchronize', 'closed'].includes(claimed.action)
  ) {
    throw new Error('Invalid preview context.');
  }

  const matchesRepository = (pullRequest) =>
    pullRequest.head.repo?.id === repository.id &&
    pullRequest.head.ref === run.head_branch &&
    pullRequest.base.ref === 'main';
  async function eligiblePulls(candidates) {
    const pullRequests = await Promise.all(
      candidates.filter(matchesRepository).map(async ({ number }) => {
        const { data } = await github.rest.pulls.get({
          owner: repository.owner,
          repo: repository.repo,
          pull_number: number,
        });
        return data;
      })
    );
    return pullRequests.filter(
      (pullRequest) =>
        matchesRepository(pullRequest) &&
        Date.parse(pullRequest.created_at) <= Date.parse(run.created_at)
    );
  }

  let matches = await eligiblePulls(
    (run.pull_requests ?? []).filter(
      (pullRequest) => pullRequest.head.sha === run.head_sha
    )
  );
  if (matches.length === 0) {
    const candidates = await github.paginate(
      github.rest.repos.listPullRequestsAssociatedWithCommit,
      {
        owner: repository.owner,
        repo: repository.repo,
        commit_sha: run.head_sha,
      }
    );
    matches = await eligiblePulls(candidates);
    const exactHeads = matches.filter(
      (pullRequest) => pullRequest.head.sha === run.head_sha
    );
    if (exactHeads.length > 0) matches = exactHeads;
  }
  if (matches.length !== 1) {
    throw new Error('Preview run must identify exactly one repository PR.');
  }
  const number = matches[0].number;
  if (claimed.number !== number) {
    throw new Error('Preview artifact does not belong to the triggering PR.');
  }

  const pullRequest = matches[0];
  if (!['open', 'closed'].includes(pullRequest.state)) {
    throw new Error('Triggering PR no longer matches the preview repository.');
  }
  return {
    number,
    action: pullRequest.state === 'closed' ? 'closed' : 'opened',
    path: `pr-preview/pr-${number}/`,
    current: isCurrentPreview(run, claimed, pullRequest),
  };
}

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

module.exports = {
  isCurrentPreview,
  openPullRequestNumbers,
  resolvePreviewContext,
  stagedPreviewsExist,
};
