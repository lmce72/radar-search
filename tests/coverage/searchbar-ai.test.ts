import {test,expect} from 'bun:test';
import {searchbarFixture} from '../helpers/searchbar-fixture.ts';
import {sdkState} from '../helpers/obsidian-host.ts';
import {normalizeSettings,DEFAULT_SETTINGS} from '../../src/settings/schema.ts';
import {parseHistoryRecords} from '../../src/history/records.ts';
const settle=async()=>{for(let i=0;i<45;i++)await Promise.resolve();};
function clock(win:Window&typeof globalThis){
 const originalSet=win.setTimeout,originalClear=win.clearTimeout;let now=0,next=0;
 const tasks=new Map<number,{at:number;run:()=>void}>();
 win.setTimeout=((run:()=>void,delay:number)=>{const id=++next;tasks.set(id,{at:now+delay,run});return id;}) as typeof win.setTimeout;
 win.clearTimeout=((id:number)=>{tasks.delete(id);}) as typeof win.clearTimeout;
 return {advance(ms:number){now+=ms;for(const [id,task] of [...tasks])if(task.at<=now){tasks.delete(id);task.run();}},restore(){win.setTimeout=originalSet;win.clearTimeout=originalClear;}};
}

test('AI mode uses the same input and waits 3.5 seconds after the final edit',async()=>{
 const f=await searchbarFixture({aiProvider:'tavily',aiApiKey:'fixture-key'}),c=clock(f.env.window),saved=sdkState.requestUrl;try{
  const calls:unknown[]=[];sdkState.requestUrl=async request=>{calls.push(request);return {json:{answer:'inline answer'}};};
  const icon=f.bar._scopeBtn.firstElementChild!.innerHTML;
  f.bar._selectMode('ai');expect(f.bar._scopeBtn.firstElementChild!.innerHTML).toBe(icon);expect(f.bar._aiResults).not.toBeNull();expect(f.env.document.querySelector('.modal')).toBeNull();
  f.bar._input.value='first';f.bar._onInput('first');c.advance(3499);await settle();expect(calls).toHaveLength(0);
  f.bar._input.value='second';f.bar._onInput('second');c.advance(3499);await settle();expect(calls).toHaveLength(0);c.advance(1);await settle();
  expect(calls).toHaveLength(1);expect(calls[0]).toMatchObject({body:JSON.stringify({query:'second',include_answer:'basic',max_results:6,search_depth:'basic'})});
  expect(f.bar._dropdownInner.textContent).toContain('inline answer');expect(f.bar._goBtn.style.display).toBe('none');
  await f.bar._doSearch('second');c.advance(4000);await settle();expect(calls).toHaveLength(1);
  f.bar._input.value='second ';f.bar._onInput('second ');c.advance(4000);await settle();expect(calls).toHaveLength(1);
  f.bar._selectMode('vault');expect(f.bar._aiResults).toBeNull();expect(f.bar._scopeBtn.firstElementChild!.innerHTML).toBe(icon);
 }finally{sdkState.requestUrl=saved;c.restore();await f.cleanup();}
});

test('global AI is opt-in, stays selected while typing, and switching away cancels scheduled requests',async()=>{
 const f=await searchbarFixture({defaultMode:'global',aiProvider:'tavily',aiApiKey:'fixture-key'}),c=clock(f.env.window),saved=sdkState.requestUrl;try{
  let calls=0;sdkState.requestUrl=async()=>{calls++;return {json:{answer:'answer'}};};
  f.bar._input.value='needle';await f.bar._doSearch('needle');c.advance(4000);await settle();expect(calls).toBe(0);
  f.bar._barLeft.querySelector<HTMLButtonElement>('[data-category=ai]')!.click();expect(f.bar._resultCategory).toBe('ai');expect(f.bar._goBtn.style.display).toBe('none');
  f.bar._input.value='new question';f.bar._onInput('new question');expect(f.bar._preferredResultCategory).toBe('ai');
  c.advance(3000);await settle();f.bar._barLeft.querySelector<HTMLButtonElement>('[data-category=content]')!.click();
  c.advance(1000);await settle();expect(calls).toBe(0);expect(f.bar._aiResults).toBeNull();
  expect(f.bar._lastGroups.flatMap(group=>group.items).some(item=>item.hits?.some(hit=>hit.match==='needle'))).toBe(false);expect(f.bar._lastQuery).toBe('new question');
 }finally{sdkState.requestUrl=saved;c.restore();await f.cleanup();}
});

