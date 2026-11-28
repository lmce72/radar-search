import {expect,spyOn,test} from 'bun:test';
import {AiResults} from '../../src/ui/ai-results.ts';
import {DEFAULT_SETTINGS} from '../../src/settings/schema.ts';
import {createDOM} from '../helpers/dom-host.ts';
import {sdkState} from '../helpers/obsidian-host.ts';
import type {App} from 'obsidian';

const settle=async()=>{for(let i=0;i<35;i++)await Promise.resolve();};
function gate<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(done=>resolve=done);return {promise,resolve};}
function fixture(){
 const dom=createDOM(),originalSet=dom.window.setTimeout,originalClear=dom.window.clearTimeout;
 const savedRequest=sdkState.requestUrl,savedRender=sdkState.render;
 const timers=new Map<number,{at:number;run:()=>void}>();let next=0,clock=0,settingsOpened=0;
 dom.window.setTimeout=((run:()=>void,delay:number)=>{const id=++next;timers.set(id,{at:clock+delay,run});return id;}) as typeof dom.window.setTimeout;
 dom.window.clearTimeout=((id:number)=>{timers.delete(id);}) as typeof dom.window.clearTimeout;
 const advance=(ms:number)=>{clock+=ms;for(const [id,timer] of [...timers])if(timer.at<=clock){timers.delete(id);timer.run();}};
 const settings={...structuredClone(DEFAULT_SETTINGS),aiProvider:'tavily' as const,aiApiKey:'fixture-key'};
 const parent=dom.document.body.createDiv(),opened:string[]=[],component=new AiResults(parent,{} as App,()=>settings,()=>settingsOpened++,url=>opened.push(url));component.load();
 return {dom,settings,parent,component,opened,advance,timers,settingsOpened:()=>settingsOpened,async cleanup(){component.unload();sdkState.requestUrl=savedRequest;sdkState.render=savedRender;dom.window.setTimeout=originalSet;dom.window.clearTimeout=originalClear;await dom.cleanup();}};
}

test('inline AI waits 3500ms after final edit, renders Markdown and sources, and deduplicates rerenders',async()=>{
 const f=fixture();try{
  const calls:unknown[]=[];sdkState.requestUrl=async request=>{calls.push(request);return {json:{answer:'**Answer**',results:[{title:'Source',url:'https://example.test/source'}]}};};
  sdkState.render=async(_app,source,parent)=>{parent.createEl('strong',{text:source});};
  f.component.setQuery('first');f.advance(3499);await settle();expect(calls).toHaveLength(0);
  f.component.setQuery('second');f.advance(3499);await settle();expect(calls).toHaveLength(0);f.advance(1);await settle();
  expect(calls).toHaveLength(1);expect(calls[0]).toMatchObject({body:JSON.stringify({query:'second',include_answer:'basic',max_results:6,search_depth:'basic'})});
  expect(f.parent.querySelector('strong')?.textContent).toBe('**Answer**');expect(f.parent.querySelector('[role=status]')?.textContent).toBe('Tavily');
  f.parent.querySelector<HTMLButtonElement>('.primecore-ai-source')!.click();expect(f.opened).toEqual(['https://example.test/source']);
  f.component.setQuery(' second ');f.advance(4000);await settle();expect(calls).toHaveLength(1);
  [...f.parent.querySelectorAll<HTMLButtonElement>('button')].find(button=>button.textContent==='重新搜索')!.click();await settle();expect(calls).toHaveLength(2);
  f.parent.querySelector<HTMLButtonElement>('[aria-label="AI 搜索设置"]')!.click();expect(f.settingsOpened()).toBe(1);
 }finally{await f.cleanup();}
});

test('cancel and unload clear pending timers and ignore network results from a previous query',async()=>{
 const f=fixture();try{
  let calls=0;const pending=gate<{json:unknown}>();sdkState.requestUrl=()=>{calls++;return pending.promise;};
  f.component.setQuery('not sent');f.component.cancel();f.advance(4000);await settle();expect(calls).toBe(0);
  f.component.setQuery('sent');f.advance(3500);await settle();expect(calls).toBe(1);f.component.cancel();
  pending.resolve({json:{answer:'outdated'}});await settle();expect(f.parent.textContent).not.toContain('outdated');expect(f.parent.querySelector('[aria-busy=true]')).toBeNull();
  f.component.setQuery('removed');f.component.unload();f.advance(4000);await settle();expect(calls).toBe(1);expect(f.parent.children).toHaveLength(0);
 }finally{await f.cleanup();}
});

