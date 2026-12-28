import type { Conversation, Snapshot, StreamEvent } from './types';
const KEY = 'canvas-workspace-v1';
export function loadConversations(): Conversation[] {
  try { const value=JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
export function storeConversations(items: Conversation[]) { localStorage.setItem(KEY, JSON.stringify(items)); }
export const newConversation = (): Conversation => ({ id:crypto.randomUUID(), title:'Untitled brief', updatedAt:Date.now(), turns:[] });
export const isFinished = (s?: Snapshot) => !!s && ['completed','failed','incomplete','cancelled'].includes(s.status);
export const needsInput = (s?: Snapshot) => !!s?.pending.length || s?.phase==='waiting_for_input';
export async function streamCommand(path: string, body: unknown, receive: (event: StreamEvent)=>void) {
  const response = await fetch('/api/'+path, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
  if (!response.ok || !response.body) throw new Error('Server unavailable. Try reconnecting.');
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let buffer = '';
  while(true) {
    const {done,value}=await reader.read();
    if(done) break;
    buffer+=decoder.decode(value,{stream:true});
    const lines=buffer.split('\n');buffer=lines.pop() || '';
    for(const line of lines) if(line.trim()) receive(JSON.parse(line));
  }
  if(buffer.trim()) receive(JSON.parse(buffer));
}
