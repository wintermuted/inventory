// Picks the CI run whose site and WCAG checks badge a Pages deploy publishes,
// and checks, just before it deploys, that the run is still the one to publish.

const CI_WORKFLOW = 'ci.yml';

/**
 * Returns the newest finished push run of CI on main that wasn't cancelled, or
 * `undefined` if there's none. The deploy skips cancelled runs, so one never
 * describes the live site.
 */
async function newestMainRun(github, repository) {
  const { data } = await github.rest.actions.listWorkflowRuns({
    owner: repository.owner,
    repo: repository.repo,
    workflow_id: CI_WORKFLOW,
    branch: 'main',
    event: 'push',
    status: 'completed',
    per_page: 20,
  });
  return data.workflow_runs.find((run) => run.conclusion !== 'cancelled');
}

/**
 * Returns the CI run a Pages deploy publishes: after CI, the run that
 * finished, which only a push to main publishes; after a preview is staged,
 * the newest finished push run of CI on main, so the deploy republishes main's
 * site with the new preview.
 *
 * @throws `Error` after a preview if CI has never finished a push run on main.
 */
async function resolvePagesSource({ github, repository, workflowRun }) {
  if (workflowRun.name === 'CI') {
    return {
      runId: workflowRun.id,
      sha: workflowRun.head_sha,
      attempt: workflowRun.run_attempt,
      publish:
        workflowRun.event === 'push' &&
        workflowRun.head_branch === 'main' &&
        workflowRun.head_repository?.full_name ===
          `${repository.owner}/${repository.repo}`,
    };
  }
  const run = await newestMainRun(github, repository);
  if (!run) {
    throw new Error('CI has not finished a push run on main to publish.');
  }
  return {
    runId: run.id,
    sha: run.head_sha,
    attempt: run.run_attempt,
    publish: true,
  };
}

/**
 * Returns whether the CI run a deploy is about to publish is still the one to
 * publish. Its attempt must be the run's latest, since a re-run of the same
 * commit can have another result. After CI, its commit must still be main's
 * head; after a preview, it must still be CI's newest finished run on main, so
 * the preview never takes the site back to an older build.
 */
async function isCurrentSource({ github, repository, workflowRun, source }) {
  const { data: run } = await github.rest.actions.getWorkflowRun({
    owner: repository.owner,
    repo: repository.repo,
    run_id: source.runId,
  });
  if (run.run_attempt !== source.attempt) return false;
  if (workflowRun.name === 'CI') {
    const { data: branch } = await github.rest.repos.getBranch({
      owner: repository.owner,
      repo: repository.repo,
      branch: 'main',
    });
    return branch.commit.sha === source.sha;
  }
  const newest = await newestMainRun(github, repository);
  return newest?.id === source.runId;
}

module.exports = { isCurrentSource, resolvePagesSource };
