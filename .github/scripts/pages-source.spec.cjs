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

/**
 * Fakes the GitHub API. `sites` lists the runs that kept a `pages-site`
 * artifact, and `expired` those whose artifact has expired.
 */
function fixture({
  mainRuns = [],
  attempt = 1,
  head = 'main-sha',
  sites = [7, 11, 12, 13],
  expired = [],
} = {}) {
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
        listWorkflowRunArtifacts: async ({ run_id: runId, ...parameters }) => {
          assert.deepEqual(parameters, { ...repository, name: 'pages-site' });
          const artifacts = [...sites, ...expired]
            .filter((id) => id === runId)
            .map((id) => ({
              name: 'pages-site',
              expired: expired.includes(id),
            }));
          return { data: { artifacts } };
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
    { runId: 7, sha: 'main-sha', attempt: 1, site: true, publish: true }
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
  assert.equal(source.site, true);
  assert.equal(source.publish, false);
});

test('skips a CI run that kept no site', async () => {
  for (const github of [
    fixture({ sites: [] }),
    fixture({ sites: [], expired: [7] }),
  ]) {
    assert.deepEqual(
      await resolvePagesSource({ github, repository, workflowRun: ciRun }),
      { runId: 7, sha: 'main-sha', attempt: 1, site: false, publish: false }
    );
  }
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
    site: true,
    publish: true,
  });
});

test('republishes the newest main run that kept a site after a preview', async () => {
  const mainRuns = [
    { id: 14, head_sha: 'unbuilt-sha', run_attempt: 1, conclusion: 'failure' },
    { id: 13, head_sha: 'expired-sha', run_attempt: 1, conclusion: 'success' },
    { id: 11, head_sha: 'live-sha', run_attempt: 1, conclusion: 'success' },
  ];
  const resolve = (sites, expired) =>
    resolvePagesSource({
      github: fixture({ mainRuns, sites, expired }),
      repository,
      workflowRun: previewRun,
    });
  assert.deepEqual(await resolve([11], [13]), {
    runId: 11,
    sha: 'live-sha',
    attempt: 1,
    site: true,
    publish: true,
  });
  assert.deepEqual(await resolve([], []), { site: false, publish: false });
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
  // A newer run that kept no site doesn't replace the one being published.
  assert.equal(
    await check([
      { id: 14, conclusion: 'failure' },
      { id: 11, conclusion: 'success' },
    ]),
    true
  );
});
