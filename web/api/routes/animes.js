import express from 'express';
import db from '../db.js';

const router = express.Router();

// 已保存的季度列表（下拉菜单用）
router.get('/seasons', (_req, res) => {
  const rows = db.prepare(`
    SELECT
      a.season,
      COUNT(*) AS anime_count,
      (
        SELECT COUNT(*)
        FROM comments c
        WHERE c.anime_title IN (
          SELECT title FROM animes WHERE season = a.season
        )
      ) AS comment_count
    FROM animes a
    GROUP BY a.season
    ORDER BY a.season DESC
  `).all();

  res.json({ success: true, data: rows });
});

// 读取某个季度已保存的动画信息
router.get('/', (req, res) => {
  const { season } = req.query;
  if (!season) {
    return res.status(400).json({ success: false, error: '缺少 season 参数' });
  }

  const rows = db
    .prepare('SELECT * FROM animes WHERE season = ? ORDER BY sort_order, title')
    .all(season);

  res.json({
    success: true,
    data: rows.map((r) => ({
      title: r.title,
      subtitle: r.subtitle,
      type: r.type,
      tags: JSON.parse(r.tags || '[]'),
      visual: r.visual,
      staff: r.staff,
      cast: r.cast,
      broadcast: r.broadcast,
      comments: [],
      selected: true
    }))
  });
});

export default router;
