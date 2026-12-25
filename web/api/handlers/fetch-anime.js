import axios from 'axios';
import { load } from 'cheerio';
import db from '../db.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') { res.status(200).end(); return; }

  const season = req.query.season || '202607';

  try {
    const response = await axios.get(`http://yuc.wiki/${season}/`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Referer: 'http://yuc.wiki/'
      },
      timeout: 30000
    });

    const entries = response.data.match(/<!--#[A-C]\d+-->[\s\S]*?(?=<!--#[A-C]\d+-->|$)/g) || [];
    const animes = entries.map(e => parseEntry(load(e))).filter(Boolean);

    if (animes.length > 0) {
      saveSeason(season, animes);
    }

    res.status(200).json({ success: true, data: animes, count: animes.length });
  } catch (err) {
    res.status(200).json({ success: false, error: err.message });
  }
}

function saveSeason(season, animes) {
  const now = Date.now();
  const insert = db.prepare(`
    INSERT OR REPLACE INTO animes (
      season, title, subtitle, type, tags, visual, staff, cast, broadcast, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.transaction(() => {
    db.prepare('DELETE FROM animes WHERE season = ?').run(season);
    animes.forEach((a, i) => {
      insert.run(
        season,
        a.title,
        a.subtitle || '',
        a.type || '',
        JSON.stringify(a.tags || []),
        a.visual || '',
        a.staff || '',
        a.cast || '',
        a.broadcast || '',
        i,
        now
      );
    });
  })();
}

function parseEntry($) {
  const title = $('[class^="title_cn_r"]').first().text().trim();
  if (!title) return null;

  const subtitle = $('[class^="title_jp_r"]').first().text().trim() || '';
  const type = $('[class^="type_"]').first().text().trim() || '';

  const tags = [];
  $('[class^="type_tag"]').each((_, el) => {
    const t = $(el).text().trim();
    if (t) {
      t.split('\n').forEach(line => {
        const trimmed = line.trim();
        if (trimmed) tags.push(trimmed);
      });
    }
  });

  let visual = '';
  $('img[data-src]').first().each((_, el) => {
    visual = $(el).attr('data-src') || '';
  });

  let staff = '';
  $('[class^="staff_r"]').first().each((_, el) => {
    staff = $(el).html() || '';
    staff = staff.replace(/\s*<br\s*\/?>\s*/gi, '\n').replace(/&nbsp;/g, ' ').trim();
    staff = staff.split('\n').map(l => l.trim()).filter(Boolean).join('\n');
  });

  let cast = '';
  $('[class^="cast_r"]').first().each((_, el) => {
    cast = $(el).html() || '';
    cast = cast.replace(/\s*<br\s*\/?>\s*/gi, '\n').replace(/&nbsp;/g, ' ').trim();
    cast = cast.split('\n').map(l => l.trim()).filter(Boolean).join('\n');
  });

  const broadcast = $('.broadcast_r').first().text().trim() || '';

  return {
    title, subtitle, type, tags, visual, staff, cast, broadcast,
    comments: [], selected: true
  };
}
