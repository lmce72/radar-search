import {test,expect} from 'bun:test';
import {createSearchIndexEngine} from '../src/search/index-engine.ts';
import {searchbarFixture} from './helpers/searchbar-fixture.ts';
import {TFile} from './helpers/obsidian-host.ts';

for(const bigrams of [true,false])test(`mixed-script filenames retain numeric and Latin terms (bigrams=${bigrams})`,async()=>{
 const files=['2026年','会议2026年计划','中文Radar插件','2026-10-21'].map(basename=>({path:basename+'.md',basename,extension:'md'}));
 const engine=createSearchIndexEngine();try{
  await engine.init({listFiles:()=>files,fileFor:path=>files.find(file=>file.path===path)||null,readText:async()=>'',getMeta:()=>null},{bigrams});
  const paths=(query:string)=>engine.search(query,{looseFallback:false}).results.filter(hit=>hit.isNameMatch).map(hit=>hit.path);
  expect(paths('2026')).toContain('2026年.md');expect(paths('2026')).toContain('会议2026年计划.md');
  expect(paths('2026年')).toContain('2026年.md');expect(paths('Radar')).toContain('中文Radar插件.md');
  const added={path:'归档2027年.md',basename:'归档2027年',extension:'md'};files.push(added);await engine.addPaths([added.path]);
  expect(paths('2027')).toContain(added.path);expect(paths('2027年')).toContain(added.path);
 }finally{engine.dispose();}
});

for(const mode of ['vault','global'] as const)test(`${mode} ranks a matching mixed-script filename when the index is ready or disabled`,async()=>{
 const f=await searchbarFixture({defaultMode:mode,vaultContentSearch:false,searchCommands:false});try{
  f.files.splice(0,f.files.length,new TFile('2026年.md'),new TFile('Archive/Other.md'));
  f.app.metadataCache.getFileCache=(file?:TFile)=>({frontmatter:{aliases:file?.path==='Archive/Other.md'?['2026-10-21-大脑行为机制学习笔记']:[]},headings:[],tags:[]});
  for(const indexed of [false,true]){
   f.bar.cfg.searchIndex.enabled=indexed;
   if(indexed)await f.plugin.indexEngine.init({listFiles:()=>f.files,fileFor:path=>f.files.find(file=>file.path===path)||null,readText:async()=>'',getMeta:path=>({frontmatter:{aliases:path==='Archive/Other.md'?['2026-10-21-大脑行为机制学习笔记']:[]}})});
   for(const query of ['2026','2026年']){
    f.bar._input.value=query;await f.bar._doSearch(query);
    const items=f.bar._lastGroups.find(group=>group.title==='Vault 文件')?.items||[];
    const matching=items.filter(item=>!item.alias);expect(matching.map(item=>item.path)).toContain('2026年.md');
    expect(Math.max(...matching.filter(item=>item.path==='2026年.md').map(item=>item.score||0))).toBeGreaterThanOrEqual(Math.max(0,...items.filter(item=>item.alias).map(item=>item.score||0)));
   }
  }
  expect(f.errors).toEqual([]);
 }finally{await f.cleanup();}
});
