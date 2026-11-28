import {test,expect} from 'bun:test';
import type RadarSearchPlugin from '../../src/main.ts';
import type {SettingsNavigation} from '../../src/settings/navigation.ts';
import type {SettingsPatch} from '../../src/types.ts';
import {createDOM} from '../helpers/dom-host.ts';
import {sdkState} from '../helpers/obsidian-host.ts';
import {DEFAULT_SETTINGS} from '../../src/settings/schema.ts';
import {SettingsForm} from '../../src/settings/form.ts';

const settle=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
function fixture(){
 const dom=createDOM(),settings=structuredClone(DEFAULT_SETTINGS),writes:SettingsPatch[]=[];
 const pending:Array<{resolve:()=>void;reject:(error:Error)=>void}>=[];
 const plugin={settings,app:{},updateSettings:(changes:SettingsPatch)=>{
  writes.push(structuredClone(changes));return new Promise<void>((resolve,reject)=>pending.push({resolve:()=>{Object.assign(settings,structuredClone(changes));resolve();},reject}));
 }} as unknown as RadarSearchPlugin;
 const host=dom.document.body.createDiv({cls:'vertical-tab-content'}),parent=host.createDiv();
 const form=new SettingsForm(plugin,parent,{} as SettingsNavigation);form.addField('activeEngineIds');
 const inputs=()=>Array.from(parent.querySelectorAll<HTMLInputElement>('input[type=checkbox]'));
 const toggle=(input:HTMLInputElement,value:boolean)=>{input.checked=value;input.dispatchEvent(new dom.window.Event('change'));};
 return {dom,settings,writes,pending,host,parent,form,inputs,toggle};
}

test('engine settings serialize sibling toggles and reject replaced controls without losing selections',async()=>{
 const f=fixture();try{
  f.host.scrollTop=124;const [google,bing]=f.inputs();f.toggle(google,false);
  expect(f.inputs().every(input=>input.disabled)).toBe(true);
  f.toggle(bing,false);expect(f.writes).toEqual([{activeEngineIds:['bing'],activeEngineId:'bing'}]);expect(bing.checked).toBe(true);
  f.pending[0].resolve();await settle();expect(f.settings.activeEngineIds).toEqual(['bing']);expect(f.inputs().every(input=>!input.disabled)).toBe(true);expect(f.host.scrollTop).toBe(124);
  f.toggle(google,true);expect(f.writes).toHaveLength(1);
  f.toggle(f.inputs()[1],false);expect(f.writes[1]).toEqual({activeEngineIds:[],activeEngineId:null});f.pending[1].resolve();await settle();
  expect(f.settings.activeEngineIds).toEqual([]);expect(f.inputs().every(input=>!input.checked&&!input.disabled)).toBe(true);
 }finally{await f.dom.cleanup();}
});

test('failed engine saves restore the committed group and allow retry',async()=>{
 const f=fixture(),before=sdkState.notices.length;try{
  f.toggle(f.inputs()[0],false);f.pending[0].reject(Error('disk full'));await settle();
  expect(f.settings.activeEngineIds).toBeNull();expect(f.inputs().every(input=>input.checked&&!input.disabled)).toBe(true);expect(sdkState.notices.at(-1)).toContain('disk full');
  f.toggle(f.inputs()[0],false);f.pending[1].resolve();await settle();expect(f.settings.activeEngineIds).toEqual(['bing']);expect(f.inputs().map(input=>input.checked)).toEqual([false,true]);
 }finally{sdkState.notices.splice(before);await f.dom.cleanup();}
});

test('an engine save completing after its settings view is removed does not rebuild detached controls',async()=>{
 const f=fixture();try{
  f.toggle(f.inputs()[0],false);const [google,bing]=f.inputs();f.parent.remove();f.pending[0].resolve();await settle();
  expect(f.inputs()).toEqual([google,bing]);f.toggle(bing,false);expect(f.writes).toHaveLength(1);expect(f.settings.activeEngineIds).toEqual(['bing']);
 }finally{await f.dom.cleanup();}
});
