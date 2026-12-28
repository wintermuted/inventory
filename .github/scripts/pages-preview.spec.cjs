const assert = require('node:assert/strict');
const test = require('node:test');
const {
  isCurrentPreview,
  openPullRequestNumbers,
  resolvePreviewContext,
  stagedPreviewsExist,
} = require('./pages-preview.cjs');

const repository = { owner: 'wintermuted', repo: 'inventory', id: 123 };
const pullRequest = {
  number: 79,
  state: 'open',
  created_at: '2026-11-26T09:00:00Z',
  head: { sha: 'preview-sha', ref: 'feature', repo: { id: repository.id } },
  base: { ref: 'main' },
};
const run = {
  created_at: '2026-11-26T10:00:00Z',
  head_sha: pullRequest.head.sha,
  head_branch: pullRequest.head.ref,
  pull_requests: [pullRequest],
};

function fixture({ live = pullRequest, associated = [pullRequest] } = {}) {
  return {
    rest: {
      pulls: {
        get: async ({ pull_number }) => {
          const candidate = associated.find(
            (item) => item.number === pull_number
          );
          assert(candidate, 'Only trusted candidate PRs may be requested.');
          return {
            data: pull_number === pullRequest.number ? live : candidate,
          };
        },
      },
      repos: { listPullRequestsAssociatedWithCommit: 'associated-pulls' },
    },
    paginate: async (route, parameters) => {
      assert.equal(route, 'associated-pulls');
      assert.equal(parameters.commit_sha, run.head_sha);
      return associated;
    },
  };
}

test('binds preview outputs to the trusted run PR', async () => {
  const result = await resolvePreviewContext({
    github: fixture(),
    repository,
    run,
    claimed: { number: 79, action: 'synchronize' },
  });
  assert.deepEqual(result, {
    number: 79,
    action: 'opened',
    path: 'pr-preview/pr-79/',
    current: true,
  });
});

test('rejects an artifact targeting a different PR', async () => {
  await assert.rejects(
    resolvePreviewContext({
      github: fixture(),
      repository,
      run,
      claimed: { number: 80, action: 'closed' },
    }),
    /does not belong/
  );
});

test('does not authorize a false closed claim against an open PR', async () => {
  const result = await resolvePreviewContext({
    github: fixture(),
    repository,
    run,
    claimed: { number: 79, action: 'closed' },
  });
  assert.equal(result.current, false);
  assert.equal(result.action, 'opened');
});

test('resolves a closed run with empty PR metadata through GitHub associations', async () => {
  const result = await resolvePreviewContext({
    github: fixture({ live: { ...pullRequest, state: 'closed' } }),
    repository,
    run: { ...run, pull_requests: [] },
    claimed: { number: 79, action: 'closed' },
  });
  assert.equal(result.number, 79);
  assert.equal(result.action, 'closed');
  assert.equal(result.current, true);
});

test('refuses ambiguous commit associations instead of trusting the artifact', async () => {
  await assert.rejects(
    resolvePreviewContext({
      github: fixture({
        associated: [pullRequest, { ...pullRequest, number: 80 }],
      }),
      repository,
      run: { ...run, pull_requests: [] },
      claimed: { number: 79, action: 'opened' },
    }),
    /exactly one/
  );
});

test('ignores newer PR associations when a branch is reused', async () => {
  const later = {
    ...pullRequest,
    number: 80,
    created_at: '2026-11-26T11:00:00Z',
  };
  const result = await resolvePreviewContext({
    github: fixture({ associated: [pullRequest, later] }),
    repository,
    run: { ...run, pull_requests: [later] },
    claimed: { number: 79, action: 'opened' },
  });
  assert.equal(result.number, 79);
  assert.equal(result.current, true);
});

test('rejects a PR associated with another head repository', async () => {
  const foreign = {
    ...pullRequest,
    head: { ...pullRequest.head, repo: { id: 456 } },
  };
  await assert.rejects(
    resolvePreviewContext({
      github: fixture({ associated: [foreign] }),
      repository,
      run: {
        ...run,
        pull_requests: [foreign],
      },
      claimed: { number: 79, action: 'opened' },
    }),
    /exactly one/
  );
});

test('superseded heads and lifecycle changes do not authorize preview updates', () => {
  assert.equal(
    isCurrentPreview(
      run,
      { action: 'opened' },
      {
        ...pullRequest,
        head: { ...pullRequest.head, sha: 'new-head' },
      }
    ),
    false
  );
  assert.equal(
    isCurrentPreview(
      run,
      { action: 'opened' },
      {
        ...pullRequest,
        state: 'closed',
      }
    ),
    false
  );
});

test('rejects malformed preview context', async () => {
  for (const claimed of [
    null,
    { number: 79.5, action: 'opened' },
    { number: 79, action: 'delete' },
  ]) {
    await assert.rejects(
      resolvePreviewContext({ github: fixture(), repository, run, claimed }),
      /Invalid preview context/
    );
  }
});

test('recognizes an existing staging ref', async () => {
  const github = { rest: { git: { getRef: async () => ({ data: {} }) } } };
  assert.equal(await stagedPreviewsExist(github, repository), true);
});

test('only a missing staging ref permits production-only publication', async () => {
  for (const status of [404, 403, 500]) {
    const error = Object.assign(new Error('GitHub ref request failed'), {
      status,
    });
    const github = {
      rest: {
        git: {
          getRef: async () => {
            throw error;
          },
        },
      },
    };
    if (status === 404) {
      assert.equal(await stagedPreviewsExist(github, repository), false);
    } else {
      await assert.rejects(stagedPreviewsExist(github, repository), error);
    }
  }
});

test('lists every open pull request for the published previews', async () => {
  const github = {
    rest: { pulls: { list: 'pulls-list' } },
    paginate: async (route, parameters) => {
      assert.equal(route, 'pulls-list');
      assert.deepEqual(parameters, {
        owner: repository.owner,
        repo: repository.repo,
        state: 'open',
        per_page: 100,
      });
      return [{ number: 249 }, { number: 9 }, { number: 247 }];
    },
  };
  assert.deepEqual(
    await openPullRequestNumbers(github, repository),
    [9, 247, 249]
  );
});
