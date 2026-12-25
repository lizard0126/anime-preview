import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let fontCache = null;

export async function loadFonts() {
  if (fontCache) return fontCache;

  const fontDir = path.join(__dirname, 'fonts');
  const out = { label: '', title: '', footer: '' };

  for (const key of Object.keys(out)) {
    try {
      const buf = await fs.readFile(path.join(fontDir, `${key}.ttf`));
      out[key] = `data:font/ttf;base64,${buf.toString('base64')}`;
    } catch {
      out[key] = '';
    }
  }

  fontCache = out;
  return out;
}

export function renderCardHtml(anime, fonts) {
  const title = (anime.title || '').trim() || '未命名番剧';
  const subtitle = (anime.subtitle || '').trim();
  const visual = anime.visual || '';
  const comments = anime.comments || [];

  const titleLong = title.length > 26;

  const commentItems = comments
    .map((c) => {
      const name = (c.name || '').trim() || '匿名用户';
      const text = c.text || '';
      const avatar = c.avatar || '';
      const images = Array.isArray(c.images) ? c.images.filter(Boolean) : [];

      const medal = c.medal === '金牌'
        ? '<span class="medal medal-gold">🏅 金牌</span>'
        : c.medal === '银牌'
          ? '<span class="medal medal-silver">🥈 银牌</span>'
          : c.medal === '黑牌'
            ? '<span class="medal medal-black">⚫ 黑牌</span>'
            : '';

      const avatarHtml = avatar
        ? `<img class="avatar" src="${avatar}" alt="头像" />`
        : '<div class="avatar avatar-placeholder"></div>';

      const imageHtml = images
        .map((img) => `<img src="${img}" class="comment-image" alt="评论图片" />`)
        .join('');

      return `
        <div class="comment">
          ${avatarHtml}
          <div class="comment-content">
            <div class="comment-name">${esc(name)}${medal}</div>
            <div class="comment-text">${esc(text)}${imageHtml}</div>
          </div>
        </div>`;
    })
    .join('');

  const titleHtml = titleLong
    ? `<div class="cn-title-long">${esc(title)}</div>`
    : `<div class="title-row">
        ${subtitle ? `<div class="jp-title">${esc(subtitle)}</div>` : ''}
        <div class="cn-title">${esc(title)}</div>
      </div>`;

  const visualHtml = visual
    ? `<img class="visual-image" src="${visual}" alt="视觉图" />`
    : '<div class="visual-image visual-placeholder">暂无视觉图</div>';

  return `<!DOCTYPE html>
<html lang="zh">
<head>
  <meta charset="UTF-8" />
  <style>${buildCss(fonts)}</style>
</head>
<body>
  <div class="visual-section">
    <div class="title-box">
      <div class="label">新番速递</div>
      ${titleHtml}
    </div>
    <div class="visual-container">${visualHtml}</div>
  </div>

  <div class="comment-wrapper">
    ${commentItems || '<div class="comment-empty">暂无评论</div>'}
  </div>

  <div class="footer-credit">天央动漫社·节操部制作</div>

  <script>
    window.addEventListener('load', function () {
      setTimeout(function () {
        var cw = document.querySelector('.comment-wrapper');
        var jt = document.querySelector('.jp-title');
        if (cw && jt) {
          var mh = cw.getBoundingClientRect().bottom - jt.getBoundingClientRect().top;
          if (mh > 0) jt.style.maxHeight = mh + 'px';
        }
      }, 80);
    });
  </script>
</body>
</html>`;
}

