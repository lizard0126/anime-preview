const API_BASE = 'api';

let projectData = { title: '新番速递', animes: [] };
let defaultCommenter = { name: '', qq: '', avatar: '' };
let currentSeason = '';
let eventSource = null;

// ========== 启动 ==========
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('seasonInput').value = getNextSeasonCode();

  try {
    const saved = localStorage.getItem('anime-default-commenter');
    if (saved) {
      defaultCommenter = JSON.parse(saved);
      document.getElementById('defaultName').value = defaultCommenter.name || '';
      document.getElementById('defaultQQ').value = defaultCommenter.qq || '';
      updateDefaultAvatarStatus();
    }
  } catch { /* ignore */ }

  initEventListeners();
  renderAnimeList();
  startSync();
  refreshSeasonsAndLoad();
});

function saveDefaultCommenter() {
  try {
    localStorage.setItem('anime-default-commenter', JSON.stringify(defaultCommenter));
  } catch { /* ignore */ }
}

// ========== 事件绑定 ==========
function initEventListeners() {
  document.getElementById('fetchBtn').addEventListener('click', fetchAnimeList);

  document.getElementById('seasonSelect').addEventListener('change', e => {
    const season = e.target.value;
    if (!season) return;
    loadSeason(season);
  });

  document.getElementById('defaultName').addEventListener('change', e => {
    defaultCommenter.name = e.target.value;
    saveDefaultCommenter();
    renderAnimeList();
  });

  document.getElementById('defaultQQ').addEventListener('change', e => {
    defaultCommenter.qq = e.target.value;
    if (e.target.value) {
      defaultCommenter.avatar = `https://q1.qlogo.cn/g?b=qq&nk=${e.target.value}&s=100`;
    } else {
      defaultCommenter.avatar = '';
    }
    updateDefaultAvatarStatus();
    saveDefaultCommenter();
    renderAnimeList();
  });

  document.getElementById('exportBtn').addEventListener('click', exportComments);
  document.getElementById('importInput').addEventListener('change', handleImportFile);

  // 快速定位绑定
  bindJumpSelect();
}

async function exportComments() {
  const season = currentSeason || '';
  if (!season) {
    alert('请先选择要导出的季度');
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/transfer/export?season=${encodeURIComponent(season)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anime-comments-${season}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    alert(`导出失败：${e.message}`);
  }
}

async function handleImportFile(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;

  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    alert('JSON 解析失败');
    return;
  }
  if (!Array.isArray(data.animes)) {
    alert('文件格式不正确，缺少 animes 数组');
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/transfer/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data })
    });
    const r = await res.json();
    if (!r.success) throw new Error(r.error || '导入失败');
    alert(`导入成功：合并 ${r.imported} 条评论`);

    projectData.animes.forEach(a => (a.comments = []));
    const cloud = await fetch(`${API_BASE}/comments`).then(x => x.json());
    if (cloud.success) {
      mergeServerComments(cloud.data);
      renderAnimeList();
    }
  } catch (err) {
    alert(`导入失败：${err.message}`);
  }
}

function updateDefaultAvatarStatus() {
  const s = document.getElementById('defaultAvatarStatus');
  if (defaultCommenter.qq) {
    s.textContent = '头像已获取';
    s.style.color = '#52c41a';
  } else {
    s.textContent = '未设置QQ号';
    s.style.color = '#999';
  }
}

// ========== 快速定位 ==========
function refreshJumpOptions() {
  const select = document.getElementById('jumpSelect');
  if (!select) return;

  const current = select.value;
  select.innerHTML = '<option value="">-- 选择动画 --</option>';

  (projectData.animes || []).forEach((anime, index) => {
    const opt = document.createElement('option');
    opt.value = String(index);
    opt.textContent = `${index + 1}. ${anime.title || '未命名番剧'}`;
    opt.title = anime.title || '';
    select.appendChild(opt);
  });

  // 保留之前的选择（若索引仍有效）
  if (current && projectData.animes[Number(current)]) {
    select.value = current;
  } else {
    select.value = '';
  }
}

