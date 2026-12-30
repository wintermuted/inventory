const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join, resolve } = require('node:path');
const { describe, test } = require('node:test');

// The Cloudflare token can replace any Worker in the account, so corpo's
// hosting runbook keeps it away from untrusted code: only the deploy job and
// the two preview workflows read it, from the default branch only, and they
// run nothing but Wrangler on the site CI assembled.
// https://github.com/wintermuted/corpo/blob/main/hosting/README.md#rules-for-the-cloudflare-token

const root = resolve(__dirname, '..', '..');
const directory = join(root, '.github', 'workflows');
const workflows = Object.fromEntries(
  readdirSync(directory)
    .filter((name) => /\.ya?ml$/.test(name))
    .map((name) => [
      name,
      readFileSync(join(directory, name), 'utf8').replaceAll('\r', ''),
    ])
);
const ci = workflows['ci.yml'];
const wrangler = readFileSync(join(root, 'wrangler.jsonc'), 'utf8');

/** The Worker's address, from the custom domain route in wrangler.jsonc. */
const address = `https://${/"pattern": "([^"]+)", "custom_domain": true/.exec(wrangler)[1]}/`;

/** The folder the Worker serves, from `assets.directory` in wrangler.jsonc. */
const assets = /"directory": "\.\/([^"]+)"/.exec(wrangler)[1];

/** Returns the ids of a workflow's jobs, in order. */
const jobIds = (text) =>
  [...text.slice(text.indexOf('\njobs:\n')).matchAll(/^ {2}([\w-]+):$/gm)].map(
    ([, id]) => id
  );

/** Returns a job's lines from a workflow, up to the next job or the comment above it. */
const job = (text, id) => {
  const start = text.indexOf(`\n  ${id}:\n`);
  assert.ok(start >= 0, `the workflow has a ${id} job`);
  const next = text.slice(start + 1).search(/\n {2}\S/);
  return next < 0 ? text.slice(start) : text.slice(start, start + 1 + next);
};

/** Returns the `run` scripts in a job, each without its indentation. */
const scripts = (text) => {
  const lines = text.split('\n');
  const found = [];
  lines.forEach((line, index) => {
    const match = /^( *)(?:- )?run: (.*)$/.exec(line);
    if (!match) return;
    if (match[2] !== '|') {
      found.push(match[2]);
      return;
    }
    const body = [];
    for (const next of lines.slice(index + 1)) {
      if (next.trim() && next.search(/\S/) <= match[1].length) break;
      body.push(next);
    }
    const indent = Math.min(
      ...body.filter((l) => l.trim()).map((l) => l.search(/\S/))
    );
    found.push(body.map((l) => l.slice(indent)).join('\n'));
  });
  return found;
};

/** Returns the `run` script of the step with this name. */
const stepScript = (text, name) => {
  const start = text.indexOf(`- name: ${name}\n`);
  assert.ok(start >= 0, `there's a step named ${name}`);
  return scripts(text.slice(start))[0];
};

/** Every job that can read the Cloudflare token or its environment, as `file: job`. */
const tokenJobs = Object.entries(workflows).flatMap(([name, text]) =>
  jobIds(text)
    .filter((id) =>
      /CLOUDFLARE_API_TOKEN|environment: cloudflare\n|\n {6}name: cloudflare\n/.test(
        job(text, id)
      )
    )
    .map((id) => [`${name}: ${id}`, job(text, id)])
);

const manualOnMain =
  "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'";