test('Google selection, multi-selection and empty selection drive the same icon and direct URL targets',async()=>{
 const engines=DEFAULT_SETTINGS.engines.filter(engine=>['google','bing'].includes(engine.id)).map(engine=>({...engine,suggest:''}));
 const f=await searchbarFixture({defaultMode:'web',engines,activeEngineIds:['google'],activeEngineId:'google',vaultSortMode:'alpha-desc'});try{
  const urls:string[]=[];f.bar._openUrl=url=>urls.push(url);f.bar._input.value='literal $& 中文';await f.bar._doSearch(f.bar._input.value);
  expect(f.bar._contentToggleIconEl.querySelector('img')?.getAttribute('src')).toBe('https://www.google.com/favicon.ico');
  f.bar._executeSearch();expect(urls).toEqual(['https://www.google.com/search?q='+encodeURIComponent(f.bar._input.value)]);
  f.bar._activeEngineIds=['google','bing'];f.bar._refreshEngineChips();f.bar._executeSearch();expect(urls.slice(-2).map(url=>new URL(url).host)).toEqual(['www.google.com','www.bing.com']);expect(f.bar._contentToggleIconEl.querySelector('img')).toBeNull();
  f.bar._activeEngineIds=[];f.bar._refreshEngineChips();const count=urls.length;f.bar._executeSearch();expect(urls).toHaveLength(count);
  f.bar._activeEngineIds=['google'];const session=f.bar.getSearchSession();session.settings.activeEngineIds!.push('bing');expect(f.bar._activeEngineIds).toEqual(['google']);
 }finally{await f.cleanup();}
});

test('AI mode and multi-engine preferences survive persistence and legacy single-engine settings migrate',()=>{
 expect(normalizeSettings({activeEngineId:'google'}).activeEngineIds).toEqual(['google']);
 expect(normalizeSettings({activeEngineId:'bing',activeEngineIds:[]}).activeEngineIds).toEqual([]);
 expect(normalizeSettings({defaultMode:'ai'}).defaultMode).toBe('ai');
 expect(normalizeSettings({aiProvider:'exa',aiApiKey:'secret'}).aiSources).toEqual([{id:'exa-default',name:'Exa',provider:'exa',apiKey:'secret',endpoint:'',model:'gpt-4o-mini',enabled:true}]);
 expect(parseHistoryRecords([{q:'question',mode:'ai',ts:1}])[0].mode).toBe('ai');
});

test('AI can return to local categories even when the preceding query had no local matches',async()=>{
 const f=await searchbarFixture({defaultMode:'global'});try{
  f.bar._input.value='missing';await f.bar._doSearch('missing');f.bar._selectResultCategory('ai');
  f.bar._input.value='needle';f.bar._onInput('needle');
  const content=f.bar._barLeft.querySelector<HTMLButtonElement>('[data-category=content]')!;expect(content.disabled).toBe(false);expect(content.querySelector('.primecore-result-tab-count')).toBeNull();
  content.click();await settle();expect(f.bar._aiResults).toBeNull();expect(f.bar._lastGroups.find(group=>group.title==='内容匹配')?.items.length).toBe(2);
 }finally{await f.cleanup();}
});

test('touch AI entry closes the options panel before scheduling the visible inline answer',async()=>{
 const f=await searchbarFixture({defaultMode:'global'});try{
  f.bar._isTouchDevice=()=>true;f.bar._input.value='question';f.bar._input.blur();
  f.bar._contentToggleBtn.click();expect(f.bar._vaultPanelOpen).toBe(true);
  const entry=f.bar._panelWebSection.querySelector<HTMLButtonElement>('.primecore-ai-search-btn')!;entry.focus();entry.click();
  expect(f.bar._mode).toBe('ai');expect(f.bar._vaultPanelOpen).toBe(false);expect(f.bar._dropdown.style.display).toBe('flex');expect(f.bar._aiResults?.el.isConnected).toBe(true);
 }finally{await f.cleanup();}
});

test('AI options panel shows only AI controls and persists the trigger',async()=>{
 const f=await searchbarFixture({defaultMode:'ai',aiSearchTrigger:'auto'});try{
  f.bar._contentToggleBtn.click();
  expect(f.bar._panelAiSection?.style.display).toBe('block');
  expect(f.bar._panelHeading?.textContent).toBe('AI 搜索设置');expect(f.bar._panelHeading?.style.display).not.toBe('none');
  expect(f.bar._panelWebSection.style.display).toBe('none');expect(f.bar._panelVaultSection.style.display).toBe('none');
  const section=f.bar._panelAiSection!;
  expect(section.querySelector('.primecore-ai-search-btn')).toBeNull();
  expect(section.querySelector('[aria-label="配置 AI 搜索源"]')).not.toBeNull();
  expect(section.textContent).not.toContain('芯片');
  const select=section.querySelector('select')!;expect(select.value).toBe('auto');
  select.value='manual';select.dispatchEvent(new f.env.window.Event('change'));await settle();
  expect(f.plugin.settings.aiSearchTrigger).toBe('manual');expect(f.bar.cfg.aiSearchTrigger).toBe('manual');
  expect(f.bar._goBtn.style.display).toBe('flex');expect(f.bar._panelAiSection).not.toBeNull();
  f.plugin.settings.aiApiKey='fixture-key';f.bar._refreshPanelForMode('ai');
  expect(section.textContent).toContain('已配置');
  expect(select.value).toBe('manual');
  let target:string|undefined;f.plugin.openSettings=(section?)=>target=section;
  section.querySelector<HTMLButtonElement>('[aria-label="配置 AI 搜索源"]')!.click();
  expect(target).toBe('ai');
 }finally{await f.cleanup();}
});

