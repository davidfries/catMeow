export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response(JSON.stringify({ ok: false, error: 'Method Not Allowed' }), {
          status: 405,
          headers: {
            allow: 'GET, HEAD',
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
          },
        });
      }
      const body =
        request.method === 'HEAD'
          ? null
          : JSON.stringify({
              ok: true,
              service: 'meowscope',
              version: '1.0.0',
              timestamp: new Date().toISOString(),
            });
      return new Response(body, {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
        },
      });
    }

    if (url.pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ ok: false, error: 'Not Found' }), {
        status: 404,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
        },
      });
    }

    if (env && env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status !== 404 || (request.method !== 'GET' && request.method !== 'HEAD')) {
        return assetRes;
      }
      return env.ASSETS.fetch(
        new Request(new URL('/index.html', request.url), {
          method: request.method,
          headers: request.headers,
        })
      );
    }

    return new Response('MeowScope static assets binding unavailable', {
      status: 404,
    });
  },
};
