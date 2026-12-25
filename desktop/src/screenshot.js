import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const BROWSER_PATHS = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
];

function findBrowser() {
  for (const p of BROWSER_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('未找到 Edge 或 Chrome 浏览器');
}

export async function screenshotBatch(items, outputDir, log) {
  await fsp.mkdir(outputDir, { recursive: true });

  const userDataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'anime-preview-edge-'));
  let browser;

  const saved = [];
  try {
    browser = await puppeteer.launch({
      executablePath: findBrowser(),
      headless: true,
      userDataDir,
      args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none']
    });

    for (const item of items) {
      const page = await browser.newPage();
      try {
        await page.setViewport({ width: 800, height: 600 });
        await page.setContent(item.html, { waitUntil: 'load' });
        await page.evaluate(async () => {
          try { await document.fonts.ready; } catch { /* ignore */ }
        });

        const outPath = path.join(outputDir, item.filename);
        await page.screenshot({ path: outPath, fullPage: true, type: 'png' });
        saved.push(path.basename(outPath));
        log?.(`已生成: ${item.filename}`);
      } finally {
        await page.close();
      }
    }
  } finally {
    try {
      if (browser) await browser.close();
    } catch {
      /* ignore */
    }
    await fsp.rm(userDataDir, { recursive: true, force: true }).catch(() => {});
  }

  return saved;
}
