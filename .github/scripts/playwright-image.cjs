const { existsSync, readFileSync } = require('node:fs');

// The file the Playwright image records its name and Playwright version in.
const DOCKER_INFO = '/ms-playwright/.docker-info';

/**
 * Compares the Playwright image a job runs in with the lockfile's
 * @playwright/test. Browsers in the image only work with that version, so a
 * job in another image fails later with a missing browser.
 */
function checkPlaywrightImage({ lockfile, dockerInfo }) {
  const locked =
    lockfile.packages?.['node_modules/@playwright/test']?.version ?? '';
  if (!locked) {
    throw new Error('package-lock.json has no node_modules/@playwright/test.');
  }
  const expected = `mcr.microsoft.com/playwright:v${locked}-noble`;
  if (!dockerInfo) {
    return {
      ok: false,
      message: `This job doesn't run in a Playwright image. Run it in ${expected}.`,
    };
  }
  const summary = `The job runs in ${dockerInfo.dockerImageName}, and the lockfile has @playwright/test ${locked}.`;
  return dockerInfo.driverVersion === locked
    ? { ok: true, message: summary }
    : {
        ok: false,
        message: `${summary} Change the job container to ${expected}, to match the lockfile.`,
      };
}

if (require.main === module) {
  const result = checkPlaywrightImage({
    lockfile: JSON.parse(readFileSync('package-lock.json', 'utf8')),
    dockerInfo: existsSync(DOCKER_INFO)
      ? JSON.parse(readFileSync(DOCKER_INFO, 'utf8'))
      : undefined,
  });
  if (result.ok) {
    console.log(result.message);
  } else {
    console.log(`::error::${result.message}`);
    process.exitCode = 1;
  }
}

module.exports = { checkPlaywrightImage };
