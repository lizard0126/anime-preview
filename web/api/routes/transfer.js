import express from 'express';
import db from '../db.js';
import { broadcast } from './sync.js';

const router = express.Router();

// GET /api/transfer/export  —— 导出全库评论，格式对齐历史 JSON
router.get('/export', (_req, res) => {
    const rows = db.prepare('SELECT * FROM comments ORDER BY anime_title, id').all();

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

    const payload = {
        title: '新番速递',
        exportedAt: new Date().toISOString(),
        animes: [...map.values()]
    };

    res.setHeader(
        'Content-Disposition',
        `attachment; filename="anime-comments-${Date.now()}.json"`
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