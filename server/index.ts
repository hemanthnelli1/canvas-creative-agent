import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { resolve } from 'node:path';
import { type AgentResponseView } from '@fal-ai/client';
import { client, makeRequest, publicError, toSnapshot } from './agent';
import type { CreateCommand, AnswerCommand } from '../src/types';

const app = express();
const port = Number(process.env.PORT || 3000);
const production = process.argv.includes('--production');
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

// Single-user local prototype. Bind to loopback and prevent cross-origin writes.
app.use('/api', (req, res, next) => {
  const origin = req.get('origin');
  if (origin && origin !== 'http://' + req.get('host')) {
    res.status(403).json({ error: 'Cross-origin requests are not allowed.' }); return;
  }
  res.set('Cache-Control', 'no-store');
  next();
});
app.get('/api/status', (_req, res) => res.json({ configured: Boolean(process.env.FAL_KEY?.trim()) }));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 1 } });
const supportedMime = /^(image\/(png|jpeg|webp|gif)|video\/(mp4|webm|quicktime))$/;
app.post('/api/upload', upload.single('file'), async (req, res) => {
  if (!req.file || !supportedMime.test(req.file.mimetype)) { res.status(400).json({error:'Choose a PNG, JPG, WebP, GIF, MP4, MOV or WebM file.'}); return; }
  try {
    const file = new File([new Uint8Array(req.file.buffer)], req.file.originalname, { type: req.file.mimetype });
    const url = await client().storage.upload(file);
    res.json({ name: file.name, mime: file.type, url });
  } catch (error) { res.status(502).json({ error: publicError(error) }); }
});

function stream(res: Response, work: (signal: AbortSignal, emit: (r: AgentResponseView)=>void)=>Promise<void>) {
  const controller = new AbortController();
  res.on('close', () => controller.abort());
  res.set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering':'no' });
  res.flushHeaders();
  const send = (value: unknown) => { if (!res.destroyed) res.write(JSON.stringify(value)+'\n'); };
  const heartbeat = setInterval(() => { if (!res.destroyed) res.write('\n'); }, 15000);
  return work(controller.signal, r => send({snapshot:toSnapshot(r)}))
    .catch(e => send({error:publicError(e)})).finally(() => { clearInterval(heartbeat); if (!res.destroyed) res.end(); });
}

// Create first, publish the response ID immediately, then observe the same task.
app.post('/api/generate', (req, res) => {
  const command: CreateCommand = req.body;
  return stream(res, async (signal, emit) => {
    const agent = client().agent;
    const request = makeRequest(command);
    const first = await agent.responses.create(request, { signal, idempotencyKey: command.key });
    emit(first);
    for await (const response of agent.responses.stream(first.id, { signal })) emit(response);
  });
});
app.post('/api/observe', (req, res) => stream(res, async (signal, emit) => {
  for await (const response of client().agent.responses.stream(String(req.body.responseId), { signal })) emit(response);
}));
app.post('/api/answer', (req, res) => stream(res, async (signal, emit) => {
  const command: AnswerCommand = req.body;
  const agent = client().agent;
  const response = await agent.responses.answer(command.responseId, {
    input_request_id: command.inputId, answer: command.answer
  }, { signal, idempotencyKey: command.key });
  emit(response);
  for await (const update of agent.responses.stream(command.responseId, { signal })) emit(update);
}));
app.post('/api/cancel', (req, res) => stream(res, async (signal, emit) => {
  const agent = client().agent;
  await agent.responses.cancel(String(req.body.responseId), { signal });
  for await (const update of agent.responses.stream(String(req.body.responseId), { signal })) emit(update);
}));
app.use('/api', (_req, res) => res.status(404).json({error:'Unknown endpoint.'}));
app.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
  if (err instanceof multer.MulterError) res.status(400).json({error:'Upload limit is 25 MB.'});
  else res.status(400).json({error:'Invalid request.'});
});

if (production) {
  app.use(express.static(resolve('dist')));
  app.get(/.*/, (_req, res) => res.sendFile(resolve('dist/index.html')));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType:'spa' });
  app.use(vite.middlewares);
}
app.listen(port, '127.0.0.1', () => console.log('Canvas is ready at http://localhost:' + port));
