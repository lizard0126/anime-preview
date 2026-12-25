import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import fetchAnimeHandler from './handlers/fetch-anime.js';
import animesRouter from './routes/animes.js';
import commentsRouter from './routes/comments.js';
import syncRouter from './routes/sync.js';
import transferRouter from './routes/transfer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 2222;

app.use(cors());
app.use(express.json({ limit: '20mb' }));

app.get('/api/fetch-anime', (req, res) => fetchAnimeHandler(req, res));
app.get('/api/health', (_, res) => res.send('ok'));

app.use('/api/comments', commentsRouter);
app.use('/api/sync', syncRouter);
app.use('/api/transfer', transferRouter);
app.use('/api/animes', animesRouter);
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Anime API listening on http://127.0.0.1:${PORT}`);
});
