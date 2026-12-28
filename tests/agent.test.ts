import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {AgentResponseView} from '@fal-ai/client';
import {makeRequest,toSnapshot,httpsUrl,publicError} from '../server/agent';
import {isFinished,needsInput} from '../src/data';
import type {CreateCommand} from '../src/types';

const command:CreateCommand={key:'saved-command',prompt:'Create a ceramic mug',attachments:[]};
test('plain text calls the agent and asks before generating',()=>{
  const r=makeRequest(command);
  assert.equal(r.input,'Create a ceramic mug');
  assert.equal(r.fal?.on_ambiguity,'ask');
  assert.equal(r.fal?.generation_settings_overrides?.reviewBeforeGenerating,true);
});
test('reference image, video and prior artifact use native SDK content parts',()=>{
  const r=makeRequest({...command,conversationId:'conversation_x',attachments:[
    {name:'photo',mime:'image/jpeg',url:'https://example.test/photo.jpg'},
    {name:'clip',mime:'video/mp4',url:'https://example.test/clip.mp4'},
    {name:'result',mime:'image/png',url:'https://example.test/result.png',artifactId:'art_x'}
  ]});
  assert.equal(r.conversation,'conversation_x');
  if(typeof r.input==='string')assert.fail('Expected structured input');
  assert.deepEqual(r.input[0].content.map(c=>c.type),['input_text','input_image','input_file','fal.input_artifact']);
});
test('validates blank prompts, too many references and insecure URLs',()=>{
  assert.throws(()=>makeRequest({...command,prompt:' '}),/brief/);
  assert.equal(httpsUrl('file:///etc/passwd'),false);
  assert.equal(httpsUrl('http://example.com/img.png'),false);
  assert.throws(()=>makeRequest({...command,attachments:[{name:'bad',mime:'image/png',url:'http://example.com/x'}]}),/HTTPS/);
});
test('normalizes non-enumerable SDK convenience getters and terminal status',()=>{
  const fixture={
    id:'resp_test', status:'completed', output:[], error:null, usage:null,
    fal:{conversation_id:'conv_test',phase:'finished',sequence_number:4,pending_input_ids:[],final_artifact_ids:[]}
  } as unknown as AgentResponseView;
  Object.defineProperties(fixture,{
    output_text:{get:()=> 'Here is your result'},
    artifacts:{get:()=>[{id:'art_test',kind:'media',type:'fal.artifact',revision:1,media_type:'image',files:[{role:'primary',url:'https://example.test/mug.png',mime_type:'image/png'}]}]},
    pending_inputs:{get:()=>[]}
  });
  const s=toSnapshot(fixture);
  assert.equal(s.text,'Here is your result');assert.equal(s.artifacts[0].id,'art_test');
  assert.equal(s.conversationId,'conv_test');assert.equal(isFinished(s),true);assert.equal(needsInput(s),false);
});
test('credentials never included in user-facing error',()=>{
  assert.match(publicError(new Error('401 Unauthorized Key secret')),/credentials/);
  assert.doesNotMatch(publicError(new Error('401 Unauthorized Key secret')),/secret/);
});
