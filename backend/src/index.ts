import express from 'express'
import type { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import cors from 'cors';
import { Maia3 } from 'maia3-js';

const allowedOrigins = [
  'https://tnchess.pages.dev',
  'https://tnchess.dino.icu',
  'https://tyleruploads.github.io',
  'http://localhost:3000',
  'http://localhost:35729',
  'http://localhost:8000',
];

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);

app.use(cors({
  origin: allowedOrigins,
}));

const shortLimiter = rateLimit({
  windowMs: 10 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'No more than 20 requests can be made per 10 seconds. Please try again in a few seconds.' },
});

const longLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'No more than 1000 requests can be made per 15 minutes. Please try again later.' },
});
app.use(shortLimiter, longLimiter);

app.use(express.json({ limit: '50kb' }));  // To parse incoming JSON payloads

const maia = new Maia3({
  variant: '5m',
  intraOpNumThreads: 2,
  interOpNumThreads: 1,
  autoBatch: { maxBatchSize: 32, maxWaitMs: 10 },
  topK: 1,
});

await maia.load();

app.post('/maiaPredict', async (req: Request, res: Response) => {
  const { fen, priorFens, selfElo, temperature, topP } = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};

  if (fen === undefined || typeof fen !== 'string') {
    res.status(400).json({ error: 'FEN is required and must be a string' });
    return;
  }

  if (priorFens !== undefined && (!Array.isArray(priorFens) || !priorFens.every((item: unknown) => typeof item === 'string'))) {
    res.status(400).json({ error: 'priorFens must be an array of FEN strings' });
    return;
  }

  if (!Number.isFinite(selfElo)) {
    res.status(400).json({ error: 'selfElo is required and must be a number' });
    return;
  }

  if (temperature !== undefined && !Number.isFinite(temperature)) {
    res.status(400).json({ error: 'temperature must be a number' });
    return;
  }

  if (topP !== undefined && !Number.isFinite(topP)) {
    res.status(400).json({ error: 'topP must be a number' });
    return;
  }

  try {
    const result = await maia.predict({
      fen: fen,
      priorFens: priorFens,
      selfElo: selfElo,
      temperature: temperature ?? 0,
      topP: topP ?? 0.9,
    });

    res.status(200).json({
      bestMove: result.bestMove,
    });


  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Invalid chess position or FEN history',
    });
  }
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Server is running at http://127.0.0.1:${PORT}`);
});