function buildCss(fonts) {
  return `
    @font-face { font-family: 'label'; src: url('${fonts.label}') format('truetype'); }
    @font-face { font-family: 'title'; src: url('${fonts.title}') format('truetype'); }
    @font-face { font-family: 'footer'; src: url('${fonts.footer}') format('truetype'); }

    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      width: 800px;
      padding: 40px;
      background: #fffef5;
      font-family: 'Microsoft YaHei', sans-serif;
      color: #333;
    }

    .visual-section {
      display: flex;
      align-items: flex-start;
      position: relative;
      margin-bottom: 40px;
      padding-bottom: 24px;
    }

    .title-box {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      flex: 1;
      position: relative;
      z-index: 1;
    }

    .label {
      font-family: 'label', sans-serif;
      font-size: 40px;
      font-weight: bold;
      background: #fff;
      border-radius: 8px;
      color: #333;
      padding: 4px 12px;
      display: inline-block;
      margin-bottom: 24px;
      transform: skew(-15deg) translateX(-18px);
    }

    .title-row {
      position: relative;
      margin-top: 12px;
      display: flex;
      flex-direction: row;
      gap: 4px;
      line-height: 1;
      transform: translateX(-20px);
    }

    .cn-title {
      writing-mode: vertical-rl;
      text-orientation: mixed;
      font-family: 'title', sans-serif;
      line-height: 1.5;
      font-weight: bold;
      font-size: 50px;
      color: #111;
      white-space: normal;
      max-height: 700px;
      overflow-wrap: break-word;
      overflow: hidden;
    }

    .cn-title-long {
      writing-mode: vertical-rl;
      text-orientation: mixed;
      font-family: 'title', sans-serif;
      line-height: 1.5;
      font-weight: bold;
      font-size: 50px;
      color: #111;
      white-space: normal;
      height: 700px;
      overflow-wrap: break-word;
      overflow: visible;
      z-index: 0;
    }

    .jp-title {
      writing-mode: vertical-rl;
      text-orientation: mixed;
      font-family: 'title', sans-serif;
      line-height: 1.5;
      font-size: 36px;
      color: #666;
      white-space: nowrap;
      overflow: hidden;
      transform: translateY(2em);
      position: absolute;
      right: 100%;
      z-index: 0;
      max-height: 700px;
    }

    .visual-container {
      flex: 1;
      position: relative;
      display: flex;
      justify-content: flex-end;
      overflow: visible;
    }

    .visual-image {
      width: 520px;
      height: auto;
      border-radius: 0 0 520px 520px;
      object-fit: cover;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.7);
    }

    .visual-placeholder {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 520px;
      height: 520px;
      border-radius: 0 0 520px 520px;
      background: #f0efe4;
      color: #b9b4a0;
      font-size: 30px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
    }

    .comment {
      display: flex;
      align-items: flex-start;
      gap: 24px;
      margin-bottom: 48px;
      width: 100%;
      position: relative;
      z-index: 2;
    }

    .avatar {
      width: 80px;
      height: 80px;
      border-radius: 50%;
      object-fit: cover;
      flex-shrink: 0;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 1);
    }

    .avatar-placeholder {
      background: #d8d5c8;
    }

    .comment-wrapper {
      position: relative;
    }

    .comment-content {
      background: #fff;
      border-radius: 20px;
      padding: 20px;
      max-width: calc(100% - 100px);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
      word-wrap: break-word;
    }

    .comment-name {
      font-weight: bold;
      font-size: 28px;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .comment-text {
      font-size: 26px;
      color: #333;
      overflow-wrap: break-word;
      white-space: pre-line;
    }

    .comment-image {
      max-width: 100%;
      height: auto;
      display: block;
      margin-top: 12px;
      border-radius: 12px;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
      max-height: 300px;
    }

    .comment-empty {
      font-size: 26px;
      color: #b9b4a0;
      padding: 20px 0;
    }

    .medal {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
      font-weight: bold;
      padding: 2px 12px;
      border-radius: 12px;
      margin-left: 8px;
      line-height: 1.4;
    }

    .medal-gold { background: linear-gradient(135deg, #FFD700, #FFA500); color: #7B3F00; border: 2px solid #B8860B; }
    .medal-silver { background: linear-gradient(135deg, #C0C0C0, #A8A8A8); color: #333; border: 2px solid #808080; }
    .medal-black { background: linear-gradient(135deg, #333, #111); color: #fff; border: 2px solid #000; }

    .footer-credit {
      font-family: 'footer', sans-serif;
      text-align: center;
      font-size: 30px;
      color: #999;
    }
  `;
}

function esc(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
