import {Component,MarkdownRenderer,type App} from 'obsidian';
import {aiSourceViews,requestAiSearch,type AiSearchResult,type AiSourceView} from '../search/ai-search.ts';
import type {SearchSettings} from '../types.ts';

interface AiSnapshot {aiSearchTrigger:SearchSettings['aiSearchTrigger'];sources:AiSourceView[]}
type State='idle'|'waiting'|'loading'|'success'|'error'|'unconfigured';
const DELAY=3500;
const CACHE_MS=120000,CACHE_SIZE=4;
interface CachedRequest {expires:number;promise:Promise<AiSearchResult>}
const requestCaches=new WeakMap<SearchSettings,Map<string,CachedRequest>>();

/** Sharing a search across views must not charge for the same in-flight answer again.
 * 搜索在多个视图间交接时复用同一个请求；缓存按“搜索源 + 问题”保存。 */
function cachedRequest(scope:SearchSettings,source:AiSourceView,query:string,refresh:boolean):Promise<AiSearchResult> {
  let cache=requestCaches.get(scope);if(!cache){cache=new Map();requestCaches.set(scope,cache);}
  const now=Date.now(),key=JSON.stringify([query,source.id,source.provider,source.apiKey,source.endpoint,source.model]);
  for(const [id,entry] of cache)if(entry.expires<=now)cache.delete(id);
  const found=cache.get(key);
  if(found&&!refresh){cache.delete(key);cache.set(key,found);return found.promise;}
  const entry:CachedRequest={expires:now+CACHE_MS,promise:requestAiSearch(source,query)};
  entry.promise=entry.promise.then(result=>{entry.expires=Date.now()+CACHE_MS;return result;},error=>{if(cache.get(key)===entry)cache.delete(key);throw error;});
  cache.delete(key);cache.set(key,entry);
  while(cache.size>CACHE_SIZE){const first=[...cache.keys()][0];if(first===undefined)break;cache.delete(first);}
  return entry.promise;
}

function configured(source:AiSourceView):boolean {
  return (source.provider==='jina'||!!source.apiKey.trim())&&(source.provider!=='custom'||!!source.endpoint.trim());
}

/** Inline answers belong to the search bar, including their timers and renderer.
 * AI 回答与计时器、渲染子组件均归搜索栏管理，不再打开独立窗口。 */
export class AiResults extends Component {
  readonly el:HTMLElement;
  private readonly providerEl:HTMLElement;
  private readonly status:HTMLElement;
  private readonly answerEl:HTMLElement;
  private readonly sourcesEl:HTMLElement;
  private readonly retry:HTMLButtonElement;
  private timer:number|null=null;
  private version=0;
  private query='';
  private signature='';
  private state:State='idle';
  private stopped=false;
  private renderer:Component|null=null;

