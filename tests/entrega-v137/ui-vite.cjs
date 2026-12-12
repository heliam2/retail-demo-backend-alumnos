const path = require('node:path');
const { pathToFileURL } = require('node:url');
async function main() {
  if (!process.send) throw new Error('Only the owned UI controller may start Vite');
  const secret = process.env.QA_UI_SECRET, instance = process.env.QA_UI_INSTANCE;
  if (!secret || !instance) throw new Error('Missing owned Vite instance proof');
  const [root, api, portText] = process.argv.slice(2), port = Number(portText);
  require('./ui-runtime.cjs').assertOrigin(api.replace(/\/api$/, ''));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid Vite port');
  const resolve = name => pathToFileURL(require.resolve(name, { paths: [root] })).href;
  const vite = await import(resolve('vite'));
  const { createServer } = vite.createServer ? vite : vite.default;
  const react = (await import(resolve('@vitejs/plugin-react'))).default;
  const apiOrigin = new URL(api).origin;
  const ownership = { name: 'qa-owned-instance', configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.headers['x-qa-fixture'] !== secret) { res.statusCode = 404; res.end(); return; }
      if (req.url === '/__qa_v137/context') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ isolated: true, instance })); return; }
      next();
    });
  } };
  const server = await createServer({ root, configFile: false, envFile: false, cacheDir: path.join(root, '.vite-cache'), plugins: [ownership, react()],
    resolve: { alias: { '@': path.join(root, 'src') } },
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify(api) },
    server: { host: '127.0.0.1', port, strictPort: true, hmr: false, cors: false, headers: {
      'Content-Security-Policy': `default-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' ${apiOrigin}; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'`,
    } }, logLevel: 'silent' });
  process.on('disconnect', () => server.close().then(() => process.exit(0)));
  await server.listen(); process.send({ ready: true });
}
main().catch(() => { process.exitCode = 2; });
