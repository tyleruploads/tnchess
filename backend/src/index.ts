import express from 'express'
import type { Request, Response } from 'express';
import { Maia3 } from 'maia3-js';

const app = express();
const PORT = 3000;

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
  const { fen, priorFens, selfElo, temperature, topP } = req.body;

  if (fen === undefined || typeof fen !== 'string') {
    res.status(400).json({ error: 'FEN is required and must be a string' });
    return;
  }

  if (priorFens !== undefined && !priorFens.every((item) => typeof item === 'string')) {
    res.status(400).json({ error: 'priorFens must be an array of FEN strings' });
    return;
  }

  if (selfElo === undefined || typeof selfElo !== 'number') {
    res.status(400).json({ error: 'selfElo is required and must be a number' });
    return;
  }

  if (temperature !== undefined && typeof temperature !== 'number') {
    res.status(400).json({ error: 'temperature must be a number' });
    return;
  }

  if (topP !== undefined && typeof topP !== 'number') {
    res.status(400).json({ error: 'topP must be a number' });
    return;
  }

  try {
    const result = await maia.predict({
      fen: fen,
      priorFens: priorFens,
      selfElo: selfElo,
      temperature: temperature,
      topP: topP,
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

app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
