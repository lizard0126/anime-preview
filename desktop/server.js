import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadFonts, renderCardHtml } from './src/render.js';
import { screenshotBatch } from './src/screenshot.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const OUTPUT_DIR = path.join(__dirname, 'output');
const PORT = Number(process.env.PORT) || 3100;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);

    if (req.method === 'GET') {
      if (url.pathname === '/api/health') {
        return sendJson(res, 200, { ok: true });
      }
      return serveStatic(res, url.pathname);
    }

    if (req.method === 'POST' && url.pathname === '/api/preview') {
      const body = await readJson(req);
      const prepared = await prepareAnime(body?.anime);
      const html = renderCardHtml(prepared, await loadFonts());
      return sendJson(res, 200, { success: true, html });
    }

    if (req.method === 'POST' && url.pathname === '/api/export') {
      const body = await readJson(req);
      const animes = Array.isArray(body?.animes) ? body.animes : [];
      const selected = animes.filter((a) => a && a.selected !== false);
      if (!selected.length) {
        return sendJson(res, 200, { success: false, error: '没有选中的番剧' });
      }

      const fonts = await loadFonts();
      const items = [];
      let index = 1;
      for (const anime of selected) {
        const prepared = await prepareAnime(anime);
        const html = renderCardHtml(prepared, fonts);
        const safeTitle = sanitizeFilename(prepared.title || '未命名番剧');
        items.push({
          html,
          filename: `${String(index).padStart(3, '0')}_${safeTitle}.png`
        });
        index += 1;
      }

      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const outDir = path.join(OUTPUT_DIR, stamp);
      const files = await screenshotBatch(items, outDir);
      return sendJson(res, 200, { success: true, outputDir: outDir, count: files.length, files });
    }

    return sendJson(res, 404, { success: false, error: 'Not Found' });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message || String(err) });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`新番导视图片生成工具已启动: http://127.0.0.1:${PORT}`);
});

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 100 * 1024 * 1024) {
        reject(new Error('请求体过大'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(new Error('JSON 解析失败'));
      }
    });
    req.on('error', reject);
  });
}

async function serveStatic(res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  rel = decodeURIComponent(rel);

  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  try {
    const data = await fs.readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not Found');
  }
}

async function prepareAnime(anime) {
  const copy = structuredClone(anime || {});
  copy.visual = await resolveImage(copy.visual);

  const comments = [];
  for (const c of copy.comments || []) {
    const qqAvatar = c.qq ? `https://q1.qlogo.cn/g?b=qq&nk=${encodeURIComponent(c.qq)}&s=100` : '';
    const avatar = await resolveImage(c.avatar || qqAvatar);

    const images = [];
    for (const img of c.images || []) {
      const resolved = await resolveImage(img);
      if (resolved) images.push(resolved);
    }

    comments.push({ ...c, avatar, images });
  }
  copy.comments = comments;
  return copy;
}

async function resolveImage(src) {
  if (!src) return '';
  if (typeof src !== 'string') return '';
  if (src.startsWith('data:')) return src;

  if (/^https?:\/\//i.test(src)) {
    return fetchAsDataUrl(src);
  }

  // 本地路径
  try {
    const buf = await fs.readFile(src);
    return `data:${mimeFromExt(src)};base64,${buf.toString('base64')}`;
  } catch {
    return '';
  }
}

async function fetchAsDataUrl(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0' }
    });
    clearTimeout(timer);
    if (!resp.ok) return '';

    const buf = Buffer.from(await resp.arrayBuffer());
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    const mime = ct.includes('png')
      ? 'image/png'
      : ct.includes('webp')
        ? 'image/webp'
        : ct.includes('gif')
          ? 'image/gif'
          : ct.includes('svg')
            ? 'image/svg+xml'
            : 'image/jpeg';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return '';
  }
}

function mimeFromExt(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return { '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' }[ext] || 'image/jpeg';
}

function sanitizeFilename(title) {
  return String(title).replace(/[\\/:*?"<>|\r\n]/g, '_').trim().slice(0, 80) || '未命名番剧';
}
