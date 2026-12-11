import {DEFAULT_SEARCH_SHORTCUTS,validateSearchShortcuts,migrateSearchShortcuts} from '../shared/search-shortcuts.ts';
import {RESULT_CATEGORIES} from '../search/result-categories.ts';
import {ALL_MARKDOWN_ELEMENTS,isMarkdownElementKind} from '../search/markdown-elements.ts';
import {compilePathRule,validatePathFilter} from '../search/path-filter.ts';
import type {SearchSettings} from '../types.ts';
import {toText} from '../shared/text.ts';
import {normalizeExtension} from '../history/recent-types.ts';
export const DEFAULT_SETTINGS: SearchSettings = {
  searchShortcuts:structuredClone(DEFAULT_SEARCH_SHORTCUTS),
  excludePaths: [], defaultMode: 'vault', placeholderType: 'unified', placeholder: '',
  placeholder_global: '', placeholder_vault: '', placeholder_web: '',placeholder_ai:'',
  browserTarget: 'external', historyRetentionMode: 'forever', historyRetentionDays: 30,
  sourceOrder:RESULT_CATEGORIES.map(category=>category.id),recentFileTypes:[],recentTypeFilter:[],warnUnknownFileType:true,fileTypeHandlers:{},tagResultMode:'tags',defaultMarkdownResultMode:'documents',attachmentFileTypes:[],
  recentFilesEnabled: false, recentFilesDays: 1, recentFilesLimit: 50, newTabSearch: true, defaultRecordView: 'recent', searchMarkdown: false, markdownElementTypes:[...ALL_MARKDOWN_ELEMENTS],
  historyPageSize: 8, dropdownPageSize: 10, searchSheetBreakpoint: 768,
  vaultContentSearch: true, vaultContentSearchMaxResults: 10,
  searchWikiLinks: false, searchMdLinks: false, searchBookmarks: false, searchTags: true,
  searchCommands: true, searchNonMarkdown: false, searchProperties: false, extendedContext: true,defaultExpandContent:true,
  vaultSortMode: 'relevance', limitContentResults: false, searchPresets: [], defaultPreset: '',
  activeEngineId: null, activeEngineIds:null,webSources: [
    {label:'GitHub',domain:'github.com'}, {label:'Reddit',domain:'reddit.com'},
    {label:'StackOverflow',domain:'stackoverflow.com'}, {label:'Scholar',domain:'scholar.google.com'},
    {label:'YouTube',domain:'youtube.com'}, {label:'Hacker News',domain:'news.ycombinator.com'}
  ],
  engines: [
    {id:'google',name:'Google',url:'https://www.google.com/search?q={q}',suggest:'https://suggestqueries.google.com/complete/search?client=firefox&q={q}',enabled:true},
    {id:'bing',name:'Bing',url:'https://www.bing.com/search?q={q}',suggest:'https://api.bing.com/qsonhs.aspx?q={q}',enabled:true},
    {id:'yahoo',name:'Yahoo',url:'https://search.yahoo.com/search?p={q}',suggest:'',enabled:false},
    {id:'duckduckgo',name:'DuckDuckGo',url:'https://duckduckgo.com/?q={q}',suggest:'https://duckduckgo.com/ac/?q={q}&type=list',enabled:false},
    {id:'perplexity',name:'Perplexity AI',url:'https://www.perplexity.ai/search?q={q}',suggest:'',enabled:false}
  ],
  searchIndex: {enabled:true,content:true,bigrams:true,pinyin:true,debug:false}, debug:false,
  aiProvider:'tavily',aiApiKey:'',aiEndpoint:'',aiModel:'gpt-4o-mini',aiSearchTrigger:'auto',aiSources:[],activeAiSourceIds:null
};

export const CHOICES = {
  defaultMode: {vault:'Vault 内搜索',global:'全局搜索',web:'互联网搜索',ai:'AI 搜索'},
  placeholderType: {unified:'统一占位文本',custom:'按搜索模式设置'},
  browserTarget: {external:'外部浏览器',internal:'Obsidian 标签页','internal-window':'Obsidian 独立窗口'},
  historyRetentionMode: {forever:'永久',custom:'指定天数',disabled:'不记录'},
  tagResultMode:{tags:'先列出标签，再显示关联文档',documents:'直接列出文档'},
  defaultMarkdownResultMode:{documents:'按文档',elements:'针对元素'},
  defaultRecordView: {recent:'最近打开',history:'搜索历史'},
  aiProvider: {tavily:'Tavily（免费额度，AI 摘要+来源）',exa:'Exa（免费额度，搜索来源）',jina:'Jina AI Search（免费额度，网页摘要）',custom:'自定义 / 其它 API'},
  aiSearchTrigger:{auto:'自动（停止输入 3.5 秒）',manual:'手动（点击搜索键或按回车）'},
  vaultSortMode: {relevance:'相关度（高→低）','mtime-desc':'修改时间：新→旧','mtime-asc':'修改时间：旧→新','ctime-desc':'创建时间：新→旧','ctime-asc':'创建时间：旧→新','alpha-asc':'名称：A→Z','alpha-desc':'名称：Z→A'}
};

