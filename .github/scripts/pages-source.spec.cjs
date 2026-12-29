const assert = require('node:assert/strict');
const test = require('node:test');
const { isCurrentSource, resolvePagesSource } = require('./pages-source.cjs');

const repository = { owner: 'wintermuted', repo: 'inventory' };
const ciRun = {
  name: 'CI',
  id: 7,
  head_sha: 'main-sha',
  run_attempt: 1,
  event: 'workflow_dispatch',
  head_branch: 'main',
  head_repository: { full_name: 'wintermuted/inventory' },
};

/**
 * Fakes the GitHub API. `sites` lists the runs that kept a `pages-site`
 * artifact, and `expired` those whose artifact has expired.
 */
function fixture({
  attempt = 1,
  head = 'main-sha',
  sites = [7],
  expired = [],
} = {}) {
  return {
    rest: {
      actions: {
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

test('publishes a CI run only for a manual run on main', async () => {
  assert.deepEqual(
    await resolvePagesSource({
      github: fixture(),
      repository,
      workflowRun: ciRun,
    }),
    { runId: 7, sha: 'main-sha', attempt: 1, site: true, publish: true }
  );
  for (const workflowRun of [
    { ...ciRun, event: 'push' },
    { ...ciRun, event: 'pull_request', head_branch: 'feature' },
    { ...ciRun, head_branch: 'feature' },
    { ...ciRun, head_repository: { full_name: 'someone/inventory' } },
  ]) {
    const source = await resolvePagesSource({
      github: fixture(),
      repository,
      workflowRun,
    });
    assert.equal(source.site, true);
    assert.equal(source.publish, false);
  }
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

test('skips a CI run once main moves on or the run is re-run', async () => {
  const source = { runId: 7, sha: 'main-sha', attempt: 1 };
  const check = (github) => isCurrentSource({ github, repository, source });
  assert.equal(await check(fixture()), true);
  assert.equal(await check(fixture({ head: 'next-sha' })), false);
  assert.equal(await check(fixture({ attempt: 2 })), false);
});
