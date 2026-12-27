export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const res = await env.ASSETS.fetch(request);
    if (res.status === 404 && request.method === 'GET' && !url.pathname.startsWith('/assets/')) {
      return env.ASSETS.fetch(new URL('/index.html', url).toString());
    }
    return res;
  },
};