  constructor(parent:HTMLElement,private app:App,private getSettings:()=>SearchSettings,openSettings:()=>void,private openUrl:(url:string)=>void){
    super();
    this.el=parent.createDiv({cls:'primecore-ai-results'});
    const header=this.el.createDiv({cls:'primecore-ai-result-header'});
    this.providerEl=header.createSpan({cls:'setting-item-description'});
    const settings=header.createEl('button',{attr:{type:'button','aria-label':'AI 搜索设置'},text:'设置'});
    this.retry=header.createEl('button',{attr:{type:'button'},text:'重试'});
    this.retry.hide();
    this.status=this.el.createDiv({cls:'setting-item-description',attr:{role:'status','aria-live':'polite'}});
    this.answerEl=this.el.createDiv({cls:'primecore-rich-preview markdown-rendered'});
    this.sourcesEl=this.el.createDiv({cls:'primecore-ai-sources'});
    this.registerDomEvent(settings,'click',()=>openSettings());
    this.registerDomEvent(this.retry,'click',()=>this.submit());
    this.registerDomEvent(this.answerEl,'click',event=>{
      const target=event.target as Node|null;
      if(!target?.instanceOf(this.el.ownerDocument.defaultView.Element))return;
      const anchor=target.closest('a');if(!anchor)return;
      event.preventDefault();event.stopPropagation();
      const href=anchor.getAttribute('href');if(href&&/^https?:\/\//i.test(href))this.openUrl(href);
    });
    this.status.setText(this.inputHint());
  }

  setQuery(value:string):void {
    if(this.stopped)return;
    const query=value.trim(),snapshot=this.snapshot(),signature=JSON.stringify(snapshot);
    if(query===this.query&&signature===this.signature&&['waiting','loading','success'].includes(this.state))return;
    this.cancel();this.query=query;this.signature=signature;
    this.resetAnswer();
    this.providerEl.setText(this.providerLabel(snapshot));
    if(!query){this.status.setText(this.inputHint());return;}
    if(!snapshot.sources.some(configured)){this.unconfigured();return;}
    if(snapshot.aiSearchTrigger==='manual'){this.status.setText('点击 AI 搜索键或按回车开始搜索。');return;}
    this.state='waiting';this.status.setText('停止输入约 3.5 秒后开始 AI 搜索…');
    const version=this.version;
    this.timer=this.el.ownerDocument.defaultView.setTimeout(()=>{
      this.timer=null;
      if(JSON.stringify(this.snapshot())!==signature){this.setQuery(this.query);return;}
      void this.request(version,query,snapshot);
    },DELAY);
  }

  /** Manual search and retry share one guarded request entry point.
   * 手动搜索与重试共用入口，避免双击时重复发送付费请求。 */
  submit():void {
    if(this.stopped||!this.query)return;
    const snapshot=this.snapshot(),signature=JSON.stringify(snapshot);
    if(this.state==='loading'&&signature===this.signature)return;
    const query=this.query;this.cancel();this.query=query;this.signature=signature;
    this.resetAnswer();
    this.providerEl.setText(this.providerLabel(snapshot));
    if(!snapshot.sources.some(configured)){this.unconfigured();return;}
    void this.request(this.version,query,snapshot,true);
  }

  cancel():void {
    if(this.timer!==null)this.el.ownerDocument.defaultView.clearTimeout(this.timer);
    this.timer=null;++this.version;this.state='idle';this.el.setAttribute('aria-busy','false');
    if(this.renderer){this.removeChild(this.renderer);this.renderer=null;}
  }

  /** An IME confirmation of the same question must not duplicate a paid request.
   * 组合输入只暂停尚未发送的计时器；相同问题确认后保留已发送请求和完成结果。 */
  pause():void {
    if(this.state!=='waiting')return;
    if(this.timer!==null)this.el.ownerDocument.defaultView.clearTimeout(this.timer);
    this.timer=null;this.state='idle';this.status.setText(this.inputHint());
  }

  private inputHint():string {
    return this.getSettings().aiSearchTrigger==='manual'?'输入问题后，点击 AI 搜索键或按回车开始搜索。':'输入问题后，停止输入约 3.5 秒开始搜索。';
  }
  private providerLabel(snapshot:AiSnapshot):string {
    return snapshot.sources.map(source=>source.name).join(' + ')||'AI 搜索';
  }
  private snapshot():AiSnapshot {
    const settings=this.getSettings();
    return {aiSearchTrigger:settings.aiSearchTrigger,sources:aiSourceViews(settings)};
  }
  private unconfigured():void {
    this.state='unconfigured';this.status.setText('请先打开 AI 搜索设置，配置 API key 或选择至少一个搜索源。');this.retry.hide();
  }
  private current(version:number,signature:string):boolean {
    return !this.stopped&&this.version===version&&this.el.isConnected&&JSON.stringify(this.snapshot())===signature;
  }
  private resetAnswer():void {
    this.retry.hide();this.answerEl.empty();this.sourcesEl.empty();
    this.answerEl.addClass('primecore-rich-preview','markdown-rendered');
  }
  private fillSources(container:HTMLElement,result:AiSearchResult,owner:Component):void {
    const seen=new Set<string>();
    for(const source of result.sources){
      if(seen.has(source.url))continue;seen.add(source.url);
      const button=container.createEl('button',{cls:'primecore-ai-source',attr:{type:'button'}});
      button.createSpan({cls:'primecore-ai-source-title',text:source.title});button.createSpan({cls:'primecore-ai-source-url',text:source.url});
      owner.registerDomEvent(button,'click',()=>this.openUrl(source.url));
    }
  }
  private renderFailures(failures:Array<{source:AiSourceView;message:string}>):void {
    for(const failure of failures){
      this.answerEl.createDiv({cls:'primecore-ai-source-error',text:`${failure.source.name}：${failure.message}`});
    }
  }
  private async request(version:number,query:string,snapshot:AiSnapshot,refresh=false):Promise<void> {
    const signature=JSON.stringify(snapshot);
    if(!this.current(version,signature))return;
    if(!this.el.getClientRects().length){this.state='idle';return;}
    const sources=snapshot.sources.filter(configured);
    this.state='loading';this.retry.hide();this.el.setAttribute('aria-busy','true');
    this.resetAnswer();
    this.status.setText(sources.length>1?`正在请求 ${sources.length} 个 AI 搜索源…`:'正在请求 AI 搜索…');
    const owner=this.addChild(new Component());this.renderer=owner;
    try{
      const settled=await Promise.allSettled(sources.map(source=>cachedRequest(this.getSettings(),source,query,refresh)));
      if(!this.current(version,signature))return;
      const successes=settled.flatMap((outcome,index)=>outcome.status==='fulfilled'?[{source:sources[index],result:outcome.value}]:[]);
      const failures=settled.flatMap((outcome,index)=>outcome.status==='rejected'?[{source:sources[index],message:outcome.reason instanceof Error?outcome.reason.message:String(outcome.reason)}]:[]);
      if(!successes.length){
        this.state='error';this.status.setText(failures[0]?.message||'AI 搜索失败，请重试。');this.retry.setText('重试');this.retry.show();return;
      }
      if(successes.length===1){
        const {result}=successes[0];
        // Render off-screen; a late Markdown renderer cannot overwrite the next answer.
        // 在临时容器渲染，过期 Markdown 渲染任务不能覆盖后来的回答。
        const staging=this.answerEl.createDiv();staging.remove();
        if(result.answer)await MarkdownRenderer.render(this.app,result.answer,staging,'',owner);
        else staging.createDiv({cls:'setting-item-description',text:'平台未返回摘要，以下为相关来源。'});
        if(!this.current(version,signature))return;
        this.answerEl.replaceChildren(...Array.from(staging.childNodes));
        this.fillSources(this.sourcesEl,result,owner);
        this.renderFailures(failures);
        this.state='success';this.status.setText(`${result.provider}${result.note?' · '+result.note:''}`);this.retry.setText('重新搜索');this.retry.show();
      }else{
        // Multiple sources each keep their own answer and source list.
        // 多搜索源时各自保留回答与来源，便于对比和切换。
        this.answerEl.removeClass('primecore-rich-preview','markdown-rendered');
        for(const {source,result} of successes){
          const block=this.answerEl.createDiv({cls:'primecore-ai-answer-block'});
          block.createDiv({cls:'primecore-ai-answer-source',text:`${source.name} · ${result.provider}${result.note?' · '+result.note:''}`});
          const answer=block.createDiv({cls:'primecore-rich-preview markdown-rendered'});
          const staging=answer.createDiv();staging.remove();
          if(result.answer)await MarkdownRenderer.render(this.app,result.answer,staging,'',owner);
          else staging.createDiv({cls:'setting-item-description',text:'平台未返回摘要，以下为相关来源。'});
          if(!this.current(version,signature))return;
          answer.replaceChildren(...Array.from(staging.childNodes));
          this.fillSources(block.createDiv({cls:'primecore-ai-sources'}),result,owner);
        }
        this.renderFailures(failures);
        this.state='success';this.status.setText(`${successes.length} 个搜索源${failures.length?` · ${failures.length} 个失败`:''}`);this.retry.setText('重新搜索');this.retry.show();
      }
    }catch(error){
      if(!this.current(version,signature))return;
      this.removeChild(owner);if(this.renderer===owner)this.renderer=null;
      this.state='error';this.status.setText(error instanceof Error?error.message:'AI 搜索失败，请重试。');this.retry.setText('重试');this.retry.show();
    }finally{
      if(this.version===version&&!this.stopped){
        this.el.setAttribute('aria-busy','false');
        if(JSON.stringify(this.snapshot())!==signature){this.state='idle';this.status.setText('AI 配置已改变，请重试。');this.retry.setText('重试');this.retry.show();}
      }
      if(!this.current(version,signature)&&this.renderer===owner){this.removeChild(owner);this.renderer=null;}
    }
  }

  onunload():void {this.cancel();this.stopped=true;this.el.remove();}
}