function http(value: string): boolean { try { return ['https:','http:'].includes(new URL(value.replaceAll('{q}','test')).protocol); } catch { return false; } }
export function validateSetting(key: string, value: unknown): unknown {
  if (!(key in DEFAULT_SETTINGS)) throw new Error(`未知设置：${key}`);
  const choices = (CHOICES as Record<string, Record<string, string>>)[key];
  if (choices && !(toText(value) in choices)) throw new Error('请选择有效选项');
  if(key==='searchShortcuts')return validateSearchShortcuts(value);
  const fallback = DEFAULT_SETTINGS[key as keyof SearchSettings];
  if (typeof fallback === 'boolean' && typeof value !== 'boolean') throw new Error('需要布尔值');
  const minimum=key==='recentFilesDays'||key==='recentFilesLimit'?0:1;
  if (typeof fallback === 'number' && (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > 100000)) throw new Error(`请输入 ${minimum}–100000 的整数`);
  if (typeof fallback === 'string' && typeof value !== 'string') throw new Error('需要文本');
  if (Array.isArray(fallback) && !Array.isArray(value)) throw new Error('需要 JSON 数组');
  if(key==='sourceOrder'&&(!Array.isArray(value)||!value.every(id=>RESULT_CATEGORIES.some(category=>category.id===id))||new Set(value).size!==value.length))throw new Error('无效的搜索种类顺序');
  if(['recentFileTypes','recentTypeFilter'].includes(key)&&(!Array.isArray(value)||!value.every(item=>typeof item==='string'&&/^[a-z0-9._-]+$/i.test(item))))throw new Error('文件类型需要有效后缀');
  if(key==='fileTypeHandlers'&&(!value||typeof value!=='object'||Array.isArray(value)||!Object.entries(value).every(([ext,handler])=>/^[a-z0-9._-]+$/i.test(ext)&&typeof handler==='string')))throw new Error('文件处理方式需要后缀与视图类型');
  if(key==='markdownElementTypes'&&(!Array.isArray(value)||!value.every(isMarkdownElementKind)||new Set(value).size!==value.length))throw new Error('请选择有效且不重复的 Markdown 元素类型');
  if(key==='attachmentFileTypes'){
    if(!Array.isArray(value))throw Error('后缀标签需要数组');
    const seen=new Set<string>();
    for(const entry of value as unknown[]){
      if(!entry||typeof entry!=='object'||!('extension' in entry)||typeof entry.extension!=='string'||!('selected' in entry)||typeof entry.selected!=='boolean')throw Error('后缀标签需要后缀和选中状态');
      const extension=normalizeExtension(entry.extension);if(extension!==entry.extension||seen.has(extension))throw Error('后缀标签需要唯一的小写后缀');seen.add(extension);
    }
  }
  if (key==='excludePaths' && !(value as unknown[]).every(item=>typeof item==='string')) throw new Error('每项必须是文本');
  if(key==='excludePaths')(value as string[]).forEach(compilePathRule);
  if(key==='searchPresets')(value as Array<Record<string, unknown>>).forEach(p=>validatePathFilter({mode:p.mode as '白名单' | '黑名单',paths:p.excludeFolders as string[]}));
  if (key==='engines') {
    const ids = new Set<string>();
    for (const item of value as Array<Record<string, unknown>>) {
      if (!item || typeof item.id!=='string' || !item.id || ids.has(item.id) || typeof item.name!=='string' || !item.name || typeof item.url!=='string' || !http(item.url) || !item.url.includes('{q}') || typeof item.suggest!=='string' || (item.suggest && (!http(item.suggest) || !item.suggest.includes('{q}'))) || typeof item.enabled!=='boolean') throw new Error('引擎需要唯一 id、name、含 {q} 的 HTTP(S) url、suggest 和 enabled');
      ids.add(item.id);
    }
  }
  if (key==='searchPresets' && !(value as Array<Record<string, unknown>>).every(item=>item && typeof item.name==='string' && item.name && ['白名单','黑名单'].includes(toText(item.mode)) && Array.isArray(item.excludeFolders) && (item.excludeFolders as unknown[]).every(path=>typeof path==='string') && (item.icon===undefined || typeof item.icon==='string'))) throw new Error('预设需要 name、mode（白名单/黑名单）、excludeFolders 数组及可选 Lucide icon');
  if (key==='webSources' && !(value as Array<Record<string, unknown>>).every(item=>item && typeof item.label==='string' && item.label && typeof item.domain==='string' && /^[a-z0-9.-]+(?::\d+)?(?:\/[^\s]*)?$/i.test(item.domain))) throw new Error('信息源需要 label 和不含协议的 domain');
  if (key==='activeEngineId' && value!==null && typeof value!=='string') throw new Error('引擎 ID 必须是文本或 null');
  if(key==='activeEngineIds'&&value!==null&&(!Array.isArray(value)||!value.every(id=>typeof id==='string'&&!!id)||new Set(value).size!==value.length))throw Error('选中的搜索引擎需要唯一 ID 列表，或 null 表示全部');
  if(key==='aiSearchTrigger'&&value!=='auto'&&value!=='manual')throw new Error('AI 搜索触发方式必须是 auto 或 manual');
  if(key==='activeAiSourceIds'&&value!==null&&(!Array.isArray(value)||!value.every(id=>typeof id==='string'&&!!id)||new Set(value).size!==value.length))throw Error('选中的 AI 搜索源需要唯一 ID 列表，或 null 表示全部');
  if(key==='aiSources'){
    if(!Array.isArray(value))throw new Error('AI 搜索源需要数组');
    const ids=new Set<string>();
    for(const item of value as Array<Record<string,unknown>>){
      if(!item||typeof item.id!=='string'||!item.id||ids.has(item.id)||typeof item.name!=='string'||!item.name
        ||!['tavily','exa','jina','custom'].includes(typeof item.provider==='string'?item.provider:'')
        ||typeof item.apiKey!=='string'||typeof item.endpoint!=='string'||typeof item.model!=='string'||typeof item.enabled!=='boolean')
        throw new Error('AI 搜索源需要唯一 id、名称、平台、API Key、地址、模型与启用状态');
      ids.add(item.id);
    }
  }
  if (key==='searchIndex') {
    if (!value || typeof value!=='object' || Array.isArray(value) || !Object.values(value as Record<string, unknown>).every(item=>typeof item==='boolean')) throw new Error('需要布尔值组成的 JSON 对象');
    if (Object.keys(value).some(option=>!['enabled','content','bigrams','pinyin','debug'].includes(option))) throw new Error('未知索引选项');
  }
  return structuredClone(value);
}