describe('the Cloudflare workflows', () => {
  test('only the deploy, the preview and its cleanup can read the token', () => {
    assert.deepEqual(tokenJobs.map(([name]) => name).toSorted(), [
      'ci.yml: cloudflare',
      'cloudflare-preview-cleanup.yml: cleanup',
      'cloudflare-preview.yml: preview',
    ]);
    assert.match(
      workflows['cloudflare-preview.yml'],
      /\non:\n {2}workflow_run:\n/
    );
    assert.match(
      workflows['cloudflare-preview-cleanup.yml'],
      /\non:\n {2}pull_request_target:\n/
    );
  });

  test("run only Wrangler, with the default branch's config and no pull request code", () => {
    const allowed = [
      'actions/checkout@v4',
      'actions/setup-node@v4',
      'actions/download-artifact@v4',
    ];
    for (const [name, text] of tokenJobs) {
      for (const [, action] of text.matchAll(/uses: (\S+)/g)) {
        assert.ok(allowed.includes(action), `${name} uses ${action}`);
      }
      assert.match(
        text,
        / {10}sparse-checkout: \|\n {12}wrangler\.jsonc\n {12}package-lock\.json\n {12}\.nvmrc\n/,
        name
      );
      assert.match(text, /persist-credentials: false/, name);
      assert.doesNotMatch(
        text,
        /\bref:/,
        `${name} checks out the default branch`
      );
      assert.doesNotMatch(
        text,
        /npm (ci|install|run|test)|\bnx\b|scripts\/|tools\//,
        name
      );
      for (const script of scripts(text)) {
        assert.doesNotMatch(script, /\$\{\{/, name);
      }
      assert.match(
        text,
        /npx --yes "wrangler@\$version" (deploy|preview)/,
        name
      );
      assert.match(
        text,
        / {6}cancel-in-progress: false\n {6}queue: max\n/,
        name
      );
    }
  });

  test("deploy only pushes to main, at main's head", () => {
    const deploy = job(ci, 'cloudflare');
    assert.match(
      deploy,
      /\n {4}if: .*github\.event_name == 'push' && github\.ref == 'refs\/heads\/main' \}\}\n/
    );
    assert.match(deploy, /gh api "repos\/\$REPO\/commits\/main"/);
    const afterCheck = deploy.slice(deploy.indexOf('echo "current=true"'));
    const steps = afterCheck.split('\n      - ').slice(1);
    assert.ok(steps.length >= 4);
    for (const step of steps) {
      assert.match(step, /if: steps\.current\.outputs\.current == 'true'/);
    }
  });

  test('publish the site artifact, without Pages previews, into the folder the Worker serves', () => {
    assert.equal(assets, 'apps/inventory-web/dist');
    const site = job(ci, 'site');
    assert.ok(
      site.includes(
        'stage-pages.cjs tmp/site/inventory-web/dist tmp/site/inventory-storybook/dist "" ""\n'
      )
    );
    assert.match(
      site,
      /\n {10}name: site\n {10}path: tmp\/site\/inventory-web\/dist\n/
    );
    assert.match(
      job(ci, 'cloudflare'),
      new RegExp(`\n {10}name: site\n {10}path: ${assets} `)
    );
    const preview = workflows['cloudflare-preview.yml'];
    assert.match(preview, /SITE_ARTIFACT: site /);
    assert.match(preview, new RegExp(`\n {10}path: ${assets} `));
    assert.equal(
      /^name: (.+)$/m.exec(ci)[1],
      /workflows: \[(.+)\]/.exec(preview)[1]
    );
  });

  test('build for, deploy to and check the address in wrangler.jsonc', () => {
    assert.equal(address, 'https://inventory.jnyeholt.io/');
    assert.ok(
      job(ci, 'pages-build').includes(
        `SITE_URL: \${{ steps.pages.outputs.base_url || '${address}' }}\n`
      )
    );
    assert.ok(job(ci, 'cloudflare').includes(`\n      url: ${address}\n`));
    const health = job(ci, 'cloudflare-health');
    assert.ok(health.includes(`url="${address}$1"`));
    assert.ok(
      health.includes(`check "" 'property="og:url" content="${address}"'`)
    );
    assert.match(health, /permissions: \{\}/);
    assert.doesNotMatch(health, /environment:|secrets\./);
  });

  test('the health check retries connection errors and checks each file for its own text', () => {
    // Actions runs `bash -e`, so a curl connection error would end the job
    // instead of trying again.
    const health = job(ci, 'cloudflare-health');
    const curls = health.split('\n').filter((line) => line.includes('curl '));
    assert.ok(curls.length > 0, 'the health check uses curl');
    for (const line of curls) {
      assert.ok(
        line.includes(' || true)"'),
        `keeps trying after: ${line.trim()}`
      );
    }
    assert.match(health, /grep -qF -- "\$2" response/);
  });

  test('GitHub Pages deploys only after a manual run of CI on main', () => {
    assert.ok(
      job(ci, 'pages-build').includes(
        `if: ${manualOnMain}\n        uses: actions/configure-pages`
      )
    );
    const pages = workflows['deploy-pages.yml'];
    assert.match(pages, /\n {4}workflows: \[CI\]\n/);
    assert.ok(
      job(pages, 'site').includes(
        "github.event.workflow_run.event == 'workflow_dispatch' &&\n" +
          "      github.event.workflow_run.head_branch == 'main'\n"
      )
    );
    const deployers = Object.entries(workflows)
      .filter(([, text]) =>
        /uses: actions\/(deploy-pages|upload-pages-artifact)@/.test(text)
      )
      .map(([name]) => name);
    assert.deepEqual(deployers, ['deploy-pages.yml']);
  });

  test('pull requests get no Pages preview, and closing one still removes its old preview', () => {
    const cleanup = workflows['preview-pages.yml'];
    assert.match(
      cleanup,
      /\non:\n {2}pull_request:\n {4}branches: \[main\]\n {4}types: \[closed\]\n\n/
    );
    assert.match(cleanup, /node \.github\/scripts\/prune-previews\.cjs/);
    assert.doesNotMatch(
      cleanup,
      /uses: rossjrw\/pr-preview-action|npx nx|npm ci/
    );
  });

  test('CI needs every other job, so the required check covers the deploys', () => {
    const needs = [
      .../\n {4}needs:\n((?: {6}- [\w-]+\n)+)/
        .exec(job(ci, 'ci'))[1]
        .matchAll(/- ([\w-]+)/g),
    ].map(([, id]) => id);
    assert.deepEqual(
      needs.toSorted(),
      jobIds(ci)
        .filter((id) => id !== 'ci')
        .toSorted()
    );
  });
});

