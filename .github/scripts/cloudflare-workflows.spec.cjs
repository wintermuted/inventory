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

  test('publish the site artifact into the folder the Worker serves', () => {
    assert.equal(assets, 'apps/inventory-web/dist');
    const site = job(ci, 'site');
    assert.ok(
      site.includes(
        'stage-site.cjs tmp/site/inventory-web/dist tmp/site/inventory-storybook/dist\n'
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
    assert.ok(job(ci, 'build').includes(`SITE_URL: ${address}\n`));
    assert.ok(job(ci, 'cloudflare').includes(`\n      url: ${address}\n`));
    const health = job(ci, 'cloudflare-health');
    assert.ok(health.includes(`url="${address}$1"`));
    assert.ok(
      health.includes(`check "" 'property="og:url" content="${address}"'`)
    );
    assert.ok(
      health.includes(`check robots.txt 'Sitemap: ${address}sitemap.xml'`)
    );
    assert.ok(health.includes(`check sitemap.xml '<loc>${address}</loc>'`));
    assert.match(health, /permissions: \{\}/);
    assert.doesNotMatch(health, /environment:|secrets\./);
  });

  // A shallow clone dates every file to the newest commit, so the build would
  // leave lastmod out.
  test("build from the full history, for the sitemap's lastmod", () => {
    assert.match(
      job(ci, 'build'),
      /- uses: actions\/checkout@v4\n {8}with:\n {10}fetch-depth: 0\n/
    );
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

  // The old address keeps its last Pages release, which says the app has
  // moved, and nothing may replace it (corpo's hosting runbook, step 4). The
  // old preview cleanup pushed to gh-pages with a script, which needs
  // `contents: write`, so no workflow gets that either.
  test('nothing publishes to GitHub Pages or pushes to its gh-pages branch', () => {
    for (const [name, text] of Object.entries(workflows)) {
      assert.doesNotMatch(
        text,
        /uses: (actions\/(configure-pages|upload-pages-artifact|deploy-pages)|rossjrw\/pr-preview-action|peaceiris\/actions-gh-pages|JamesIves\/github-pages-deploy-action)@|pages: write|contents: write|gh-pages/,
        name
      );
    }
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
 * Writes `files` into `site/` in a new folder, then runs `script` there under
 * `bash -e`, as Actions does, with `stubs` defined first, and returns its exit
 * status and output.
 */
function runScript(t, script, files, stubs = '', env = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'inventory-cloudflare-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, 'site', file)), { recursive: true });
    writeFileSync(join(folder, 'site', file), text);
  }
  const result = spawnSync(
    'bash',
    ['--noprofile', '--norc', '-eo', 'pipefail', '-c', stubs + script],
    { cwd: folder, encoding: 'utf8', env: { ...process.env, ...env } }
  );
  return { status: result.status, output: result.stdout + result.stderr };
}

describe("the search files' check", () => {
  const site = job(ci, 'site');
  const script = stepScript(site, 'Check robots.txt and the sitemap');
  const env = { SITE_URL: /\n {10}SITE_URL: (\S+)\n/.exec(site)?.[1] };
  // The step runs in the folder the site artifact keeps, and runScript writes
  // the files into site/.
  const inSite = 'cd site\n';
  const page = (
    path,
    lastmod = '    <lastmod>2026-12-29T11:01:03-08:00</lastmod>\n'
  ) => `  <url>\n    <loc>${address}${path}</loc>\n${lastmod}  </url>\n`;
  const listed = [
    '',
    'cooking-actions',
    'cooking-tools',
    'download',
    'accessibility/',
  ];
  const files = {
    'robots.txt': `User-agent: *\nAllow: /\n\nSitemap: ${address}sitemap.xml\n`,
    'sitemap.xml': `<urlset>\n${listed.map((path) => page(path)).join('')}</urlset>\n`,
  };

  test('checks the folder the site artifact keeps', () => {
    const folder = /\n {10}path: (\S+)\n {10}if-no-files-found/.exec(
      site.slice(site.indexOf('- name: Keep the site'))
    )[1];
    assert.ok(
      site.includes(
        `- name: Check robots.txt and the sitemap\n        working-directory: ${folder}\n`
      )
    );
  });

  test(
    "passes the files the build writes for the site's address",
    { skip: !hasBash },
    (t) => {
      assert.equal(env.SITE_URL, address);
      const { status, output } = runScript(t, script, files, inSite, env);
      assert.equal(status, 0, output);
    }
  );

  test(
    'fails a wrong sitemap address, a missing page or date',
    { skip: !hasBash },
    (t) => {
      for (const [change, message] of [
        [
          { 'robots.txt': 'Sitemap: https://example.com/sitemap.xml\n' },
          "robots.txt doesn't name",
        ],
        [
          {
            'sitemap.xml': listed
              .slice(0, -1)
              .map((path) => page(path))
              .join(''),
          },
          `doesn't list ${address}accessibility/`,
        ],
        [
          { 'sitemap.xml': listed.map((path) => page(path, '')).join('') },
          'dates 0 of its 5 pages',
        ],
      ]) {
        const { status, output } = runScript(
          t,
          script,
          { ...files, ...change },
          inSite,
          env
        );
        assert.equal(status, 1, output);
        assert.ok(
          output.includes('::error::') && output.includes(message),
          output
        );
      }
    }
  );
});

describe('the health check', () => {
  const script = stepScript(
    job(ci, 'cloudflare-health'),
    'Check the home page, a deep link, the manifest, the statement, the catalog, the badge and the search files'
  );
  const site = {
    'index.html': `<meta property="og:url" content="${address}">`,
    'manifest.webmanifest': '{"start_url":"/"}',
    'accessibility/index.html':
      '<title>Accessibility statement | Inventory</title>',
    'storybook/index.json': '{"v":5,"entries":{}}',
    'badges/accessibility.json': '{"schemaVersion":1}',
    'robots.txt': `User-agent: *\nSitemap: ${address}sitemap.xml\n`,
    'sitemap.xml': `<urlset><url><loc>${address}</loc></url></urlset>\n`,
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
        'robots.txt',
        'sitemap.xml',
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
