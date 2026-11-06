const fs = require('node:fs/promises');
const path = require('node:path');
async function serve(context) {
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/config.js') return route.fulfill({ contentType: 'application/javascript', body: 'window.SCHOLARSGRAM_CONFIG = {};' });
    const rel = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = path.resolve(__dirname, '..', '.' + rel);
    if (!file.startsWith(path.resolve(__dirname, '..') + path.sep)) return route.fulfill({ status: 403 });
    try {
      const body = await fs.readFile(file);
      const contentType = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream';
      await route.fulfill({ body, contentType });
    } catch { await route.fulfill({ status: 404 }); }
  });
}
module.exports = { serve };
