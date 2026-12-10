import express from 'express';
import db from '../db.js';
import { broadcast } from './sync.js';

const router = express.Router();

// 拉取（可选按标题过滤）
router.get('/', (req, res) => {
  const { title } = req.query;
  const rows = title
    ? db.prepare('SELECT * FROM comments WHERE anime_title = ? ORDER BY id').all(title)
    : db.prepare('SELECT * FROM comments ORDER BY anime_title, id').all();
  res.json({ success: true, data: rows.map(deserialize) });
});

// 新增或更新（title + name 唯一）
router.post('/', (req, res) => {
  const c = req.body || {};
  if (!c.animeTitle || !c.name) {
    return res.status(400).json({ success: false, error: '缺少番剧标题或昵称' });
  }

  const now = Date.now();

  // 先查出旧头像，避免昵称变更后旧记录残留
  // （此处以 title+name 为键，改名相当于新建一条；前端渲染时不做改名支持）
  db.prepare(`
    INSERT INTO comments (anime_title, anime_sub, name, qq, avatar, text, medal, images, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(anime_title, name) DO UPDATE SET
      anime_sub  = excluded.anime_sub,
      qq         = excluded.qq,
      avatar     = excluded.avatar,
      text       = excluded.text,
      medal      = excluded.medal,
      images     = excluded.images,
      updated_at = excluded.updated_at
  `).run(
    c.animeTitle, c.animeSub || '', c.name,
    c.qq || '', c.avatar || '', c.text || '',
    c.medal || '', JSON.stringify(c.images || []), now
  );

  broadcast({
    type: 'comment:upsert',
    payload: {
      animeTitle: c.animeTitle,
      animeSub: c.animeSub || '',
      name: c.name,
      qq: c.qq || '',
      avatar: c.avatar || '',
      text: c.text || '',
      medal: c.medal || '',
      images: c.images || [],
      updatedAt: now
    }
  });

  res.json({ success: true });
});

// 删除
router.delete('/:title/:name', (req, res) => {
  const title = decodeURIComponent(req.params.title);
  const name = decodeURIComponent(req.params.name);
  db.prepare('DELETE FROM comments WHERE anime_title = ? AND name = ?').run(title, name);
  broadcast({ type: 'comment:delete', payload: { animeTitle: title, name } });
  res.json({ success: true });
});

function deserialize(row) {
  return {
    animeTitle: row.anime_title,
    animeSub: row.anime_sub,
    name: row.name,
    qq: row.qq,
    avatar: row.avatar,
    text: row.text,
    medal: row.medal,
    images: JSON.parse(row.images || '[]'),
    updatedAt: row.updated_at
  };
}

export default router;