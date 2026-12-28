import { createFalClient, type AgentResponseView, type AgentRequest, type AgentInputContent } from '@fal-ai/client';
import type { CreateCommand, Snapshot } from '../src/types';

export const client = () => {
  if (!process.env.FAL_KEY?.trim()) throw new Error('Add an AGENT-enabled FAL_KEY to .env and restart the server.');
  return createFalClient({ credentials: process.env.FAL_KEY });
};

export function httpsUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 4000) return false;
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}

export function makeRequest(command: CreateCommand): AgentRequest {
  const text = command.prompt?.trim();
  if (!text || text.length > 6000) throw new Error('Write a brief between 1 and 6,000 characters.');
  if (!Array.isArray(command.attachments) || command.attachments.length > 4) throw new Error('Attach up to four references.');
  const content: AgentInputContent[] = [{ type: 'input_text', text }];
  for (const a of command.attachments) {
    if (a.artifactId) {
      content.push({ type: 'fal.input_artifact', artifact_id: a.artifactId });
    } else {
      if (!httpsUrl(a.url)) throw new Error('Reference URLs must use HTTPS.');
      if (a.mime.startsWith('image/')) content.push({ type: 'input_image', image_url: a.url });
      else if (a.mime.startsWith('video/')) content.push({ type: 'input_file', file_url: a.url, mime_type: a.mime });
      else throw new Error('Only image and video references are supported.');
    }
  }
  return {
    input: content.length === 1 ? text : [{ role: 'user', content }],
    ...(command.conversationId ? { conversation: command.conversationId } : {}),
    // Agent decides which model/tool makes sense; review checkpoints protect spend.
    fal: { on_ambiguity: 'ask', generation_settings_overrides: { reviewBeforeGenerating: true } }
  };
}

export function toSnapshot(r: AgentResponseView): Snapshot {
  // SDK convenience getters are not enumerable; read them explicitly.
  const fallbacks = r.output.flatMap(item => item.type === 'message'
    ? item.content.filter(c => c.type === 'fal.block').map(c => c.fallback_text) : []);
  return {
    id: r.id, conversationId: r.fal.conversation_id, phase: r.fal.phase,
    status: r.status, sequence: r.fal.sequence_number,
    text: [r.output_text, ...fallbacks.filter(Boolean)].filter(Boolean).join('\n\n'),
    artifacts: r.artifacts, operations: r.output.filter(o => o.type === 'fal.operation'),
    pending: r.pending_inputs, error: r.error?.message,
    pendingSubmission: r.fal.pending_submission?.error.message
  };
}

export function publicError(e: unknown): string {
  const message = e instanceof Error ? e.message : 'The request was interrupted.';
  // Never relay credential strings or raw authorization headers to the browser.
  if (/401|403|unauthorized|forbidden|authentication/i.test(message)) return 'fal rejected the credentials. Check the AGENT permission on your API key.';
  if (/429|rate limit/i.test(message)) return 'fal is busy or rate limiting requests. Wait a moment, then reconnect.';
  if (/402|credit|balance/i.test(message)) return 'Your fal account may need credits. Check billing before retrying.';
  if (/FAL_KEY|brief between|attach up to|reference URLs|only image/i.test(message)) return message;
  return 'Connection to fal was interrupted. Reconnect to the same task or retry the saved request.';
}