function jumpToAnime(index) {
  const cards = document.querySelectorAll('#animeList .anime-card');
  const card = cards[index];
  if (!card) return;

  const list = document.querySelector('.anime-list');
  if (list) {
    const listRect = list.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const top = cardRect.top - listRect.top + list.scrollTop;
    list.scrollTo({ top: Math.max(top - 8, 0), behavior: 'smooth' });
  } else {
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  card.classList.remove('flash');
  void card.offsetWidth; // 触发 reflow，便于重复动画
  card.classList.add('flash');
  setTimeout(() => card.classList.remove('flash'), 1300);
}

function bindJumpSelect() {
  const select = document.getElementById('jumpSelect');
  if (!select) return;
  select.addEventListener('change', e => {
    const v = e.target.value;
    if (v === '') return;
    jumpToAnime(Number(v));
  });
}

// ========== 云端同步 ==========
async function pushComment(anime, comment) {
  if (!anime?.title || !comment?.name) return;
  markSyncStatus(anime.title, 'syncing');
  try {
    await fetch(`${API_BASE}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        animeTitle: anime.title,
        animeSub: anime.subtitle || '',
        name: comment.name,
        qq: comment.qq || '',
        avatar: comment.avatar || '',
        text: comment.text || '',
        medal: comment.medal || '',
        images: comment.images || []
      })
    });
    markSyncStatus(anime.title, 'ok');
  } catch (e) {
    markSyncStatus(anime.title, 'error');
  }
}

async function deleteCommentRemote(anime, name) {
  try {
    await fetch(
      `${API_BASE}/comments/${encodeURIComponent(anime.title)}/${encodeURIComponent(name)}`,
      { method: 'DELETE' }
    );
  } catch { /* ignore */ }
}

function mergeServerComments(rows) {
  for (const row of rows) {
    const anime = projectData.animes.find(a => a.title === row.animeTitle);
    if (!anime) continue;
    anime.comments = anime.comments || [];
    const exist = anime.comments.find(c => c.name === row.name);
    if (exist) {
      if ((row.updatedAt || 0) >= (exist.updatedAt || 0)) {
        Object.assign(exist, {
          qq: row.qq, avatar: row.avatar, text: row.text,
          medal: row.medal, images: row.images, updatedAt: row.updatedAt
        });
      }
    } else {
      anime.comments.push({
        name: row.name, qq: row.qq, avatar: row.avatar,
        text: row.text, medal: row.medal, images: row.images,
        updatedAt: row.updatedAt
      });
    }
  }
}

function startSync() {
  const statusEl = document.getElementById('syncStatus');
  if (eventSource) eventSource.close();

  eventSource = new EventSource(`${API_BASE}/sync`);

  eventSource.onopen = () => {
    statusEl.textContent = '● 已连接';
    statusEl.className = 'sync-status connected';
  };

  eventSource.onmessage = ev => {
    let msg; try { msg = JSON.parse(ev.data); } catch { return; }

    if (msg.type === 'comment:upsert') {
      mergeServerComments([msg.payload]);
      renderAnimeList();
    } else if (msg.type === 'comment:delete') {
      const { animeTitle, name } = msg.payload;
      const anime = projectData.animes.find(a => a.title === animeTitle);
      if (anime?.comments) {
        anime.comments = anime.comments.filter(c => c.name !== name);
        renderAnimeList();
      }
    } else if (msg.type === 'comments:reload') {
      fetch(`${API_BASE}/comments`).then(r => r.json()).then(r => {
        if (!r.success) return;
        projectData.animes.forEach(a => (a.comments = []));
        mergeServerComments(r.data);
        renderAnimeList();
      });
    }
  };

  eventSource.onerror = () => {
    statusEl.textContent = '● 重连中';
    statusEl.className = 'sync-status reconnecting';
  };
}

function markSyncStatus(title, state) {
  const idx = projectData.animes.findIndex(a => a.title === title);
  if (idx === -1) return;
  const dot = document.getElementById(`syncDot-${idx}`);
  if (!dot) return;
  const colors = { syncing: '#eb9e4a', ok: '#52c41a', error: '#e06060' };
  dot.style.color = colors[state] || '#ccc';
  if (state === 'ok') setTimeout(() => { dot.style.color = '#ccc'; }, 1200);
}

// ========== 季度加载 / 抓取 ==========
async function refreshSeasonsAndLoad(preferred) {
  try {
    const target = await refreshSeasons(preferred);
    if (target) {
      await loadSeason(target);
    } else {
      renderAnimeList();
    }
  } catch {
    renderAnimeList();
  }
}

async function refreshSeasons(preferred) {
  const select = document.getElementById('seasonSelect');
  if (!select) return '';

  const res = await fetch(`${API_BASE}/animes/seasons`);
  const result = await res.json();
  const seasons = result.success && Array.isArray(result.data) ? result.data : [];

  if (!seasons.length) {
    select.innerHTML = '<option value="">-- 暂无已保存的季度 --</option>';
    return '';
  }

  select.innerHTML = seasons
    .map(s => {
      const label = s.comment_count
        ? `${s.season}（${s.anime_count} 部 / ${s.comment_count} 条评论）`
        : `${s.season}（${s.anime_count} 部）`;
      return `<option value="${escapeHtml(s.season)}">${escapeHtml(label)}</option>`;
    })
    .join('');

  let target = '';
  if (preferred && seasons.some(s => s.season === preferred)) {
    target = preferred;
  } else if (seasons.length) {
    target = seasons[0].season;
  }
  select.value = target;
  return target;
}

async function loadSeason(season) {
  if (!season) return;
  currentSeason = season;
  document.getElementById('seasonInput').value = season;
  showLoading('正在加载季度数据...');

  try {
    const res = await fetch(`${API_BASE}/animes?season=${encodeURIComponent(season)}`);
    const result = await res.json();
    if (!result.success) throw new Error(result.error || '加载失败');

    projectData.animes = (result.data || []).map(a => ({ ...a, comments: [] }));

    const cloudRes = await fetch(`${API_BASE}/comments`);
    const cloud = await cloudRes.json();
    if (cloud.success) mergeServerComments(cloud.data);

    renderAnimeList();
  } catch (err) {
    alert(`加载季度失败：${err.message}`);
    renderAnimeList();
  } finally {
    hideLoading();
  }
}

async function fetchAnimeList() {
  const season = document.getElementById('seasonInput').value.trim() || getNextSeasonCode();
  document.getElementById('seasonInput').value = season;
  currentSeason = season;
  showLoading('正在抓取番剧列表...');

  try {
    const res = await fetch(`${API_BASE}/fetch-anime?season=${encodeURIComponent(season)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const result = await res.json();
    if (!result.success) throw new Error(result.error || '抓取失败');
    if (!result.data || !result.data.length) {
      alert('这个季度没有抓到番剧数据');
      return;
    }

    const target = await refreshSeasons(season);
    if (target) {
      await loadSeason(target);
    } else {
      renderAnimeList();
    }
  } catch (err) {
    alert(`抓取失败：${err.message}`);
  } finally {
    hideLoading();
  }
}

// ========== 渲染 ==========
function renderAnimeList() {
  const container = document.getElementById('animeList');
  container.innerHTML = '';

  if (!projectData.animes?.length) {
    container.innerHTML = `
      <div class="empty-state">
        <div>还没有保存的季度，先输入季度代码（如 202610）并点击"从 yuc.wiki 抓取"</div>
        <div>抓取后番剧信息会保存到本地，下次打开可直接从季度下拉菜单切换</div>
        <div>输入昵称与 QQ 号，然后在右侧给番剧写评论</div>
        <div>评论会自动实时同步，其他人也能看到</div>
      </div>`;
    refreshJumpOptions(); // 空列表也要刷下拉，清掉旧选项
    return;
  }

  const frag = document.createDocumentFragment();
  projectData.animes.forEach((anime, index) => {
    const card = document.createElement('div');
    card.className = 'anime-card';
    const comments = Array.isArray(anime.comments) ? anime.comments : [];
    const tags = Array.isArray(anime.tags) ? anime.tags : [];

    card.innerHTML = `
      <div class="anime-left">
        <div class="anime-select-row">
          <span class="anime-index">#${index + 1}</span>
          <span class="sync-dot" id="syncDot-${index}" title="同步状态">●</span>
        </div>

        <div class="visual-box">
          ${anime.visual
        ? `<img class="visual-image" src="${escapeHtml(anime.visual)}" referrerPolicy="no-referrer" onerror="this.parentElement.innerHTML='<div class=&quot;visual-placeholder&quot;>暂无视觉图</div>'" />`
        : `<div class="visual-placeholder">暂无视觉图</div>`}
        </div>

        <h2 class="anime-title">${escapeHtml(anime.title || '未命名番剧')}</h2>
        ${anime.subtitle ? `<div class="anime-subtitle">${escapeHtml(anime.subtitle)}</div>` : ''}

        <div class="anime-info">
          ${anime.type ? `<span class="info-type">${escapeHtml(anime.type)}</span>` : ''}
          <div class="tags">${tags.map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>
          ${anime.broadcast ? `<span class="info-broadcast">${escapeHtml(anime.broadcast)}</span>` : ''}
        </div>
        ${anime.staff ? `<div class="anime-detail"><span class="detail-label">制作</span><span class="detail-text">${escapeHtml(anime.staff)}</span></div>` : ''}
        ${anime.cast ? `<div class="anime-detail"><span class="detail-label">声优</span><span class="detail-text">${escapeHtml(anime.cast)}</span></div>` : ''}
      </div>

      <div class="anime-right">
        <div class="comments-header">
          <span class="comments-title">评论 (${comments.length})</span>
          <button class="add-default-comment-btn" data-index="${index}" ${defaultCommenter.name ? '' : 'disabled'}>
            ${defaultCommenter.name ? '添加我的评论' : '请先填写昵称'}
          </button>
        </div>

        <div class="comments-list">
          ${comments.length
        ? comments.map((c, ci) => renderCommentItem(c, index, ci)).join('')
        : '<div class="comments-empty">还没有评论，来抢沙发吧～</div>'}
        </div>
      </div>
    `;

    frag.appendChild(card);
  });
  container.appendChild(frag);

  bindAnimeEvents();
  refreshJumpOptions();
}

function renderCommentItem(c, index, ci) {
  const isMine = defaultCommenter.name && c.name === defaultCommenter.name;

  const name = c.name || '匿名';
  const initial = name.trim().charAt(0).toUpperCase() || '?';

  const avatarHtml = c.avatar
    ? `<img class="comment-avatar" src="${escapeHtml(c.avatar)}" alt="${escapeHtml(name)}" referrerPolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'comment-avatar-placeholder',textContent:'${escapeHtml(initial)}'}))" />`
    : `<div class="comment-avatar-placeholder">${escapeHtml(initial)}</div>`;

  return `
    <div class="comment-item ${isMine ? 'mine' : ''}">
      <div class="comment-head">
        ${avatarHtml}
        <div class="comment-body">
          <div class="comment-row">
            <span class="comment-name-display">${escapeHtml(name)}</span>
            ${c.medal === '金牌' ? '<span class="medal medal-gold">🏅 金牌</span>' : ''}
            ${c.medal === '银牌' ? '<span class="medal medal-silver">🥈 银牌</span>' : ''}
            ${c.medal === '黑牌' ? '<span class="medal medal-black">⚫ 黑牌</span>' : ''}
            ${isMine ? `
              <select class="edit-medal" data-anime="${index}" data-comment="${ci}" title="奖牌">
                <option value="">无</option>
                <option value="金牌" ${c.medal === '金牌' ? 'selected' : ''}>金牌</option>
                <option value="银牌" ${c.medal === '银牌' ? 'selected' : ''}>银牌</option>
                <option value="黑牌" ${c.medal === '黑牌' ? 'selected' : ''}>黑牌</option>
              </select>
              <button class="edit-comment-btn" data-anime="${index}" data-comment="${ci}">编辑</button>
              <button class="delete-comment-btn" data-anime="${index}" data-comment="${ci}">删除</button>
            ` : ''}
          </div>
          <div class="comment-text-display">${escapeHtml(c.text || '').replace(/\n/g, '<br>')}</div>
          ${(c.images && c.images.length) ? `
            <div class="comment-images">
              ${c.images.map(img => `<img src="${escapeHtml(img)}" class="comment-image" referrerPolicy="no-referrer" />`).join('')}
            </div>` : ''}
        </div>
      </div>
    </div>`;
}

// ========== 事件绑定 ==========
function bindAnimeEvents() {
  document.querySelectorAll('.add-default-comment-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      const idx = parseInt(e.target.dataset.index);
      const anime = projectData.animes[idx];
      if (!anime || !defaultCommenter.name) return;

      anime.comments = anime.comments || [];
      const existing = anime.comments.find(c => c.name === defaultCommenter.name);
      if (existing) {
        alert('你在这部番下已经有一条评论了，可以点击"编辑"修改。');
        return;
      }

      const c = {
        name: defaultCommenter.name,
        qq: defaultCommenter.qq,
        avatar: defaultCommenter.avatar,
        text: '', medal: '', images: []
      };
      anime.comments.push(c);
      pushComment(anime, c);
      renderAnimeList();
      setTimeout(() => openEditModal(idx, anime.comments.length - 1), 100);
    });
  });

  document.querySelectorAll('.edit-comment-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      const ai = parseInt(e.target.dataset.anime);
      const ci = parseInt(e.target.dataset.comment);
      openEditModal(ai, ci);
    });
  });

  document.querySelectorAll('.edit-medal').forEach(sel => {
    sel.addEventListener('change', e => {
      const ai = parseInt(e.target.dataset.anime);
      const ci = parseInt(e.target.dataset.comment);
      const anime = projectData.animes[ai];
      const c = anime?.comments[ci];
      if (!c) return;
      c.medal = e.target.value;
      pushComment(anime, c);
      renderAnimeList();
    });
  });

  document.querySelectorAll('.delete-comment-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      const ai = parseInt(e.target.dataset.anime);
      const ci = parseInt(e.target.dataset.comment);
      const anime = projectData.animes[ai];
      const c = anime?.comments[ci];
      if (!c) return;
      if (!confirm('确定删除这条评论？')) return;
      deleteCommentRemote(anime, c.name);
      anime.comments.splice(ci, 1);
      renderAnimeList();
    });
  });
}

