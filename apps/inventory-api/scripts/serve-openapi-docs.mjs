import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const swaggerUiDistPath = require.resolve('swagger-ui-dist/swagger-ui.css');
const swaggerUiRoot = swaggerUiDistPath.slice(0, -'swagger-ui.css'.length);
const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const openApiPath = join(packageRoot, 'docs', 'openapi.yaml');
const host = process.env.INVENTORY_SWAGGER_HOST?.trim() || 'localhost';
const port = Number(process.env.INVENTORY_SWAGGER_PORT ?? '3334');

if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
  throw new Error('INVENTORY_SWAGGER_PORT must be an integer from 1 to 65535.');
}

const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.png', 'image/png'],
  ['.yaml', 'application/yaml; charset=utf-8'],
]);

function send(response, statusCode, body, contentType) {
  response.writeHead(statusCode, {
    'content-type': contentType,
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-store',
  });
  response.end(body);
}

function sendAsset(response, assetName) {
  const assetPath = join(swaggerUiRoot, assetName);
  const contentType =
    contentTypes.get(extname(assetName)) ?? 'application/octet-stream';
  response.writeHead(200, {
    'content-type': contentType,
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-store',
  });
  createReadStream(assetPath).pipe(response);
}

function renderHtml(openApiDocument) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Inventory API Swagger Docs</title>
    <link rel="stylesheet" href="/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/swagger-ui-bundle.js"></script>
    <script src="/swagger-ui-standalone-preset.js"></script>
    <script>
      window.ui = SwaggerUIBundle({
        spec: ${JSON.stringify(openApiDocument)},
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIStandalonePreset
        ],
        layout: 'StandaloneLayout'
      });
    </script>
  </body>
</html>`;
}

const openApiDocument = await readFile(openApiPath, 'utf8');

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', `http://${host}:${port}`);
  if (request.method !== 'GET') {
    response.writeHead(405, { allow: 'GET' });
    response.end();
    return;
  }

  if (url.pathname === '/' || url.pathname === '/index.html') {
    send(
      response,
      200,
      renderHtml(openApiDocument),
      'text/html; charset=utf-8'
    );
    return;
  }

  if (url.pathname === '/openapi.yaml') {
    send(response, 200, openApiDocument, 'application/yaml; charset=utf-8');
    return;
  }

  if (
    url.pathname === '/swagger-ui.css' ||
    url.pathname === '/swagger-ui-bundle.js' ||
    url.pathname === '/swagger-ui-standalone-preset.js'
  ) {
    sendAsset(response, url.pathname.slice(1));
    return;
  }

  send(response, 404, 'Not found', 'text/plain; charset=utf-8');
});

server.listen(port, host, () => {
  console.log(`Inventory API Swagger docs listening on http://${host}:${port}`);
  console.log(`OpenAPI document: http://${host}:${port}/openapi.yaml`);
});
