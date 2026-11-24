const { readCachedProjectGraph } = require('@nx/devkit');
const { readFileMapCache } = require('@nx/devkit/internal');

// Fail rather than silently skipping boundaries when lint is run outside Nx.
readCachedProjectGraph();
if (!readFileMapCache()?.fileMap?.projectFileMap) {
  throw new Error('Nx file map is unavailable; run lint through Nx.');
}

module.exports = require('@nx/eslint-plugin/nx');