export function normalizeSettings(input: unknown, onInvalid: (key:string,error:Error)=>void = () => {}): SearchSettings {
  const result=structuredClone(DEFAULT_SETTINGS);
  const source = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_SETTINGS) as Array<keyof SearchSettings>) {
    if (source[key] === undefined) continue;
    try { const value=key==='markdownElementTypes'&&Array.isArray(source[key])?(source[key] as unknown[]).filter(type=>type!=='rule').flatMap(type=>type==='list'?['orderedList','unorderedList']:[type]):source[key];(result as unknown as Record<string, unknown>)[key]=validateSetting(key,value); } catch (error) { onInvalid(key,error as Error); }
  }
  if(source.searchWikiLinks===true||source.searchMdLinks===true){
    result.searchMarkdown=true;
    if(source.searchWikiLinks===true&&!result.markdownElementTypes.includes('internalLink'))result.markdownElementTypes.push('internalLink');
    if(source.searchMdLinks===true&&!result.markdownElementTypes.includes('externalLink'))result.markdownElementTypes.push('externalLink');
    result.searchWikiLinks=false;result.searchMdLinks=false;
  }
  result.sourceOrder=[...result.sourceOrder,...RESULT_CATEGORIES.map(category=>category.id).filter(id=>!result.sourceOrder.includes(id))];
  result.searchIndex={...DEFAULT_SETTINGS.searchIndex,...result.searchIndex};
  // Migrate single-engine preferences once; an explicit empty list means none selected.
  // 旧版单选仅迁移一次；新版空数组明确表示没有选中引擎。
  if(source.activeEngineIds===undefined)result.activeEngineIds=result.activeEngineId?[result.activeEngineId]:null;
  else result.activeEngineId=result.activeEngineIds?.length===1?result.activeEngineIds[0]:null;
  // Legacy single-provider settings become the first AI source once.
  // 旧的单平台配置迁移为第一个 AI 搜索源；之后只维护 aiSources。
  if(source.aiSources===undefined){
    const provider=typeof source.aiProvider==='string'&&['tavily','exa','jina','custom'].includes(source.aiProvider)?source.aiProvider as 'tavily'|'exa'|'jina'|'custom':'tavily';
    const name={tavily:'Tavily',exa:'Exa',jina:'Jina AI Search',custom:'自定义 API'}[provider];
    const legacyKey=typeof source.aiApiKey==='string'?source.aiApiKey:'';
    const legacyEndpoint=typeof source.aiEndpoint==='string'?source.aiEndpoint:'';
    const legacyModel=typeof source.aiModel==='string'?source.aiModel:'gpt-4o-mini';
    result.aiSources=legacyKey||legacyEndpoint||provider!=='tavily'
      ?[{id:`${provider}-default`,name,provider,apiKey:legacyKey,endpoint:legacyEndpoint,model:legacyModel,enabled:true}]
      :[];
  }
  if(source.activeAiSourceIds===undefined)result.activeAiSourceIds=null;
  const firstAiSource=result.aiSources[0];
  if(firstAiSource){result.aiProvider=firstAiSource.provider;result.aiApiKey=firstAiSource.apiKey;result.aiEndpoint=firstAiSource.endpoint;result.aiModel=firstAiSource.model;}
  else {result.aiApiKey='';result.aiEndpoint='';}
  if(source.searchShortcuts===undefined){try{result.searchShortcuts=migrateSearchShortcuts(source);}catch(error){onInvalid('searchShortcuts',error as Error);}}
  return result;
}