test('a slow Markdown renderer cannot replace a newer answer and its child is released',async()=>{
 const f=fixture();try{
  let count=0;const oldRender=gate<void>(),released:string[]=[];
  sdkState.requestUrl=async()=>({json:{answer:++count===1?'old answer':'new answer'}});
  sdkState.render=async(_app,source,parent,_path,owner)=>{owner.register(()=>released.push(source));if(source==='old answer')await oldRender.promise;parent.setText(source);};
  f.component.setQuery('old');f.advance(3500);await settle();f.component.setQuery('new');expect(released).toEqual(['old answer']);
  f.advance(3500);await settle();expect(f.parent.querySelector('.markdown-rendered')?.textContent).toBe('new answer');oldRender.resolve();await settle();expect(f.parent.querySelector('.markdown-rendered')?.textContent).toBe('new answer');
 }finally{await f.cleanup();}
});

test('AI config changes invalidate an in-flight result and explicit retry uses the new snapshot',async()=>{
 const f=fixture();try{
  const pending=gate<{json:unknown}>(),calls:unknown[]=[];
  sdkState.requestUrl=request=>{calls.push(request);return calls.length===1?pending.promise:Promise.resolve({json:{answer:'new configuration'}});};
  f.component.setQuery('question');f.advance(3500);await settle();f.settings.aiApiKey='second-fixture-key';pending.resolve({json:{answer:'outdated configuration'}});await settle();
  expect(f.parent.querySelector('.markdown-rendered')?.textContent).toBe('');expect(f.parent.querySelector('[role=status]')?.textContent).toContain('配置已改变');
  [...f.parent.querySelectorAll<HTMLButtonElement>('button')].find(button=>button.textContent==='重试')!.click();await settle();
  expect(calls).toHaveLength(2);expect(calls[1]).toMatchObject({headers:{Authorization:'Bearer second-fixture-key'}});expect(f.parent.querySelector('.markdown-rendered')?.textContent).toBe('new configuration');
 }finally{await f.cleanup();}
});

test('missing credentials stays inline without requesting and failures remain retryable',async()=>{
 const f=fixture();try{
  let calls=0;sdkState.requestUrl=async()=>{calls++;throw Error('NetworkError');};f.settings.aiApiKey='';
  f.component.setQuery('question');f.advance(5000);await settle();expect(calls).toBe(0);expect(f.parent.querySelector('[role=status]')?.textContent).toContain('配置 API');
  f.settings.aiApiKey='fixture-key';f.component.setQuery('question');f.advance(3500);await settle();expect(calls).toBe(1);expect(f.parent.querySelector('[role=status]')?.textContent).toContain('网络连接失败');
  [...f.parent.querySelectorAll<HTMLButtonElement>('button')].find(button=>button.textContent==='重试')!.click();await settle();expect(calls).toBe(2);
  f.component.setQuery('');expect(f.parent.querySelector('.markdown-rendered')?.textContent).toBe('');f.advance(5000);await settle();expect(calls).toBe(2);
 }finally{await f.cleanup();}
});

test('detached AI target does not request and rendered links use the configured browser action',async()=>{
 const f=fixture();try{
  let calls=0;sdkState.requestUrl=async()=>{calls++;return {json:{answer:'answer'}};};
  sdkState.render=async(_app,_source,parent)=>{parent.createEl('a',{attr:{href:'https://example.test/answer'},text:'link'});};
  f.component.setQuery('detached');f.component.el.remove();f.advance(3500);await settle();expect(calls).toBe(0);
  f.parent.append(f.component.el);f.component.setQuery('connected');f.advance(3500);await settle();
  const link=f.parent.querySelector('a')!;const click=new f.dom.window.MouseEvent('click',{bubbles:true,cancelable:true});link.dispatchEvent(click);expect(click.defaultPrevented).toBe(true);expect(f.opened).toEqual(['https://example.test/answer']);
 }finally{await f.cleanup();}
});

test('configuration changes during debounce restart the full delay without using the previous credentials',async()=>{
 const f=fixture();try{
  const calls:unknown[]=[];sdkState.requestUrl=async request=>{calls.push(request);return {json:{results:[{title:'same',url:'https://example.test'}],sources:[{title:'same again',url:'https://example.test'}]}};};
  f.component.setQuery('question');f.settings.aiApiKey='changed-key';f.advance(3500);await settle();expect(calls).toHaveLength(0);
  f.advance(3499);await settle();expect(calls).toHaveLength(0);f.advance(1);await settle();
  expect(calls).toHaveLength(1);expect(calls[0]).toMatchObject({headers:{Authorization:'Bearer changed-key'}});expect(f.parent.querySelectorAll('.primecore-ai-source')).toHaveLength(1);expect(f.parent.querySelector('.markdown-rendered')?.textContent).toContain('平台未返回摘要');
 }finally{await f.cleanup();}
});

