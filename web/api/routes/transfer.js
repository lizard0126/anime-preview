import express from 'express';
import db from '../db.js';
import { broadcast } from './sync.js';

const router = express.Router();

// GET /api/transfer/export?season=202610
// 不传 season 时导出全库；传 season 时只导出该季度对应的评论
router.get('/export', (req, res) => {
    const { season } = req.query;
    const rows = season
        ? db.prepare(`
            SELECT c.* FROM comments c
            WHERE c.anime_title IN (
              SELECT title FROM animes WHERE season = ?
            )
            ORDER BY c.anime_title, c.id
          `).all(season)
        : db.prepare('SELECT * FROM comments ORDER BY anime_title, id').all();

    // 按 anime_title 聚合成 { title, animes: [{ title, subtitle, comments }] }
    const map = new Map();
    for (const row of rows) {
        if (!map.has(row.anime_title)) {
            map.set(row.anime_title, {
                title: row.anime_title,
                subtitle: row.anime_sub || '',
                comments: []
            });
        }
        map.get(row.anime_title).comments.push({
            name: row.name,
            qq: row.qq,
            avatar: row.avatar,
            text: row.text,
            medal: row.medal,
            images: JSON.parse(row.images || '[]')
        });
    }

    // 补上番剧信息（视觉图、类型、标签、制作、声优、放送），供桌面端生成图片使用
    const metaRows = season
        ? db.prepare('SELECT * FROM animes WHERE season = ?').all(season)
        : db.prepare('SELECT * FROM animes').all();
    const metaMap = new Map();
    for (const m of metaRows) {
        if (!metaMap.has(m.title)) metaMap.set(m.title, m);
    }

    const animes = [...map.values()].map((group) => {
        const meta = metaMap.get(group.title);
        return {
            ...group,
            type: meta?.type || '',
            tags: meta?.tags ? JSON.parse(meta.tags) : [],
            visual: meta?.visual || '',
            staff: meta?.staff || '',
            cast: meta?.cast || '',
            broadcast: meta?.broadcast || ''
        };
    });

    const payload = {
        title: '新番速递',
        season: season || null,
        exportedAt: new Date().toISOString(),
        animes
    };

    res.setHeader(
        'Content-Disposition',
        `attachment; filename="anime-comments-${season || 'all'}-${Date.now()}.json"`
    );
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(JSON.stringify(payload, null, 2));
});

// POST /api/transfer/import
// body: { mode: 'merge'|'replace', data: <导出的 JSON> }
router.post('/import', (req, res) => {
    const { data } = req.body || {};
    if (!data || !Array.isArray(data.animes)) {
        return res.status(400).json({ success: false, error: 'data.animes 格式不正确' });
    }

    const now = Date.now();
    let imported = 0;

    const tx = db.transaction(() => {
        const upsert = db.prepare(`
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
    `);
        for (const anime of data.animes) {
            const title = (anime.title || '').trim();
            if (!title || !Array.isArray(anime.comments)) continue;
            for (const c of anime.comments) {
                const name = (c.name || '').trim();
                if (!name) continue;
                upsert.run(
                    title, anime.subtitle || '', name,
                    c.qq || '', c.avatar || '', c.text || '',
                    c.medal || '', JSON.stringify(c.images || []), now
                );
                imported++;
            }
        }
    });
    tx();

    broadcast({ type: 'comments:reload', payload: {} });
    res.json({ success: true, imported });
});

export default router;
