// Picks the CI run whose site and WCAG checks badge a Pages deploy publishes,
// and checks, just before it deploys, that the run is still the one to publish.

const CI_WORKFLOW = 'ci.yml';

/** The name of the artifact in which a CI run keeps the site it built. */
const SITE_ARTIFACT = 'pages-site';

/**
 * Returns whether a CI run kept a site to publish that hasn't expired. Runs
 * from before CI built the site, and runs whose build failed, have none.
 */
async function hasSite(github, repository, runId) {
  const { data } = await github.rest.actions.listWorkflowRunArtifacts({
    owner: repository.owner,
    repo: repository.repo,
    run_id: runId,
    name: SITE_ARTIFACT,
  });
  return data.artifacts.some((artifact) => !artifact.expired);
}

/**
 * Returns the newest finished push run of CI on main that wasn't cancelled and
 * kept a site, or `undefined` if there's none. The deploy skips cancelled runs
 * and runs without a site, so neither ever describes the live site.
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
  for (const run of data.workflow_runs) {
    if (run.conclusion === 'cancelled') continue;
    if (await hasSite(github, repository, run.id)) return run;
  }
  return undefined;
}

/**
 * Returns the CI run a Pages deploy publishes: after CI, the run that
 * finished, which only a push to main publishes; after a preview is staged,
 * the newest finished push run of CI on main that kept a site, so the deploy
 * republishes main's site with the new preview.
 *
 * @returns The run's ID, commit and attempt; `site`, whether it kept a site,
 * which is false, with no run, after a preview when no main run has one; and
 * `publish`, whether to deploy it, which is never true without a site.
 */
async function resolvePagesSource({ github, repository, workflowRun }) {
  if (workflowRun.name === 'CI') {
    const site = await hasSite(github, repository, workflowRun.id);
    return {
      runId: workflowRun.id,
      sha: workflowRun.head_sha,
      attempt: workflowRun.run_attempt,
      site,
      publish:
        site &&
        workflowRun.event === 'push' &&
        workflowRun.head_branch === 'main' &&
        workflowRun.head_repository?.full_name ===
          `${repository.owner}/${repository.repo}`,
    };
  }
  const run = await newestMainRun(github, repository);
  if (!run) return { site: false, publish: false };
  return {
    runId: run.id,
    sha: run.head_sha,
    attempt: run.run_attempt,
    site: true,
    publish: true,
  };
}

/**
 * Returns whether the CI run a deploy is about to publish is still the one to
 * publish. Its attempt must be the run's latest, since a re-run of the same
 * commit can have another result. After CI, its commit must still be main's
 * head; after a preview, it must still be CI's newest finished run on main
 * with a site, so the preview never takes the site back to an older build.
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