test('global options expose an AI tab and reopen on AI settings when AI is selected',async()=>{
 const f=await searchbarFixture({defaultMode:'global',aiProvider:'tavily',aiApiKey:'fixture-key'});try{
  f.bar._contentToggleBtn.click();
  expect(f.bar._panelTabAi).not.toBeNull();expect(f.bar._panelActiveTab).toBe('vault');
  f.bar._panelTabAi!.click();await settle();
  expect(f.bar._panelActiveTab).toBe('ai');expect(f.bar._resultCategory).toBe('ai');
  expect(f.bar._panelAiSection?.style.display).toBe('block');
  expect(f.bar._panelWebSection.style.display).toBe('none');expect(f.bar._panelVaultSection.style.display).toBe('none');
  expect(f.bar._panelAiSection?.textContent).toContain('已配置');
  f.bar._closePanel({restoreDropdown:false});f.bar._contentToggleBtn.click();
  expect(f.bar._panelActiveTab).toBe('ai');
 }finally{await f.cleanup();}
});

test('AI options chips multi-select sources and persist the selection',async()=>{
 const f=await searchbarFixture({defaultMode:'ai',aiSources:[
  {id:'a',name:'Tavily A',provider:'tavily',apiKey:'key-a',endpoint:'',model:'',enabled:true},
  {id:'b',name:'Exa B',provider:'exa',apiKey:'key-b',endpoint:'',model:'',enabled:true}
 ]});try{
  f.bar._contentToggleBtn.click();
  const chips=()=>[...f.bar._panelAiSection!.querySelectorAll<HTMLButtonElement>('[data-ai-sources] button')];
  expect(chips()).toHaveLength(2);expect(chips().every(chip=>chip.getAttribute('aria-pressed')==='true')).toBe(true);
  expect(f.bar._panelAiSection?.textContent).toContain('已选择 2 个搜索源');
  chips()[0].click();await settle();
  expect(f.plugin.settings.activeAiSourceIds).toEqual(['b']);
  expect(chips()[0].getAttribute('aria-pressed')).toBe('false');expect(chips()[1].getAttribute('aria-pressed')).toBe('true');
  chips()[1].click();await settle();
  expect(f.plugin.settings.activeAiSourceIds).toEqual([]);
  expect(chips().every(chip=>chip.getAttribute('aria-pressed')==='false')).toBe(true);
  expect(f.bar._panelAiSection?.textContent).toContain('未选择搜索源');
 }finally{await f.cleanup();}
});

test('the category caption only appears where multiple categories exist',async()=>{
 const f=await searchbarFixture({defaultMode:'global'});try{
  const caption=()=>f.bar._barLeft.querySelector('.primecore-source-caption');
  f.bar._renderResultCategories();expect(caption()).not.toBeNull();
  f.bar._selectMode('web',false);f.bar._renderResultCategories();expect(caption()).toBeNull();
  f.bar._selectMode('ai',false);f.bar._renderResultCategories();expect(caption()).toBeNull();
 }finally{await f.cleanup();}
});

test('leaving AI with an empty query restores the idle record view',async()=>{
 const f=await searchbarFixture({defaultMode:'global'});try{
  f.bar._selectResultCategory('ai');expect(f.bar._aiResults).not.toBeNull();
  f.bar._selectResultCategory('files');await settle();
  expect(f.bar._aiResults).toBeNull();expect(f.bar._resultKind).toBe('history');
 }finally{await f.cleanup();}
});

test('a hidden AI page waits until visible again and global AI history restores its search type',async()=>{
 const f=await searchbarFixture({defaultMode:'global',aiProvider:'tavily',aiApiKey:'fixture-key'},'page'),c=clock(f.env.window),saved=sdkState.requestUrl;try{
  let calls=0;sdkState.requestUrl=async()=>{calls++;return {json:{answer:'visible answer'}};};
  f.bar._preferredResultCategory='ai';f.bar._input.value='question';f.bar._onInput('question');f.bar._wrap.hide();c.advance(3500);await settle();expect(calls).toBe(0);
  f.bar._wrap.show();f.bar._restoreAfterActivate();c.advance(3500);await settle();expect(calls).toBe(1);
  const modes:string[]=[];f.bar._saveToHistory=async(_query,mode)=>{modes.push(mode);};f.bar._recordHistory();await settle();expect(modes).toEqual(['ai']);
 }finally{sdkState.requestUrl=saved;c.restore();await f.cleanup();}
});
