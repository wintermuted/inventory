const assert = require('node:assert/strict');
const test = require('node:test');
const { checkPlaywrightImage } = require('./playwright-image.cjs');

const lockfile = {
  packages: { 'node_modules/@playwright/test': { version: '1.65.1' } },
};

test('passes in the image for the lockfile version', () => {
  assert.deepEqual(
    checkPlaywrightImage({
      lockfile,
      dockerInfo: {
        dockerImageName: 'mcr.microsoft.com/playwright:v1.65.1-noble',
        driverVersion: '1.65.1',
      },
    }),
    {
      ok: true,
      message:
        'The job runs in mcr.microsoft.com/playwright:v1.65.1-noble, and the lockfile has @playwright/test 1.65.1.',
    }
  );
});

test('names the image to use when the versions differ', () => {
  const result = checkPlaywrightImage({
    lockfile,
    dockerInfo: {
      dockerImageName: 'mcr.microsoft.com/playwright:v1.64.0-noble',
      driverVersion: '1.64.0',
    },
  });
  assert.equal(result.ok, false);
  assert.match(
    result.message,
    /Change the job container to mcr\.microsoft\.com\/playwright:v1\.65\.1-noble/
  );
});

test('fails outside a Playwright image', () => {
  assert.deepEqual(checkPlaywrightImage({ lockfile, dockerInfo: undefined }), {
    ok: false,
    message:
      "This job doesn't run in a Playwright image. Run it in mcr.microsoft.com/playwright:v1.65.1-noble.",
  });
});
