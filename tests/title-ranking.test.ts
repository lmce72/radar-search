import {test,expect} from 'bun:test';
import {createSearchIndexEngine} from '../src/search/index-engine.ts';

// 标题排序遵循 Quick Switcher 的直觉：精确 > 前缀；前缀里查询后的字符越少越靠前。
// Title ranking follows the Quick Switcher intuition: exact > prefix, and fewer trailing
// characters ranks higher within prefix matches.
test('exact and shorter trailing titles outrank longer or repeated matches',async()=>{
 const names=['快速切换','快速切换面板','快速切换面板设置指南','快速切换快速切换','我的快速切换笔记','内容笔记'];
 const files=names.map(basename=>({path:basename+'.md',basename,extension:'md'}));
 const content:Record<string,string>={'内容笔记.md':'正文里提到快速切换，但文件名不匹配。'};
 const engine=createSearchIndexEngine();try{
  await engine.init({listFiles:()=>files,fileFor:path=>files.find(file=>file.path===path)||null,readText:async path=>content[path]||'',getMeta:()=>null},{enabled:true,content:true,bigrams:true,pinyin:true});
  const order=engine.search('快速切换',{limit:20}).results.map(hit=>hit.basename);
  expect(order[0]).toBe('快速切换');
  expect(order.indexOf('快速切换面板')).toBeLessThan(order.indexOf('快速切换面板设置指南'));
  expect(order.indexOf('快速切换面板')).toBeLessThan(order.indexOf('快速切换快速切换'));
  expect(order.indexOf('快速切换')).toBeLessThan(order.indexOf('我的快速切换笔记'));
  expect(order.indexOf('快速切换面板设置指南')).toBeLessThan(order.indexOf('内容笔记'));
 }finally{engine.dispose();}
});
