let projectData = { title: '', season: '', animes: [] };

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('loadJsonBtn').addEventListener('click', () => {
    document.getElementById('fileInput').click();
  });

  document.getElementById('fileInput').addEventListener('change', handleFile);

  document.getElementById('toggleSelectAllBtn').addEventListener('click', toggleSelectAll);
  document.getElementById('exportBtn').addEventListener('click', exportImages);

  renderAnimeList();
});

async function handleFile(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;

  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    log('JSON 解析失败', 'error');
    return;
  }

  if (!Array.isArray(data.animes)) {
    log('文件格式不正确，缺少 animes 数组', 'error');
    return;
  }

  projectData = {
    title: data.title || '新番速递',
    season: data.season || '',
    animes: data.animes.map((a) => ({ ...a, selected: a.selected !== false }))
  };

  document.getElementById('projectInfo').textContent =
    `${projectData.title}${projectData.season ? ' · ' + projectData.season : ''} · ${projectData.animes.length} 部`;

  renderAnimeList();
  log(`已导入 ${projectData.animes.length} 部番剧`, 'ok');
}

function renderAnimeList() {
  const container = document.getElementById('animeList');
  container.innerHTML = '';

  if (!projectData.animes.length) {
    container.innerHTML = `
      <div class="empty-state">
        <div>点击「导入 JSON」选择网页端导出的评论数据文件</div>
        <div>导入后可逐部预览，并批量导出发布图片</div>
      </div>`;
    updateSelectAllText();
    return;
  }

  const frag = document.createDocumentFragment();

  projectData.animes.forEach((anime, index) => {
    const card = document.createElement('div');
    card.className = 'anime-card';
    card.innerHTML = `
      <div class="anime-row">
        <input type="checkbox" class="anime-select" data-index="${index}" ${anime.selected !== false ? 'checked' : ''} />
        <span class="anime-index">#${index + 1}</span>
        <div class="anime-title-box">
          <div class="anime-title">${escapeHtml(anime.title || '未命名番剧')}</div>
          ${anime.subtitle ? `<div class="anime-subtitle">${escapeHtml(anime.subtitle)}</div>` : ''}
        </div>
        <span class="anime-comments">${(anime.comments || []).length} 条评论</span>
        <button class="preview-btn" data-index="${index}">预览</button>
      </div>`;
    frag.appendChild(card);
  });

  container.appendChild(frag);
  bindAnimeEvents();
  updateSelectAllText();
}

function bindAnimeEvents() {
  document.querySelectorAll('.anime-select').forEach((cb) => {
    cb.addEventListener('change', (e) => {
      projectData.animes[Number(e.target.dataset.index)].selected = e.target.checked;
      updateSelectAllText();
    });
  });

  document.querySelectorAll('.preview-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => preview(Number(e.target.dataset.index)));
  });
}

async function preview(index) {
  const anime = projectData.animes[index];
  if (!anime) return;

  const container = document.getElementById('previewContainer');
  container.innerHTML = '<div class="preview-loading">正在生成预览…</div>';

  try {
    const res = await fetch('/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ anime })
    });
    const result = await res.json();
    if (!result.success) throw new Error(result.error || '预览失败');

    const iframe = document.createElement('iframe');
    iframe.className = 'preview-frame';
    iframe.srcdoc = result.html;
    container.innerHTML = '';
    container.appendChild(iframe);
  } catch (err) {
    container.innerHTML = `<div class="preview-error">${escapeHtml(err.message)}</div>`;
  }
}

async function exportImages() {
  const selected = projectData.animes.filter((a) => a.selected !== false);
  if (!selected.length) {
    log('请先勾选要导出的番剧', 'error');
    return;
  }

  const btn = document.getElementById('exportBtn');
  btn.disabled = true;
  btn.textContent = '生成中…';
  log(`开始生成 ${selected.length} 张图片…`, 'info');

  try {
    const res = await fetch('/api/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ animes: selected })
    });
    const result = await res.json();
    if (!result.success) throw new Error(result.error || '导出失败');

    log(`✅ 已生成 ${result.count} 张图片`, 'ok');
    log(`输出目录：${result.outputDir}`, 'info');
  } catch (err) {
    log(`导出失败：${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '导出图片';
  }
}

function toggleSelectAll() {
  if (!projectData.animes.length) return;
  const allSelected = projectData.animes.every((a) => a.selected !== false);
  projectData.animes.forEach((a) => (a.selected = !allSelected));
  renderAnimeList();
}

function updateSelectAllText() {
  const btn = document.getElementById('toggleSelectAllBtn');
  if (!projectData.animes.length) {
    btn.textContent = '全选';
    return;
  }
  btn.textContent = projectData.animes.every((a) => a.selected !== false) ? '取消全选' : '全选';
}

function log(msg, level) {
  const el = document.getElementById('log');
  const colors = { ok: '#52c41a', error: '#ff7875', info: '#8fa6ff' };
  el.innerHTML += `<div style="color:${colors[level] || '#d8d8d8'}">${escapeHtml(msg)}</div>`;
  el.scrollTop = el.scrollHeight;
}

function escapeHtml(text) {
  if (text == null) return '';
  const d = document.createElement('div');
  d.textContent = String(text);
  return d.innerHTML;
}