// ========== 编辑弹窗 ==========
function openEditModal(animeIndex, commentIndex) {
  const anime = projectData.animes[animeIndex];
  const c = anime?.comments[commentIndex];
  if (!c) return;

  const existing = document.getElementById('editModal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'editModal';
  modal.className = 'modal-mask';
  modal.innerHTML = `
    <div class="modal">
      <h3>编辑评论 · ${escapeHtml(anime.title)}</h3>
      <div class="modal-field">
        <label>内容</label>
        <textarea id="modalText" placeholder="写点什么...">${escapeHtml(c.text || '')}</textarea>
      </div>
      <div class="modal-field">
        <label>图片</label>
        <div class="modal-images" id="modalImages"></div>
      </div>
      <div class="modal-actions">
        <button id="modalCancel" class="modal-btn">取消</button>
        <button id="modalSave" class="modal-btn modal-btn-primary">保存</button>
      </div>
    </div>`;

  document.body.appendChild(modal);

  const textEl = modal.querySelector('#modalText');
  const imagesEl = modal.querySelector('#modalImages');
  textEl.focus();

  let tempImages = [...(c.images || [])];

  const refreshImages = () => {
    imagesEl.innerHTML = tempImages.map((img, ii) => `
      <div class="modal-image-item">
        <img src="${escapeHtml(img)}" referrerPolicy="no-referrer" />
        <button class="modal-image-remove" data-image="${ii}">×</button>
      </div>`).join('') + `
      <label class="modal-image-add">
        + 添加图片
        <input type="file" id="modalImageInput" accept="image/*" multiple style="display:none;">
      </label>`;

    imagesEl.querySelectorAll('.modal-image-remove').forEach(b => {
      b.addEventListener('click', e => {
        tempImages.splice(parseInt(e.target.dataset.image), 1);
        refreshImages();
      });
    });

    imagesEl.querySelector('#modalImageInput').addEventListener('change', async e => {
      const files = Array.from(e.target.files || []);
      const MAX = 2 * 1024 * 1024;
      for (const file of files) {
        if (!file.type.startsWith('image/') || file.size > MAX) continue;
        tempImages.push(await fileToDataURL(file));
      }
      refreshImages();
    });
  };
  refreshImages();

  const close = () => modal.remove();
  modal.querySelector('#modalCancel').addEventListener('click', close);
  modal.addEventListener('click', e => { if (e.target === modal) close(); });

  modal.querySelector('#modalSave').addEventListener('click', () => {
    c.text = textEl.value;
    c.images = tempImages;
    pushComment(anime, c);
    close();
    renderAnimeList();
  });
}

// ========== 工具 ==========
function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

function showLoading(text) {
  const el = document.getElementById('loading');
  document.getElementById('loadingText').textContent = text || '正在加载...';
  el.style.display = 'flex';
}

function hideLoading() {
  document.getElementById('loading').style.display = 'none';
}

function escapeHtml(text) {
  if (text == null) return '';
  const d = document.createElement('div');
  d.textContent = String(text);
  return d.innerHTML;
}

function getNextSeasonCode() {
  const now = new Date();
  let year = now.getFullYear();
  const month = now.getMonth() + 1;
  const cur = month <= 3 ? 1 : month <= 6 ? 4 : month <= 9 ? 7 : 10;
  let next = cur + 3;
  if (next > 12) { next = 1; year += 1; }
  return `${year}${String(next).padStart(2, '0')}`;
}