test('failed Markdown rendering releases its partial renderer and stays retryable',async()=>{
 const f=fixture();try{
  let released=0;sdkState.requestUrl=async()=>({json:{answer:'render this'}});
  sdkState.render=async(_app,_source,_parent,_path,owner)=>{owner.register(()=>released++);throw Error('render failed');};
  f.component.setQuery('question');f.advance(3500);await settle();expect(released).toBe(1);expect(f.parent.querySelector('[role=status]')?.textContent).toBe('render failed');
  expect([...f.parent.querySelectorAll<HTMLButtonElement>('button')].some(button=>button.textContent==='重试'&&button.style.display!=='none')).toBe(true);
 }finally{await f.cleanup();}
});

test('composition pause restarts a waiting delay but preserves loading and successful identical questions',async()=>{
 const f=fixture();try{
  let calls=0;const pending=gate<{json:unknown}>();sdkState.requestUrl=()=>{calls++;return pending.promise;};
  f.component.setQuery('question');f.advance(2000);f.component.pause();f.advance(2000);await settle();expect(calls).toBe(0);
  f.component.setQuery('question');f.advance(3499);await settle();expect(calls).toBe(0);f.advance(1);await settle();expect(calls).toBe(1);
  f.component.pause();f.component.setQuery('question');f.advance(4000);await settle();expect(calls).toBe(1);
  pending.resolve({json:{answer:'kept answer'}});await settle();f.component.pause();f.component.setQuery('question');f.advance(4000);await settle();expect(calls).toBe(1);expect(f.parent.querySelector('.markdown-rendered')?.textContent).toBe('kept answer');
 }finally{await f.cleanup();}
});

test('AI handoff reuses a pending request and completed answer, while explicit retry refreshes it',async()=>{
 const f=fixture(),secondParent=f.dom.document.body.createDiv(),thirdParent=f.dom.document.body.createDiv();
 const second=new AiResults(secondParent,{} as App,()=>f.settings,()=>{},()=>{}),third=new AiResults(thirdParent,{} as App,()=>f.settings,()=>{},()=>{});second.load();third.load();
 try{
  let calls=0;const pending=gate<{json:unknown}>();sdkState.requestUrl=()=>{calls++;return calls===1?pending.promise:Promise.resolve({json:{answer:'refreshed'}});};
  f.component.setQuery('question');f.advance(3500);await settle();second.setQuery('question');f.advance(3500);await settle();expect(calls).toBe(1);
  f.component.unload();pending.resolve({json:{answer:'shared'}});await settle();expect(secondParent.querySelector('.markdown-rendered')?.textContent).toBe('shared');expect(f.parent.textContent).not.toContain('shared');
  third.setQuery('question');f.advance(3500);await settle();expect(calls).toBe(1);expect(thirdParent.querySelector('.markdown-rendered')?.textContent).toBe('shared');
  [...thirdParent.querySelectorAll<HTMLButtonElement>('button')].find(button=>button.textContent==='重新搜索')!.click();await settle();expect(calls).toBe(2);expect(thirdParent.querySelector('.markdown-rendered')?.textContent).toBe('refreshed');
 }finally{second.unload();third.unload();await f.cleanup();}
});

test('AI reuse stays within one settings object and discards failed requests',async()=>{
 const f=fixture(),otherParent=f.dom.document.body.createDiv(),otherSettings=structuredClone(f.settings);
 const other=new AiResults(otherParent,{} as App,()=>otherSettings,()=>{},()=>{});other.load();
 try{
  let calls=0;sdkState.requestUrl=async()=>{calls++;if(calls===1)throw Error('NetworkError');return {json:{answer:'answer'}};};
  f.component.setQuery('question');f.advance(3500);await settle();expect(calls).toBe(1);
  f.component.setQuery('question');f.advance(3500);await settle();expect(calls).toBe(2);
  other.setQuery('question');f.advance(3500);await settle();expect(calls).toBe(3);
 }finally{other.unload();await f.cleanup();}
});

