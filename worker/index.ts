import { Hono } from 'hono';

type Bindings = {
  ASSETS?: Fetcher;
};

const app = new Hono<{ Bindings: Bindings }>();

app.get('/api/health', (c) => {
  return c.json({
    ok: true,
    service: 'meowscope',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

app.all('*', async (c) => {
  if (c.env?.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.text('MeowScope API Worker — static assets binding unavailable', 404);
});

export default app;
