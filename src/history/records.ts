import {isMarkdownElementKind} from '../search/markdown-elements.ts';
import type {BookmarkTarget,ContentMatch,HistoryTarget,SearchHistoryRecord} from '../types.ts';
function object(value:unknown):value is Record<string,unknown> {return !!value&&typeof value==='object'&&!Array.isArray(value);}
function markdown(value:unknown):boolean {
  return object(value)&&isMarkdownElementKind(value.kind)&&typeof value.text==='string'&&typeof value.line==='number'&&Number.isInteger(value.line)&&value.line>0&&
    (value.level===undefined||typeof value.level==='number'&&Number.isInteger(value.level)&&value.level>=1&&value.level<=6)&&
    ['source','language','callout','footnote'].every(key=>value[key]===undefined||typeof value[key]==='string')&&
    (value.link===undefined||object(value.link)&&typeof value.link.target==='string'&&typeof value.link.label==='string'&&typeof value.link.external==='boolean');
}
function match(value:unknown):value is ContentMatch {
  return object(value)&&['text','match','before','after'].every(key=>typeof value[key]==='string')&&
    typeof value.start==='number'&&Number.isInteger(value.start)&&value.start>=0&&typeof value.end==='number'&&Number.isInteger(value.end)&&value.end>value.start&&
    (value.anchor===undefined||object(value.anchor)&&typeof value.anchor.start==='number'&&Number.isInteger(value.anchor.start)&&value.anchor.start>=value.start&&typeof value.anchor.end==='number'&&Number.isInteger(value.anchor.end)&&value.anchor.end>value.anchor.start&&value.anchor.end<=value.end)&&
    (value.markdown===undefined||markdown(value.markdown))&&
    (value.location===undefined||typeof value.location==='string')&&(value.preview===undefined||typeof value.preview==='string')&&
    (value.tag===undefined||(object(value.tag)&&typeof value.tag.value==='string'&&(value.tag.field===undefined||value.tag.field==='tags'||value.tag.field==='tag')));
}
function bookmark(value:unknown,depth=0):BookmarkTarget|null {
  if(!object(value)||depth>10)return null;
  const result:BookmarkTarget={};
  for(const key of ['type','title','path','url','query','subpath'] as const)if(typeof value[key]==='string')result[key]=value[key];
  if(result.type==='graph'&&object(value.options))result.options={...value.options};
  if(Array.isArray(value.items))result.items=value.items.map(item=>bookmark(item,depth+1)).filter(item=>item!==null);
  return result.type||result.path?result:null;
}
export function parseHistoryTarget(value:unknown):HistoryTarget|undefined {
  if(!object(value))return;
  if(value.kind==='file'&&typeof value.path==='string'&&value.path)return {kind:'file',path:value.path,...(match(value.hit)?{hit:value.hit}:{})};
  if(value.kind==='command'&&typeof value.id==='string'&&value.id)return {kind:'command',id:value.id};
  if(value.kind==='url'&&typeof value.url==='string'&&/^https?:\/\//i.test(value.url))return {kind:'url',url:value.url};
  if(value.kind==='bookmark') {const item=bookmark(value.bookmark);if(item)return {kind:'bookmark',bookmark:item};}
}
/** Accept legacy query-only records without inventing missing targets. / 兼容旧查询历史，不臆造缺失目标。 */
export function parseHistoryRecords(value:unknown):SearchHistoryRecord[] {
  if(!Array.isArray(value))throw new Error('历史文件必须是数组');
  return value.filter((item):item is Record<string,unknown>=>object(item)&&typeof item.q==='string'&&['vault','global','web','ai'].includes(typeof item.mode==='string'?item.mode:'')&&typeof item.ts==='number'&&Number.isFinite(item.ts))
    .map(item=>({q:item.q as string,mode:item.mode as SearchHistoryRecord['mode'],ts:item.ts as number,
      ...(typeof item.file==='string'?{file:item.file}:{}),...(typeof item.date==='string'?{date:item.date}:{}),target:parseHistoryTarget(item.target)}));
}
export function sameHistoryTarget(a:SearchHistoryRecord,b:SearchHistoryRecord):boolean {
  return a.q===b.q&&a.mode===b.mode&&a.file===b.file&&JSON.stringify(a.target)===JSON.stringify(b.target);
}