const hasBash =
  spawnSync('bash', ['--noprofile', '--norc', '-c', 'find --version'])
    .status === 0;

/**
 * Writes `files` into `base`, `site/` by default, in a new folder, then runs
 * `script` there under `bash -e`, as Actions does, with `stubs` defined first,
 * and returns its exit status and output.
 */
function runScript(t, script, files, stubs = '', env = {}, base = 'site') {
  const folder = mkdtempSync(join(tmpdir(), 'inventory-cloudflare-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, base, file)), { recursive: true });
    writeFileSync(join(folder, base, file), text);
  }
  const result = spawnSync(
    'bash',
    ['--noprofile', '--norc', '-eo', 'pipefail', '-c', stubs + script],
    { cwd: folder, encoding: 'utf8', env: { ...process.env, ...env } }
  );
  return {
    status: result.status,
    output: result.stdout + result.stderr,
    folder,
  };
}

describe('the health check', () => {
  const script = stepScript(
    job(ci, 'cloudflare-health'),
    'Check the home page, a deep link, the manifest, the statement, the catalog and the badge'
  );
  const site = {
    'index.html': `<meta property="og:url" content="${address}">`,
    'manifest.webmanifest': '{"start_url":"/"}',
    'accessibility/index.html':
      '<title>Accessibility statement | Inventory</title>',
    'storybook/index.json': '{"v":5,"entries":{}}',
    'badges/accessibility.json': '{"schemaVersion":1}',
  };

  // Serves site/ the way wrangler.jsonc does: a path with no file gets
  // index.html with a 200. The first $FAILURES requests fail to connect, as
  // curl does before the certificate is ready.
  const stubs = `
    sleep() { :; }
    curl() {
      local page="\${!#}"
      page="\${page#${address}}"
      echo x >> calls
      if [ "$(wc -l < calls)" -le "$FAILURES" ]; then printf 000; return 6; fi
      local file=site/index.html
      if [ -n "$page" ] && [ -f "site/$page" ]; then file="site/$page"
      elif [ -n "$page" ] && [ -f "site/\${page}index.html" ]; then file="site/\${page}index.html"
      fi
      cp "$file" response
      printf 200
    }
  `;

  test('tries again after a connection error', { skip: !hasBash }, (t) => {
    const { status, output } = runScript(t, script, site, stubs, {
      FAILURES: '2',
    });
    assert.equal(status, 0, output);
    assert.match(output, /attempt 1: HTTP 000/);
    assert.ok(output.includes(`${address}, attempt 3: HTTP 200`));
    assert.ok(output.includes(`${address}recipes, attempt 1: HTTP 200`));
    assert.ok(
      output.includes(
        `${address}badges/accessibility.json, attempt 1: HTTP 200`
      )
    );
  });

  test(
    'fails when a missing file gets the app with a 200',
    { skip: !hasBash },
    (t) => {
      for (const missing of [
        'storybook/index.json',
        'badges/accessibility.json',
      ]) {
        const files = { ...site };
        delete files[missing];
        const { status, output } = runScript(t, script, files, stubs, {
          FAILURES: '0',
        });
        assert.equal(status, 1, output);
        assert.ok(output.includes(`${address}${missing}, attempt 5: HTTP 200`));
        assert.ok(
          output.includes(`::error::${address}${missing} didn't return 200`)
        );
      }
    }
  );
});

// Only a manual run on main builds the old GitHub Pages address's last
// release, which tells its readers the app has moved (corpo's hosting
// runbook, step 4), and a release without the notice must never reach it.
describe('the moved notice', () => {
  const build = job(ci, 'pages-build');
  const turnOn = stepScript(build, 'Turn on the moved notice');
  const check = stepScript(build, 'Check the build has the moved notice');
  const notice = {
    'index.html': `<head><meta property="og:url" content="${address}"><link rel="canonical" href="${address}"></head>`,
    'assets/main-abc.js':
      'var a=`Inventory`,b={to:`' + address + '`,stopDate:`2027-03-29`};',
  };
  const settings = { MOVED_TO: address, MOVED_STOP_DATE: '2027-03-29' };
  const runCheck = (t, files) =>
    runScript(t, check, files, '', settings, 'apps/inventory-web/dist');

  test('only a manual run on main turns it on, before the build, and checks it after', () => {
    const steps = [
      ...build.matchAll(/- name: (.+)\n {8}(?:id: .+\n {8})?if: (.+)\n/g),
    ].map(([, name, condition]) => [name, condition]);
    assert.deepEqual(
      steps.filter(([name]) => /moved notice/.test(name)),
      [
        ['Turn on the moved notice', manualOnMain],
        ['Check the build has the moved notice', manualOnMain],
      ]
    );
    const order = [
      'Turn on the moved notice',
      'Build the app and the catalog',
      'Check the build has the moved notice',
    ].map((name) => build.indexOf(`- name: ${name}\n`));
    assert.deepEqual(
      order,
      order.toSorted((a, b) => a - b)
    );
    assert.ok(turnOn.includes(`MOVED_TO=${address}`), turnOn);
  });

  test(
    'says the old address stops 90 days after the run',
    { skip: !hasBash },
    (t) => {
      const { status, output, folder } = runScript(t, turnOn, {}, '', {
        GITHUB_ENV: 'github-env',
      });
      assert.equal(status, 0, output);
      const day = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      assert.equal(
        readFileSync(join(folder, 'github-env'), 'utf8'),
        `MOVED_TO=${address}\nMOVED_STOP_DATE=${day}\n`
      );
    }
  );

  test(
    'passes a build whose scripts have the notice in any quotes',
    { skip: !hasBash },
    (t) => {
      for (const quote of ['`', '"', "'"]) {
        const { status, output } = runCheck(t, {
          ...notice,
          'assets/main-abc.js': notice['assets/main-abc.js'].replaceAll(
            '`',
            quote
          ),
        });
        assert.equal(status, 0, output);
        assert.ok(
          output.includes(
            `The notice links to ${address} and says the old address stops on 2027-03-29.`
          ),
          output
        );
      }
    }
  );

  test(
    'fails a build without the notice, or without the new address as its canonical URL',
    { skip: !hasBash },
    (t) => {
      const cases = [
        [
          { 'assets/main-abc.js': 'var a=`Inventory`;' },
          `::error::The build's scripts don't have the moved notice's "${address}".`,
        ],
        [
          { 'assets/main-abc.js': `var b={to:\`${address}\`};` },
          `::error::The build's scripts don't have the moved notice's "2027-03-29".`,
        ],
        [
          {
            'assets/main-abc.js': `var b={to:\`${address}x\`,stopDate:\`2027-03-29\`};`,
          },
          `::error::The build's scripts don't have the moved notice's "${address}".`,
        ],
        [
          { 'index.html': `<meta property="og:url" content="${address}">` },
          `::error::index.html doesn't have <link rel="canonical" href="${address}">`,
        ],
      ];
      for (const [change, error] of cases) {
        const { status, output } = runCheck(t, { ...notice, ...change });
        assert.equal(status, 1, output);
        assert.ok(output.includes(error), output);
      }
    }
  );
});
