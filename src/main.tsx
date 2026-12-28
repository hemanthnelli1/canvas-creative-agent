import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUp, Check, ChevronDown,
  CircleAlert, Clapperboard, ExternalLink, Film, ImageIcon, Layers3, Link2,
  LoaderCircle, Menu, MessageCircle, Plus, RotateCcw, Square, Trash2, X
} from 'lucide-react';
import { isFinished, loadConversations, needsInput, newConversation, storeConversations, streamCommand } from './data';
import type { AgentAnswer, AgentArtifact, AgentInputRequest, AnswerCommand, Attachment, Conversation, CreateCommand, Snapshot, Turn } from './types';
import './styles.css';

const examples = [
  {n:'01', type:'Still image', title:'Objects in light', detail:'A studio product photograph', style:'still', prompt:'Create an editorial product photo of a moss-green ceramic mug on a cream plinth, with angled morning light and a tactile matte finish.'},
  {n:'02', type:'Motion', title:'A moment in motion', detail:'A short atmospheric clip', style:'motion', prompt:'Create a short silent cinematic video of rain tracing a train window as a coastal landscape passes slowly outside, soft overcast daylight.'},
  {n:'03', type:'Image editing', title:'A new point of view', detail:'Reimagine your own image', style:'edit', prompt:'Transform the reference image into a warm, cinematic editorial photograph. Keep the subject and composition recognizable, but soften the background and refine the lighting.'}
];

