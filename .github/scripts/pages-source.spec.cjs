const assert = require('node:assert/strict');
const test = require('node:test');
const { isCurrentSource, resolvePagesSource } = require('./pages-source.cjs');

const repository = { owner: 'wintermuted', repo: 'inventory' };
const ciRun = {
  name: 'CI',
  id: 7,
  head_sha: 'main-sha',
  run_attempt: 1,
  event: 'push',
  head_branch: 'main',
  head_repository: { full_name: 'wintermuted/inventory' },
};
const previewRun = { name: 'Deploy Pages preview', id: 9 };

function fixture({ mainRuns = [], attempt = 1, head = 'main-sha' } = {}) {
  return {
    rest: {
      actions: {
        listWorkflowRuns: async (parameters) => {
          assert.deepEqual(parameters, {
            ...repository,
            workflow_id: 'ci.yml',
            branch: 'main',
            event: 'push',
            status: 'completed',
            per_page: 20,
          });
          return { data: { workflow_runs: mainRuns } };
        },
        getWorkflowRun: async () => ({ data: { run_attempt: attempt } }),
      },
      repos: {
        getBranch: async () => ({ data: { commit: { sha: head } } }),
      },
    },
  };
}

test('publishes a CI run only for a push to main', async () => {
  assert.deepEqual(
    await resolvePagesSource({
      github: fixture(),
      repository,
      workflowRun: ciRun,
    }),
    { runId: 7, sha: 'main-sha', attempt: 1, publish: true }
  );
  const pullRequestRun = {
    ...ciRun,
    event: 'pull_request',
    head_branch: 'feature',
  };
  const source = await resolvePagesSource({
    github: fixture(),
    repository,
    workflowRun: pullRequestRun,
  });
  assert.equal(source.publish, false);
});

test('republishes the newest finished main run after a preview', async () => {
  const source = await resolvePagesSource({
    github: fixture({
      mainRuns: [
        {
          id: 12,
          head_sha: 'newer-sha',
          run_attempt: 1,
          conclusion: 'cancelled',
        },
        { id: 11, head_sha: 'live-sha', run_attempt: 2, conclusion: 'failure' },
      ],
    }),
    repository,
    workflowRun: previewRun,
  });
  assert.deepEqual(source, {
    runId: 11,
    sha: 'live-sha',
    attempt: 2,
    publish: true,
  });
});

test('skips a CI run once main moves on or the run is re-run', async () => {
  const source = { runId: 7, sha: 'main-sha', attempt: 1 };
  const check = (github) =>
    isCurrentSource({ github, repository, workflowRun: ciRun, source });
  assert.equal(await check(fixture()), true);
  assert.equal(await check(fixture({ head: 'next-sha' })), false);
  assert.equal(await check(fixture({ attempt: 2 })), false);
});

test('skips a preview publish once a newer main run finishes', async () => {
  const source = { runId: 11, sha: 'live-sha', attempt: 1 };
  const check = (mainRuns) =>
    isCurrentSource({
      github: fixture({ mainRuns, head: 'next-sha' }),
      repository,
      workflowRun: previewRun,
      source,
    });
  assert.equal(await check([{ id: 11, conclusion: 'success' }]), true);
  assert.equal(
    await check([
      { id: 13, conclusion: 'success' },
      { id: 11, conclusion: 'success' },
    ]),
    false
  );
});
