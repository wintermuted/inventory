// Picks the CI run whose site and WCAG checks badge a Pages deploy publishes,
// and checks, just before it deploys, that the run is still the one to publish.

/** The name of the artifact in which a CI run keeps the site it built. */
const SITE_ARTIFACT = 'pages-site';

/**
 * Returns whether a CI run kept a site to publish that hasn't expired. Runs
 * whose build failed have none.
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
 * Returns the CI run a Pages deploy publishes: the run that finished. Only a
 * manual run on main publishes, because only it builds for the old GitHub
 * Pages address; pushes deploy to Cloudflare instead (ADR 0012).
 *
 * @returns The run's ID, commit and attempt; `site`, whether it kept a site;
 * and `publish`, whether to deploy it, which is never true without a site.
 */
async function resolvePagesSource({ github, repository, workflowRun }) {
  const site = await hasSite(github, repository, workflowRun.id);
  return {
    runId: workflowRun.id,
    sha: workflowRun.head_sha,
    attempt: workflowRun.run_attempt,
    site,
    publish:
      site &&
      workflowRun.event === 'workflow_dispatch' &&
      workflowRun.head_branch === 'main' &&
      workflowRun.head_repository?.full_name ===
        `${repository.owner}/${repository.repo}`,
  };
}

/**
 * Returns whether the CI run a deploy is about to publish is still the one to
 * publish: its attempt must be the run's latest, since a re-run of the same
 * commit can have another result, and its commit must still be main's head.
 */
async function isCurrentSource({ github, repository, source }) {
  const { data: run } = await github.rest.actions.getWorkflowRun({
    owner: repository.owner,
    repo: repository.repo,
    run_id: source.runId,
  });
  if (run.run_attempt !== source.attempt) return false;
  const { data: branch } = await github.rest.repos.getBranch({
    owner: repository.owner,
    repo: repository.repo,
    branch: 'main',
  });
  return branch.commit.sha === source.sha;
}

module.exports = { isCurrentSource, resolvePagesSource };
