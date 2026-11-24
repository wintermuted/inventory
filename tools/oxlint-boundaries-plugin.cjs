const { readCachedProjectGraph, workspaceRoot } = require('@nx/devkit');
const { isAbsolute, relative, resolve, dirname } = require('node:path');

// Nx owns graph creation; missing graph data must fail, not skip enforcement.
const graph = readCachedProjectGraph();
const projects = Object.values(graph.nodes).sort(
  (left, right) => right.data.root.length - left.data.root.length
);
const normalize = (path) => path.replaceAll('\\', '/');
const projectForPath = (path) => {
  const file = normalize(relative(workspaceRoot, path));
  return projects.find(
    ({ data }) => file === data.root || file.startsWith(`${data.root}/`)
  );
};
const projectForImport = (specifier) =>
  projects.find(({ name, data }) => {
    const packageName = data.metadata?.js?.packageName ?? name;
    return specifier === packageName || specifier.startsWith(`${packageName}/`);
  });

function reaches(start, target, visited = new Set()) {
  if (start === target) return true;
  if (visited.has(start)) return false;
  visited.add(start);
  return (graph.dependencies[start] ?? []).some(
    ({ target: dependency }) =>
      graph.nodes[dependency] && reaches(dependency, target, visited)
  );
}

module.exports = {
  rules: {
    'enforce-module-boundaries': {
      meta: {
        type: 'problem',
        docs: {
          description: 'Enforce Inventory project tags and import boundaries.',
        },
        schema: [
          {
            type: 'object',
            properties: {
              depConstraints: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    sourceTag: { type: 'string' },
                    onlyDependOnLibsWithTags: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                  },
                  required: ['sourceTag', 'onlyDependOnLibsWithTags'],
                  additionalProperties: false,
                },
              },
            },
            required: ['depConstraints'],
            additionalProperties: false,
          },
        ],
        messages: { boundary: '{{message}}' },
      },
      create(context) {
        const source = projectForPath(context.filename);
        if (!source) return {};
        const constraints = context.options[0].depConstraints.filter(
          ({ sourceTag }) => source.data.tags?.includes(sourceTag)
        );
        const report = (node, message) =>
          context.report({ node, messageId: 'boundary', data: { message } });
        const check = (node, specifier) => {
          if (typeof specifier !== 'string') return;
          const local = specifier.startsWith('.');
          const absolute = isAbsolute(specifier);
          const target =
            local || absolute
              ? projectForPath(resolve(dirname(context.filename), specifier))
              : projectForImport(specifier);
          if (!target) return;
          if (source.name === target.name) {
            if (!local) {
              report(node, 'Use relative imports within the same project.');
            }
            return;
          }
          if (local || absolute) {
            report(node, 'Import other projects through their package names.');
            return;
          }
          if (reaches(target.name, source.name)) {
            report(
              node,
              `Circular dependency between "${source.name}" and "${target.name}".`
            );
            return;
          }
          if (target.data.projectType === 'application') {
            report(node, 'Applications cannot be imported by other projects.');
            return;
          }
          if (!constraints.length) {
            report(
              node,
              'The importing project has no matching tag constraint.'
            );
            return;
          }
          for (const constraint of constraints) {
            const allowed = constraint.onlyDependOnLibsWithTags;
            if (
              !allowed.includes('*') &&
              !allowed.some((tag) => target.data.tags?.includes(tag))
            ) {
              report(
                node,
                `A project tagged with "${constraint.sourceTag}" can only depend on libs tagged with ${allowed.map((tag) => `"${tag}"`).join(', ')}.`
              );
              return;
            }
          }
        };
        return {
          ImportDeclaration: (node) => check(node, node.source.value),
          ExportNamedDeclaration: (node) => check(node, node.source?.value),
          ExportAllDeclaration: (node) => check(node, node.source.value),
          ImportExpression: (node) => check(node, node.source.value),
          CallExpression(node) {
            if (
              node.callee.type === 'Identifier' &&
              node.callee.name === 'require'
            ) {
              check(node, node.arguments[0]?.value);
            }
          },
          TSImportEqualsDeclaration: (node) =>
            check(node, node.moduleReference.expression?.value),
        };
      },
    },
  },
};
