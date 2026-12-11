import {test,expect} from 'bun:test';
import {createSearchIndexEngine} from '../src/search/index-engine.ts';

// 拼音只索引名称类字段；正文拼音不参与，避免索引体积失控。
// Pinyin is indexed for name-like fields only; body pinyin stays out of the index.
test('pinyin finds filenames, aliases and headings by full spelling and initials',async()=>{
 const names=['中文搜索','学习笔记','银行行长','重庆火锅','女装设计'];
 const files=names.map(basename=>({path:basename+'.md',basename,extension:'md'}));
 const meta:Record<string,{frontmatter:{aliases:string[]};headings:{level:number;heading:string}[]}>={
  '学习笔记.md':{frontmatter:{aliases:['知识管理']},headings:[{level:1,heading:'项目管理'}]},
  '中文搜索.md':{frontmatter:{aliases:[]},headings:[]},
  '银行行长.md':{frontmatter:{aliases:[]},headings:[]},
  '重庆火锅.md':{frontmatter:{aliases:[]},headings:[]},
  '女装设计.md':{frontmatter:{aliases:[]},headings:[]}
 };
 const engine=createSearchIndexEngine();try{
  await engine.init({listFiles:()=>files,fileFor:path=>files.find(file=>file.path===path)||null,readText:async()=>'',getMeta:path=>meta[path]||null},{enabled:true,content:true,bigrams:true,pinyin:true});
  const namesFor=(query:string)=>engine.search(query,{looseFallback:false}).results.map(hit=>hit.basename);
  expect(namesFor('zhongwen')).toContain('中文搜索');
  expect(namesFor('zhongwensousuo')).toContain('中文搜索');
  expect(namesFor('zw')).toContain('中文搜索');
  expect(namesFor('yinhang')).toContain('银行行长');
  expect(namesFor('yhhz')).toContain('银行行长');
  expect(namesFor('xuexi')).toContain('学习笔记');
  expect(namesFor('xxbj')).toContain('学习笔记');
  expect(namesFor('zhishiguanli')).toContain('学习笔记');
  expect(namesFor('xiangmu')).toContain('学习笔记');
  expect(namesFor('nvzhuang')).toContain('女装设计');
  expect(namesFor('nǚzhuāng')).toContain('女装设计');
 }finally{engine.dispose();}
});

test('pinyin does not index body text and can be disabled by config',async()=>{
 const files=[{path:'Body.md',basename:'Body',extension:'md'},{path:'中文.md',basename:'中文',extension:'md'}];
 const engine=createSearchIndexEngine();try{
  await engine.init({listFiles:()=>files,fileFor:path=>files.find(file=>file.path===path)||null,readText:async path=>path==='Body.md'?'正文包含中文搜索':'',getMeta:()=>null},{enabled:true,content:true,bigrams:true,pinyin:true});
  expect(engine.search('zhongwen',{looseFallback:false}).results.map(hit=>hit.basename)).toEqual(['中文']);
  engine.setConfig({pinyin:false});await engine.rebuild();
  expect(engine.search('zhongwen',{looseFallback:false}).results).toHaveLength(0);
  expect(engine.search('zw',{looseFallback:false}).results).toHaveLength(0);
 }finally{engine.dispose();}
});

test('exact Latin names outrank pinyin hits and digits combine with pinyin',async()=>{
 const names=['中文','zhongwen','2026年计划'];
 const files=names.map(basename=>({path:basename+'.md',basename,extension:'md'}));
 const engine=createSearchIndexEngine();try{
  await engine.init({listFiles:()=>files,fileFor:path=>files.find(file=>file.path===path)||null,readText:async()=>'',getMeta:()=>null},{enabled:true,content:true,bigrams:true,pinyin:true});
  const first=(query:string)=>engine.search(query,{looseFallback:false}).results[0]?.basename;
  expect(first('zhongwen')).toBe('zhongwen');
  expect(engine.search('2026nian',{looseFallback:false}).results.map(hit=>hit.basename)).toContain('2026年计划');
 }finally{engine.dispose();}
});

test('CJK fallback requires every character before falling back to bigram OR',async()=>{
 const files=[{path:'A.md',basename:'A',extension:'md'},{path:'B.md',basename:'B',extension:'md'},{path:'C.md',basename:'C',extension:'md'}];
 const content:Record<string,string>={'A.md':'日记 系统','B.md':'日记本','C.md':'系统的日志'};
 const engine=createSearchIndexEngine();try{
  await engine.init({listFiles:()=>files,fileFor:path=>files.find(file=>file.path===path)||null,readText:async path=>content[path]||'',getMeta:()=>null},{enabled:true,content:true,bigrams:true,pinyin:true});
  const response=engine.search('日记系统');
  expect(response.fallback).toBe(true);
  expect(response.results.map(hit=>hit.basename)).toEqual(['A']);
 }finally{engine.dispose();}
});

test('full-width digits are normalized for mixed Chinese queries',async()=>{
 const files=['2026年','2026-10-21'].map(basename=>({path:basename+'.md',basename,extension:'md'}));
 const engine=createSearchIndexEngine();try{
  await engine.init({listFiles:()=>files,fileFor:path=>files.find(file=>file.path===path)||null,readText:async()=>'',getMeta:()=>null},{enabled:true,content:true,bigrams:true,pinyin:true});
  expect(engine.search('２０２６',{looseFallback:false}).results.map(hit=>hit.basename)).toContain('2026年');
 }finally{engine.dispose();}
});
