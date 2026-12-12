export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') {
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'meowscope',
          version: '1.0.0',
          timestamp: new Date().toISOString(),
        }),
        {
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
          },
        }
      );
    }

    if (env && env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status !== 404 || url.pathname.startsWith('/api/')) {
        return assetRes;
      }
      return env.ASSETS.fetch(
        new Request(new URL('/index.html', request.url), request)
      );
    }

    return new Response('MeowScope static assets binding unavailable', {
      status: 404,
    });
  },
};