test('AI result cache retains at most four recent questions and expires after two minutes',async()=>{
 const f=fixture();let now=1000000;const time=spyOn(Date,'now').mockImplementation(()=>now);
 const otherParent=f.dom.document.body.createDiv(),other=new AiResults(otherParent,{} as App,()=>f.settings,()=>{},()=>{});other.load();
 try{
  let calls=0;sdkState.requestUrl=async()=>{calls++;return {json:{answer:'answer'}};};
  for(let i=1;i<=5;i++){f.component.setQuery('q'+i);f.advance(3500);await settle();}expect(calls).toBe(5);
  other.setQuery('q1');f.advance(3500);await settle();expect(calls).toBe(6);
  other.setQuery('q5');f.advance(3500);await settle();expect(calls).toBe(6);
  now+=120001;other.cancel();other.setQuery('q5');f.advance(3500);await settle();expect(calls).toBe(7);
 }finally{time.mockRestore();other.unload();await f.cleanup();}
});

test('manual AI never schedules automatically and double submit shares one pending request',async()=>{
 const f=fixture();try{
  f.settings.aiSearchTrigger='manual';let calls=0;const pending=gate<{json:unknown}>();sdkState.requestUrl=()=>{calls++;return pending.promise;};
  f.component.setQuery('question');f.advance(10000);await settle();expect(calls).toBe(0);expect(f.parent.querySelector('[role=status]')?.textContent).toContain('按回车');
  f.component.submit();f.component.submit();await settle();expect(calls).toBe(1);
  pending.resolve({json:{answer:'manual answer'}});await settle();expect(f.parent.querySelector('.markdown-rendered')?.textContent).toBe('manual answer');
  f.component.submit();await settle();expect(calls).toBe(2);
 }finally{await f.cleanup();}
});

test('switching automatic and manual AI cancels the former delay and starts a fresh automatic delay',async()=>{
 const f=fixture();try{
  let calls=0;sdkState.requestUrl=async()=>{calls++;return {json:{answer:'answer'}};};
  f.component.setQuery('question');f.advance(1000);f.settings.aiSearchTrigger='manual';f.component.setQuery('question');f.advance(5000);await settle();expect(calls).toBe(0);
  f.settings.aiSearchTrigger='auto';f.component.setQuery('question');f.advance(3499);await settle();expect(calls).toBe(0);f.advance(1);await settle();expect(calls).toBe(1);
 }finally{await f.cleanup();}
});

test('multiple selected AI sources each request and render their own answer',async()=>{
 const f=fixture();try{
  f.settings.aiSources=[
   {id:'a',name:'Tavily A',provider:'tavily',apiKey:'key-a',endpoint:'',model:'',enabled:true},
   {id:'b',name:'Tavily B',provider:'tavily',apiKey:'key-b',endpoint:'',model:'',enabled:true}
  ];
  f.settings.activeAiSourceIds=null;
  const calls:Array<{headers?:Record<string,string>}>=[];
  sdkState.requestUrl=async request=>{
   const row=request as {headers?:Record<string,string>};calls.push(row);
   const key=row.headers?.Authorization||row.headers?.['x-api-key']||'';
   return {json:{answer:key.includes('key-a')?'answer A':'answer B'}};
  };
  sdkState.render=async(_app,source,parent)=>{parent.createEl('p',{text:source});};
  f.component.setQuery('question');f.advance(3500);await settle();
  expect(calls).toHaveLength(2);
  expect(f.parent.querySelectorAll('.primecore-ai-answer-block')).toHaveLength(2);
  expect(f.parent.querySelector('[role=status]')?.textContent).toContain('2 个搜索源');
  expect(f.parent.textContent).toContain('answer A');expect(f.parent.textContent).toContain('answer B');
  f.settings.activeAiSourceIds=['b'];f.component.setQuery('question');f.advance(3500);await settle();
  expect(f.parent.querySelectorAll('.primecore-ai-answer-block')).toHaveLength(0);
  expect(f.parent.querySelector('.markdown-rendered')?.textContent).toBe('answer B');
 }finally{await f.cleanup();}
});

test('manual submit requires credentials and changing trigger does not split cached answers',async()=>{
 const f=fixture();try{
  f.settings.aiSearchTrigger='manual';f.settings.aiApiKey='';let calls=0;sdkState.requestUrl=async()=>{calls++;return {json:{answer:'answer'}};};
  f.component.submit();f.component.setQuery('question');f.component.submit();await settle();expect(calls).toBe(0);
  f.settings.aiApiKey='fixture-key';f.component.submit();await settle();expect(calls).toBe(1);
  f.settings.aiSearchTrigger='auto';f.component.setQuery('question');f.advance(3500);await settle();expect(calls).toBe(1);expect(f.parent.querySelector('.markdown-rendered')?.textContent).toBe('answer');
 }finally{await f.cleanup();}
});