function Mark({small=false}:{small?:boolean}) { return <span className={'mark'+(small?' small':'')} aria-hidden><i/><i/></span>; }
function filesOf(artifact: AgentArtifact) {
  return (artifact.files || []).filter(f => /^https:\/\//i.test(f.url) && /^(image|video)\//.test(f.mime_type));
}
function MediaCard({artifact,onReuse,compact=false}:{artifact:AgentArtifact;onReuse:(a:Attachment)=>void;compact?:boolean}) {
  const files=filesOf(artifact);
  const file=files.find(f=>f.role==='primary' || f.role==='original') || files[0];
  const [broken,setBroken]=useState(false);
  if(!file) return null;
  const video=file.mime_type.startsWith('video/');
  return <div className={'media-card '+(compact?'compact':'')}>
    {broken?<div className="media-broken"><CircleAlert size={19}/>Preview unavailable. Open the original file.</div>:video
      ?<video src={file.url} controls playsInline preload="metadata" onError={()=>setBroken(true)} />
      :<img loading="lazy" src={file.url} alt="Generated result" onError={()=>setBroken(true)} />}
    <div className="media-foot">
      <span>{video?<Film size={14}/>:<ImageIcon size={14}/>} {video?'Video':'Image'}</span>
      <div className="media-actions">
        <button title="Use as reference" onClick={()=>onReuse({name:video?'Generated video':'Generated image',mime:file.mime_type,url:file.url,artifactId:artifact.id})}><Layers3 size={15}/>{!compact&&'Refine'}</button>
        <a href={file.url} target="_blank" rel="noreferrer" title="Open original to save"><ArrowDownToLine size={15}/></a>
      </div>
    </div>
  </div>;
}
function PendingInput({item,disabled,onAnswer}:{item:AgentInputRequest;disabled:boolean;onAnswer:(id:string,answer:AgentAnswer)=>void}) {
  const [selected,setSelected]=useState<Record<string,string[]>>({});
  const [texts,setTexts]=useState<Record<string,string>>({});
  if(item.kind==='approval') return <div className="question"><div className="question-heading"><CircleAlert size={17}/> Review before generating</div><p>{item.prompt}</p><div className="actions">
    {item.accepted_answers.map(decision=><button key={decision} className={decision==='approve'?'primary':'secondary'} disabled={disabled} onClick={()=>onAnswer(item.id,{kind:'approval',decision})}>{decision==='approve'?'Approve & continue':'Decline'}</button>)}
  </div></div>;
  const valid=item.questions.every(q=>(selected[q.id] || []).length || (q.allow_text && texts[q.id]?.trim()));
  return <div className="question"><div className="question-heading"><MessageCircle size={17}/> A quick clarification</div><p>{item.prompt}</p>
    {item.questions.map(q=><fieldset key={q.id}><legend>{q.text}</legend><div className="options">{q.options.map(o=>{
      const chosen=(selected[q.id]||[]).includes(o.id);
      return <button key={o.id} className={'option '+(chosen?'chosen':'')} disabled={disabled} onClick={()=>setSelected(prev=>({...prev,[q.id]:chosen?(prev[q.id]||[]).filter(id=>id!==o.id):q.multiple?[...(prev[q.id]||[]),o.id]:[o.id]}))}>{chosen&&<Check size={13}/>} {o.label}</button>;
    })}</div>{q.allow_text&&<input placeholder="Or write your preference" value={texts[q.id]||''} onChange={e=>setTexts(prev=>({...prev,[q.id]:e.target.value}))} maxLength={2000}/>}</fieldset>)}
    <button className="primary" disabled={!valid||disabled} onClick={()=>onAnswer(item.id,{kind:'answers',answers:item.questions.map(q=>({question_id:q.id,selected_option_ids:selected[q.id]||[],...(q.allow_text&&texts[q.id]?.trim()?{text:texts[q.id].trim()}:{} )}))})}>Continue <ArrowRight size={15}/></button>
  </div>;
}
function TurnView({turn,busy,onReuse,onAnswer,onRecover,onCancel,canRecover}:{turn:Turn;busy:boolean;onReuse:(a:Attachment)=>void;onAnswer:(id:string,answer:AgentAnswer)=>void;onRecover:()=>void;onCancel:()=>void;canRecover:boolean}) {
  const s=turn.snapshot, running=!!s&&!isFinished(s)&&!needsInput(s)&&!s.pendingSubmission;
  return <article className="turn">
    <div className="user-message"><div className="message-label">YOU</div><p>{turn.command.prompt}</p>
      {!!turn.command.attachments.length&&<div className="reference-list">{turn.command.attachments.map((a,i)=><a key={i} href={a.url} rel="noreferrer" target="_blank">{a.mime.startsWith('video')?<Film size={14}/>:<ImageIcon size={14}/>} {a.name} <ExternalLink size={12}/></a>)}</div>}
    </div>
    <div className="assistant-message"><div className="assistant-avatar"><Mark small/></div><div className="assistant-content">
      <div className="assistant-title">Canvas <span>{s?.status==='completed'?'Complete':s?.status==='cancelled'?'Cancelled':needsInput(s)?'Awaiting your input':running?'Working':s?'Agent response':busy?'Connecting':'Draft'}</span></div>
      {s?.text&&<div className="agent-text">{s.text}</div>}
      {!s&&!turn.error&&<div className="progress-line"><LoaderCircle className="spin" size={17}/> Connecting to the agent…</div>}
      {!!s?.operations.length&&<div className="operations">{s.operations.map(o=><div className="operation" key={o.id}><div className="op-icon">{o.status==='completed'?<Check size={15}/>:['failed','cancelled'].includes(o.status)?<CircleAlert size={15}/>:<LoaderCircle className="spin" size={15}/>}</div><div className="op-detail"><strong>{o.name.replace(/[_-]/g,' ')}</strong><small>{o.error?.message || o.progress?.message || o.status.replace('_',' ')}</small>{o.progress?.total&&o.progress.total>0?<progress value={o.progress.completed} max={o.progress.total}/>:null}</div></div>)}</div>}
      {running&&!s.operations.length&&<div className="progress-line"><LoaderCircle className="spin" size={17}/> {s.phase==='queued'?'Waiting in the queue':'The agent is working on your brief'}…</div>}
      {!!s?.artifacts.length&&<div className="media-grid">{s.artifacts.map(a=><MediaCard key={a.id} artifact={a} onReuse={onReuse}/>)}</div>}
      {s?.pending.map(p=><PendingInput key={p.id} item={p} disabled={busy||!!turn.pendingAnswer} onAnswer={onAnswer}/>)}
      {(turn.error||s?.error||s?.pendingSubmission)&&<div className="error-box" role="alert"><CircleAlert size={17}/><div>{turn.error||s?.error||s?.pendingSubmission}</div></div>}
      {s?.status==='completed'&&!s.text&&!s.artifacts.length&&<p className="muted">The agent completed the task but returned no media.</p>}
      {canRecover&&<div className="actions">
        {!busy&&(turn.error||turn.pendingAnswer||running||(!s&&!busy))&&!isFinished(s)&&<button className="secondary" onClick={onRecover}><RotateCcw size={14}/> {turn.pendingAnswer?'Retry answer':s?'Reconnect':'Retry saved request'}</button>}
        {busy&&s&&!isFinished(s)&&<button className="secondary" onClick={onCancel}><Square size={13}/> Request cancellation</button>}
        {!busy&&s&&!isFinished(s)&&!needsInput(s)&&<button className="secondary" onClick={onCancel}><Square size={13}/> Cancel task</button>}
      </div>}
    </div></div>
  </article>;
}

function App(){
  const initial=useRef<Conversation[]>(loadConversations()); 
  const [conversations,setConversations]=useState(initial.current);
  const [active,setActive]=useState(initial.current[0]?.id || '');
  const [prompt,setPrompt]=useState('');
  const [attachments,setAttachments]=useState<Attachment[]>([]);
  const [busy,setBusy]=useState(false);
  const [uploading,setUploading]=useState(false);
  const [configured,setConfigured]=useState<boolean|null>(null);
  const [composerError,setComposerError]=useState('');
  const [storageError,setStorageError]=useState(false);
  const [linkOpen,setLinkOpen]=useState(false);
  const [link,setLink]=useState('');
  const [linkType,setLinkType]=useState('image/jpeg');
  const [sidebarOpen,setSidebarOpen]=useState(false);
  const [galleryOpen,setGalleryOpen]=useState(false);
  const [search,setSearch]=useState('');
  const endRef=useRef<HTMLDivElement>(null);
  const fileRef=useRef<HTMLInputElement>(null);
  const textbox=useRef<HTMLTextAreaElement>(null);
  const current=conversations.find(c=>c.id===active);
  const turns=current?.turns||[];
  const latest=turns.at(-1);
  const waiting=!!latest?.snapshot&&!isFinished(latest.snapshot);
  const unresolved=!!latest&&!latest.snapshot;
  const blocked=busy||waiting||unresolved;
  const artifacts=turns.flatMap(t=>t.snapshot?.artifacts||[]).filter(a=>filesOf(a).length);
  const persist=(next:Conversation[])=>{
    initial.current=next;setConversations(next);
    try{storeConversations(next)}catch{setStorageError(true)}
  };
  const amend=(cid:string,tid:string,change:(t:Turn)=>Turn)=>{
    persist(initial.current.map(c=>c.id===cid?{...c,updatedAt:Date.now(),turns:c.turns.map(t=>t.id===tid?change(t):t)}:c));
  };
  useEffect(()=>{fetch('/api/status').then(r=>r.json()).then(r=>setConfigured(r.configured)).catch(()=>setConfigured(false));},[]);
  useEffect(()=>{endRef.current?.scrollIntoView({block:'end',behavior:'smooth'});},[active,turns.length,latest?.snapshot?.sequence]);
  const newBrief=()=>{
    if(busy)return;
    const c=newConversation();persist([c,...initial.current]);setActive(c.id);setPrompt('');setAttachments([]);setComposerError('');setSidebarOpen(false);textbox.current?.focus();
  };
  const select=(id:string)=>{ if(busy)return;setActive(id);setPrompt('');setAttachments([]);setComposerError('');setSidebarOpen(false); };
  const reuse=(a:Attachment)=>{
    if(blocked)return;
    setAttachments(prev=>prev.some(x=>x.artifactId===a.artifactId)||prev.length>=4?prev:[...prev,a]);
    setPrompt(p=>p||'Refine this result: ');textbox.current?.focus();setGalleryOpen(false);
  };
  async function execute(cid:string,tid:string,path:string,body:unknown){
    setBusy(true);amend(cid,tid,t=>({...t,error:undefined}));
    try{
      await streamCommand(path,body,event=>{
        if('error'in event){amend(cid,tid,t=>({...t,error:event.error}));return;}
        amend(cid,tid,t=>{
          const s=event.snapshot;
          if(t.snapshot&&s.sequence<t.snapshot.sequence&&s.id===t.snapshot.id)return t;
          const clearAnswer=t.pendingAnswer&&!s.pendingSubmission&&!s.pending.some(p=>p.id===t.pendingAnswer?.inputId);
          return {...t,snapshot:s,error:undefined,...(clearAnswer?{pendingAnswer:undefined}:{})};
        });
      });
    }catch(e){amend(cid,tid,t=>({...t,error:e instanceof Error?e.message:'Connection interrupted.'}));}
    finally{setBusy(false);}
  }
  function send(){
    const brief=prompt.trim();
    if(blocked||uploading||!brief)return;
    if(configured!==true){setComposerError('Connect your fal account: put an AGENT-enabled FAL_KEY in .env and restart the server.');return;}
    const c=current||newConversation();
    const command:CreateCommand={key:crypto.randomUUID(),prompt:brief,attachments,conversationId:c.turns.at(-1)?.snapshot?.conversationId};
    const turn:Turn={id:crypto.randomUUID(),command};
    const updated={...c,title:c.turns.length?c.title:brief.slice(0,54),updatedAt:Date.now(),turns:[...c.turns,turn]};
    persist([updated,...initial.current.filter(x=>x.id!==c.id)]);
    setActive(c.id);setPrompt('');setAttachments([]);setComposerError('');
    void execute(c.id,turn.id,'generate',command);
  }
  function answer(t:Turn,inputId:string,value:AgentAnswer){
    if(!current||busy||!t.snapshot)return;
    const command:AnswerCommand={key:crypto.randomUUID(),responseId:t.snapshot.id,inputId,answer:value};
    amend(current.id,t.id,x=>({...x,pendingAnswer:command}));
    void execute(current.id,t.id,'answer',command);
  }
  function recover(t:Turn){
    if(!current||busy)return;
    if(t.pendingAnswer)void execute(current.id,t.id,'answer',t.pendingAnswer);
    else if(t.snapshot)void execute(current.id,t.id,'observe',{responseId:t.snapshot.id});
    else void execute(current.id,t.id,'generate',t.command);
  }
  async function cancel(t:Turn){
    if(!current||!t.snapshot)return;
    // Cancellation can be requested while a stream is observing. The original stream
    // remains authoritative; if disconnected, observe the resulting snapshot here.
    if(busy){
      try{await streamCommand('cancel',{responseId:t.snapshot.id},event=>{
        if('snapshot'in event)amend(current.id,t.id,x=>x.snapshot&&x.snapshot.sequence>event.snapshot.sequence?x:{...x,snapshot:event.snapshot});
        else amend(current.id,t.id,x=>({...x,error:event.error}));
      });}catch{setComposerError('Cancellation could not be confirmed. Reconnect to check status.');}
    }else void execute(current.id,t.id,'cancel',{responseId:t.snapshot.id});
  }
  async function uploadFile(file:File){
    if(attachments.length>=4||blocked||uploading)return;
    if(!configured){setComposerError('Configure your fal key before uploading a reference.');return;}
    if(file.size>25*1024*1024){setComposerError('The file is over 25 MB.');return;}
    setUploading(true);setComposerError('');
    try{
      const data=new FormData();data.append('file',file);
      const res=await fetch('/api/upload',{method:'POST',body:data});const payload=await res.json();
      if(!res.ok)throw new Error(payload.error);
      setAttachments(prev=>[...prev,payload]);
    }catch(e){setComposerError(e instanceof Error?e.message:'Upload failed.');}
    finally{setUploading(false);}
  }
  function addLink(){
    try{
      const url=new URL(link);
      if(url.protocol!=='https:')throw Error();
      if(attachments.length>=4)throw Error();
      setAttachments(prev=>[...prev,{name:url.hostname+url.pathname.slice(-25),url:url.href,mime:linkType}]);
      setLinkOpen(false);setLink('');setComposerError('');
    }catch{setComposerError('Enter a valid HTTPS reference URL.');}
  }
  const removeConversation=(id:string)=>{
    if(busy||!window.confirm('Remove this brief from this browser? This does not delete files from fal.'))return;
    const next=conversations.filter(c=>c.id!==id);
    persist(next);if(active===id){setActive(next[0]?.id||'');setPrompt('');setAttachments([]);}
  };
  const sorted=[...conversations].sort((a,b)=>b.updatedAt-a.updatedAt).filter(c=>c.title.toLowerCase().includes(search.toLowerCase()));
  return <div className="shell">
    {sidebarOpen&&<div className="veil" onClick={()=>setSidebarOpen(false)}/>}
    <aside className={'sidebar '+(sidebarOpen?'open':'')}>
      <div className="brand"><Mark/><div><strong>canvas<span>.</span></strong><small>CREATIVE WORKSPACE</small></div></div>
      <button className="new-button" onClick={newBrief} disabled={busy}><Plus size={20}/> New brief</button>
      <div className="side-heading">Your work <span>{conversations.length}</span></div>
      <input className="search" aria-label="Find a brief" placeholder="Find a brief…" value={search} onChange={e=>setSearch(e.target.value)}/>
      <nav className="history" aria-label="Conversation history">
        {!sorted.length&&<p className="empty-history">Your briefs will appear here.</p>}
        {sorted.map(c=><div key={c.id} className={'history-row '+(c.id===active?'active':'')}><button onClick={()=>select(c.id)} disabled={busy}><MessageCircle size={16}/><span>{c.title}</span></button><button className="delete" aria-label={'Delete '+c.title} onClick={()=>removeConversation(c.id)} disabled={busy}><Trash2 size={14}/></button></div>)}
      </nav>
      <div className="sidebar-footer"><div className="connection"><span className={'dot '+(configured?'green':'')}/><div><strong>{configured===null?'Checking connection':configured?'fal connected':'fal key required'}</strong><small>{configured?'Ready to create':'Local workspace · setup needed'}</small></div></div><p>Briefs stay in this browser.</p></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="top-left"><button className="mobile-menu icon-button" aria-label="Open navigation" onClick={()=>setSidebarOpen(true)}><Menu size={22}/></button><span className="breadcrumb">Workspace</span><span className="slash">/</span><strong>{current?.title||'New brief'}</strong></div><button className="contact-toggle" onClick={()=>setGalleryOpen(o=>!o)}><Layers3 size={17}/> Outputs <span>{artifacts.length}</span></button></header>
      <div className={'thread '+(!turns.length?'empty':'')}>
        {!turns.length?<section className="welcome">
          <div className="welcome-kicker"><span className="short-line"/> THE CREATIVE BRIEF</div>
          <h1>Turn an idea<br/>into <em>something.</em></h1>
          <p>Describe what you see in your head. Canvas helps you make it real — from still images to motion, one conversation at a time.</p>
          <div className="starter-heading"><strong>Start with a brief</strong><span>Choose an idea, or write your own.</span></div>
          <div className="starters">{examples.map(e=><button className={'starter '+e.style} key={e.n} onClick={()=>{setPrompt(e.prompt);textbox.current?.focus()}}>
            <div className="card-art"><span>{e.type}</span><div className="artwork"><i/><i/><i/></div><ArrowRight size={19}/></div><strong>{e.title}</strong><small>{e.detail}</small>
          </button>)}</div>
        </section>:<div className="thread-inner">{turns.map((t,i)=><TurnView key={t.id} turn={t} busy={busy&&i===turns.length-1} onReuse={reuse} onAnswer={(id,val)=>answer(t,id,val)} onRecover={()=>recover(t)} onCancel={()=>cancel(t)} canRecover={i===turns.length-1}/>)}</div>}
        <div ref={endRef}/>
      </div>
      <div className="composer-zone">
        {storageError&&<div className="notice">This browser could not save your history. Keep this tab open.</div>}
        {configured===false&&<div className="notice"><CircleAlert size={15}/> <span>No fal key configured. Add <code>FAL_KEY</code> in your local .env file to generate media.</span></div>}
        {composerError&&<div className="notice bad"><CircleAlert size={15}/>{composerError}<button onClick={()=>setComposerError('')} aria-label="Dismiss"><X size={14}/></button></div>}
        {linkOpen&&<div className="link-box"><label htmlFor="reference-url">Reference URL</label><div><input autoFocus id="reference-url" placeholder="https://…" value={link} onChange={e=>setLink(e.target.value)}/><select aria-label="Media type" value={linkType} onChange={e=>setLinkType(e.target.value)}><option value="image/jpeg">Image</option><option value="video/mp4">Video</option></select><button className="primary" onClick={addLink}>Attach</button><button className="icon-button" onClick={()=>setLinkOpen(false)} aria-label="Close"><X size={17}/></button></div></div>}
        <div className="composer">
          {!!attachments.length&&<div className="attachments">{attachments.map((a,i)=><div className="attachment" key={i}>{a.mime.startsWith('video')?<Film size={16}/>:<ImageIcon size={16}/>}<span>{a.name}</span><button onClick={()=>setAttachments(prev=>prev.filter((_,j)=>j!==i))} aria-label="Remove attachment"><X size={14}/></button></div>)}</div>}
          <textarea ref={textbox} value={prompt} maxLength={6000} onChange={e=>setPrompt(e.target.value)} placeholder={waiting?'Finish the current task before sending another brief…':'Describe your vision…'} disabled={blocked} rows={2} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send()}}}/>
          <div className="composer-tools"><div className="composer-left"><input type="file" ref={fileRef} hidden accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime" onChange={e=>{if(e.target.files?.[0])void uploadFile(e.target.files[0]);e.target.value=''}}/>
            <button disabled={blocked||uploading||attachments.length>=4} onClick={()=>fileRef.current?.click()}>{uploading?<LoaderCircle size={18} className="spin"/>:<Plus size={19}/>} <span>Reference</span></button><button disabled={blocked||attachments.length>=4} aria-label="Attach URL" onClick={()=>setLinkOpen(o=>!o)}><Link2 size={19}/></button><span className="tools-divider"/><span className="agent-picker"><span className="agent-dot"/> Agent chooses model</span>
            </div><button className="send-button" title="Send brief" aria-label="Send brief" disabled={!prompt.trim()||blocked||uploading} onClick={send}>{busy?<LoaderCircle size={20} className="spin"/>:<ArrowUp size={22}/>}</button></div>
        </div>
        <div className="composer-caption"><span>Generation may use fal credits. Review requests before continuing.</span><span>Enter to send · Shift + Enter for newline</span></div>
      </div>
    </main>
    <aside className={'outputs '+(galleryOpen?'open':'')}>
      <div className="output-head"><div><span className="short-line"/> CONTACT SHEET</div><button className="icon-button close-output" onClick={()=>setGalleryOpen(false)} aria-label="Close contact sheet"><X size={17}/></button></div>
      <h2>Your outputs <span>{String(artifacts.length).padStart(2,'0')}</span></h2>
      {!artifacts.length?<div className="output-empty"><div className="paper-stack"><div/><div/><div><ImageIcon size={28} strokeWidth={1.1}/></div></div><strong>Room for your work</strong><p>Generated images and clips will collect here. Reuse any result in your next brief.</p></div>:<div className="output-list">{artifacts.map((a,i)=><MediaCard key={a.id+'-'+i} artifact={a} compact onReuse={reuse}/>)}</div>}
      
    </aside>
  </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
