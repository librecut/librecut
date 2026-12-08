export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/librecut') {
      return Response.redirect(`${url.origin}/librecut/${url.search}`, 301);
    }
    // The editor is pre-rendered once (project "_"); every project URL maps to that
    // shell and the page reads the real project id from the URL.
    const rewritten = url.pathname.replace(
      /^\/librecut\/editor\/(?!_(?:\/|$))[^/]+/,
      '/librecut/editor/_',
    );
    if (rewritten !== url.pathname) {
      url.pathname = rewritten;
      return env.ASSETS.fetch(new Request(url, request));
    }
    return env.ASSETS.fetch(request);
  },
};
