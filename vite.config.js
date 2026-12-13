import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Dev-only middleware: serves /api/* using the same handlers Vercel runs.
// .env.local values are copied into process.env of the dev server only (never sent to the browser).
function devApi(mode) {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(mode, process.cwd(), '');
      for (const k of ['GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_FALLBACK_MODEL']) if (env[k] && !process.env[k]) process.env[k] = env[k];
      const routes = { '/api/parse': '/api/parse.js', '/api/entry': '/api/entry.js', '/api/weather-answer': '/api/weather-answer.js', '/api/plan': '/api/plan.js', '/api/crop-photo': '/api/crop-photo.js' };
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url || '').split('?')[0];
        if (!routes[path]) return next();
        try {
          const chunks = []; for await (const c of req) chunks.push(c);
          const raw = Buffer.concat(chunks).toString('utf8');
          try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
          res.status = (n) => { res.statusCode = n; return res; };
          res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
          const mod = await server.ssrLoadModule(routes[path]);
          await mod.default(req, res);
        } catch (error) {
          console.error('[dev-api] route handler failed', path, { name: /^[A-Za-z]+$/u.test(error?.name || '') ? error.name : 'Error' });
          res.statusCode = 500; res.setHeader('Content-Type', 'application/json'); res.end('{"ok":false,"error":"server"}');
        }
      });
    },
  };
}
export default defineConfig(({ mode }) => ({ plugins: [react(), devApi(mode)], test: { environment: 'node' } }));
