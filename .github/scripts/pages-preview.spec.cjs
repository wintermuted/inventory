const assert = require('node:assert/strict');
const test = require('node:test');
const {
  openPullRequestNumbers,
  stagedPreviewsExist,
} = require('./pages-preview.cjs');

const repository = { owner: 'wintermuted', repo: 'inventory' };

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
