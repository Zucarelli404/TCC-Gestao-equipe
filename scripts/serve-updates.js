/**
 * Servidor local para teste e demonstração do Sistema de Atualização Automática
 * Permite testar o fluxo completo de atualização sem necessidade de publicar na internet.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.UPDATE_PORT || 4000;
const DIST_DIR = path.join(__dirname, '..', 'dist');

const server = http.createServer((req, res) => {
  // CORS para permitir acesso local
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  // Remove prefixos como /updates/
  let reqPath = decodeURIComponent(req.url.replace(/^\/updates\/?/, '/'));
  if (reqPath === '/' || reqPath === '') reqPath = '/latest.yml';

  let filePath = path.join(DIST_DIR, reqPath);

  if (!fs.existsSync(filePath)) {
    // Fallback: se o nome no manifesto for sanitizado (ex: gestao-equipes-setup-1.0.0.exe vs Gestão de Equipes Setup 1.0.0.exe)
    try {
      const files = fs.readdirSync(DIST_DIR);
      const versionMatch = reqPath.match(/\d+\.\d+\.\d+/);
      const isExe = reqPath.toLowerCase().endsWith('.exe');
      const isBlockmap = reqPath.toLowerCase().endsWith('.blockmap');

      const matched = files.find(f => {
        if (isBlockmap && !f.toLowerCase().endsWith('.blockmap')) return false;
        if (isExe && (!f.toLowerCase().endsWith('.exe') || f.toLowerCase().endsWith('.blockmap'))) return false;
        if (versionMatch && !f.includes(versionMatch[0])) return false;
        if (reqPath.toLowerCase().includes('setup') && !f.toLowerCase().includes('setup')) return false;
        return true;
      });

      if (matched) {
        filePath = path.join(DIST_DIR, matched);
      }
    } catch (_) {}
  }

  if (!fs.existsSync(filePath)) {
    console.log(`[404] Arquivo não encontrado: ${reqPath} (${filePath})`);
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end(`Arquivo de atualização não encontrado em dist/: ${reqPath}`);
  }

  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = ext === '.yml' || ext === '.yaml'
    ? 'text/yaml'
    : ext === '.exe'
    ? 'application/vnd.microsoft.portable-executable'
    : 'application/octet-stream';

  console.log(`[200] Servindo: ${reqPath} (${(stat.size / 1024 / 1024).toFixed(2)} MB)`);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache'
  });

  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('====================================================');
  console.log(`📡 Servidor Local de Atualizações Ativo!`);
  console.log(`URL do feed: http://127.0.0.1:${PORT}/updates/`);
  console.log(`Pasta monitorada: ${DIST_DIR}`);
  console.log('====================================================');
  console.log('Para testar o aplicativo desktop apontando para este servidor:');
  console.log('No PowerShell:');
  console.log(`$env:UPDATE_SERVER_URL = "http://127.0.0.1:${PORT}/updates/"`);
  console.log('npm run desktop');
  console.log('====================================================');
});
