import {ALL_MARKDOWN_ELEMENTS,type MarkdownElementKind} from './search/markdown-elements.ts';
import {refreshedSearchSettings} from './search/special-search-options.ts';
import { Plugin, ItemView, MarkdownRenderChild, Notice, Component, Platform, type WorkspaceLeaf } from 'obsidian';
import { SearchBarComponent } from './ui/search-bar.ts';
import { FloatingSearch } from './ui/floating-search.ts';
import { createSearchIndexEngine } from './search/index-engine.ts';
import { SettingsStore } from './settings/store.ts';
import { SearchSettingTab } from './settings/tab.ts';
import {RecentFilesStore} from './history/recent-files.ts';
import {NewTabEntry} from './ui/new-tab-entry.ts';
import {recordDateRange,localDateKey,type CleanupRequest,type CleanupResult} from './history/date-range.ts';
import { HistoryStore } from './history/store.ts';
import {openPluginSettings} from './settings/open-settings.ts';
import { PLUGIN_ICON_ID, registerPluginIcon } from './shared/plugin-icon.ts';
import { toText } from './shared/text.ts';
import type {SearchSettings,SettingsPatch,SearchMountOptions,SearchSession} from './types.ts';

const VIEW_TYPE='primecore-search';
class SearchView extends ItemView {
  declare plugin:RadarSearchPlugin;
  declare searchBar:SearchBarComponent|null;

  constructor(leaf:WorkspaceLeaf,plugin:RadarSearchPlugin) { super(leaf);this.plugin=plugin;this.searchBar=null; }
  getViewType() {return VIEW_TYPE;}
  getDisplayText() {return 'Radar search';}
  getIcon() {return PLUGIN_ICON_ID;}
  async onOpen() {this.contentEl.empty();this.contentEl.addClass('primecore-search-view');this.searchBar=await this.plugin.mount(this.contentEl,this,{presentation:'page'});}
  private closeSearchBar() {
    const bar=this.searchBar;
    if(bar) {
      bar._recordHistory();
      this.plugin.unmount(bar.container);
      this.searchBar=null;
      return;
    }
    // Fallback for a view restored around a component created before this field existed.
    for (const [container, record] of this.plugin.components) {
      if (record.owner === this) {
        record.component._recordHistory();
        this.plugin.unmount(container);
        return;
      }
    }
    this.plugin.unmount(this.contentEl);
  }
  async onClose() { this.closeSearchBar(); }
  onunload() { this.closeSearchBar(); super.onunload(); }
}

export default class RadarSearchPlugin extends Plugin {
  declare components:Map<HTMLElement,{component:SearchBarComponent;owner:Component}>;
  declare _stopping:boolean;
  declare _refreshQueue:Promise<void>;
  declare store:SettingsStore;
  declare settings:SearchSettings;
  declare indexEngine:ReturnType<typeof createSearchIndexEngine>;
  declare history:HistoryStore;
  declare recentFiles:RecentFilesStore;
  declare newTabEntry:NewTabEntry;
  declare floatingSearch:FloatingSearch|null;
  declare settingTab:SearchSettingTab;
  private markdownFilterQueue:Promise<MarkdownElementKind[]>=Promise.resolve<MarkdownElementKind[]>([]);
  private readonly recovering = new Set<HTMLElement>();
  private readonly mounting = new Map<HTMLElement,object>();
  private readonly lastQueries = new Map<string,string>();
  private readonly containerKeys = new WeakMap<HTMLElement,string>();
  private readonly recoveryFailedAt = new WeakMap<HTMLElement,number>();

  async onload() {
    registerPluginIcon();
    this.components=new Map();
    this._stopping=false;
    this._refreshQueue=Promise.resolve();
    this.store=new SettingsStore(this);
    this.settings=await this.store.load();
    // Initialization can finish after Obsidian has already unloaded this instance.
    // 宿主可能在异步初始化完成前卸载插件，此后不得再注册事件、定时器或界面。
    if(this._stopping)return;
    this.indexEngine=createSearchIndexEngine();
    this.history=new HistoryStore(this);
    await this.history.initialize();
    if(this._stopping)return;
    this.recentFiles=new RecentFilesStore(this);
    await this.recentFiles.configure().catch(error=>this.report('error','最近打开加载失败',error));
    if(this._stopping)return;
    this.newTabEntry=new NewTabEntry(this);this.addChild(this.newTabEntry);
    this.registerEvent(this.app.workspace.on('file-open',file=>{if(file)this.recentFiles.record(file.path);}));
    this.registerEvent(this.app.vault.on('rename',(file,oldPath)=>this.recentFiles.rename(oldPath,file.path)));
    this.registerEvent(this.app.vault.on('delete',()=>{void this.recentFiles.configure().catch(error=>this.report('error','最近打开清理失败',error));}));
    this.app.workspace.onLayoutReady(()=>{
      if(this._stopping)return;
      const file=this.app.workspace.getActiveFile();
      // Backfill quick-switcher history first, then keep the active file newest.
      // 先补录快速切换历史，再把当前文件记为最新。
      void this.recentFiles.syncQuickSwitcher()
        .catch(error=>this.report('error','快速切换同步失败',error))
        .finally(()=>{if(!this._stopping&&file)this.recentFiles.record(file.path);});
    });
    this.settingTab=new SearchSettingTab(this.app,this);
    this.addSettingTab(this.settingTab);
    // Self-healing: a dead bar (unloaded component or removed dropdown) is rebuilt on
    // activation and checked periodically. Query text is restored from the stale input.
    // 自愈：激活时和定期检查，重建失效搜索栏并恢复原查询词。
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => {
      window.setTimeout(() => this.recoverSearchBars(), 120);
    }));
    this.registerInterval(window.setInterval(() => this.recoverSearchBars(), 5000));
    this.registerView(VIEW_TYPE,leaf=>new SearchView(leaf,this));
    this.addRibbonIcon(PLUGIN_ICON_ID,'打开浮动搜索框',()=>this.openFloatingSearch()).addClass('primecore-search-ribbon');
    this.addCommand({id:'open-floating-search',name:'打开浮动搜索框',callback:()=>this.openFloatingSearch()});
    this.addCommand({id:'open-search-page',name:'打开搜索页',callback:()=>this.openSearchPage()});
    this.addCommand({id:'rebuild-index',name:'重建搜索索引',callback:()=>this.refreshComponents(true)});
    this.registerMarkdownCodeBlockProcessor('primecore-search',async(_source,el,ctx)=>{
      const info=ctx.getSectionInfo(el);
      const restoreKey=`${ctx.sourcePath}:${info?.lineStart??0}`;
      const owner=new MarkdownRenderChild(el);ctx.addChild(owner);await this.mount(el,owner,{restoreKey});
    });
  }
  report(level:'warn'|'error'|'log',...args:unknown[]) {
    if(level==='error')console.error('[Radar Search]',...args);
    else if (this.settings?.debug) {
      if(level==='warn')console.warn('[Radar Search]',...args);
      else console.debug('[Radar Search]',...args);
    }
    if (level==='error') new Notice(`Radar Search：${toText(args[0])}`);
  }
  async updateSetting<K extends keyof SearchSettings>(key:K,value:SearchSettings[K],refresh=false) {
    await this.store.update(key,value);
    if(['recentFilesEnabled','recentFilesDays','recentFilesLimit','newTabSearch'].includes(key))await this.syncRecentFeatures();
    if (refresh) await this.refreshComponents(key==='searchIndex');
  }
  async updateSettings(changes:SettingsPatch,refresh=true) {
    await this.store.updateMany(changes);
    if(Object.keys(changes).some(key=>['recentFilesEnabled','recentFilesDays','recentFilesLimit','newTabSearch'].includes(key)))await this.syncRecentFeatures();
    if(refresh)await this.refreshComponents('searchIndex' in changes);
  }
  async clearRecords(request:CleanupRequest):Promise<CleanupResult> {
    recordDateRange(request.from,request.to);
    const result:CleanupResult={historyDays:0,recentRecords:0};
    if(request.scope!=='recent')result.historyDays=await this.history.clearRange(request.from,request.to);
    if(request.scope!=='history')result.recentRecords=await this.recentFiles.clearRange(request.from,request.to);
    await this.refreshRecordViews();
    return result;
  }
  async importQuickSwitcher():Promise<number> {
    const count=await this.recentFiles.importQuickSwitcher();
    await this.refreshRecordViews();return count;
  }
  private async refreshRecordViews() {
    for(const {component} of this.components.values())if(component._resultKind==='history') {
      const date=component._recordHeader?.querySelector<HTMLInputElement>('input[type=date]')?.value||localDateKey();
      await component._showHistory(date);
    }
  }
  private async syncRecentFeatures() {
    await this.recentFiles.configure();this.newTabEntry.refresh();
    for(const {component} of this.components.values()) {
      component.cfg.recentFilesEnabled=this.settings.recentFilesEnabled;
      if(!this.settings.recentFilesEnabled)component._idleView='history';
    }
  }
  toggleMarkdownElement(kind:MarkdownElementKind):Promise<MarkdownElementKind[]> {
    return this.setMarkdownElements(ALL_MARKDOWN_ELEMENTS.filter(type=>type===kind?!this.settings.markdownElementTypes.includes(type):this.settings.markdownElementTypes.includes(type)));
  }
  setMarkdownElements(values:MarkdownElementKind[]):Promise<MarkdownElementKind[]> {
    const operation=this.markdownFilterQueue.catch(error=>{this.report('error','上次 Markdown 元素筛选保存失败',error);return [];}).then(async()=>{
      await this.updateSetting('markdownElementTypes',values,false);
      for(const {component} of this.components.values())if(!component._temporarySearchOptions){
        component.cfg.markdownElementTypes=[...values];component._scheduleMarkdownRefresh();
      }
      return values;
    });
    this.markdownFilterQueue=operation;return operation;
  }
  async mount(container:HTMLElement,owner:Component,options:SearchMountOptions={}) {
    const attempt={};this.mounting.set(container,attempt);
    this.unmount(container);
    if(options.restoreKey)this.containerKeys.set(container,options.restoreKey);
    // A cached Markdown view can be re-rendered with the previous block DOM still attached.
    // Drop stale roots so a dead bar cannot sit above the freshly mounted one.
    // 被缓存的 Markdown 视图可能带着旧代码块 DOM 重新渲染；先移除遗留根节点。
    for (const root of Array.from(container.querySelectorAll<HTMLElement>(':scope > .primecore-search-root'))) root.remove();
    const component=new SearchBarComponent(this,container,options);
    const record={component,owner};
    this.components.set(container,record);
    component.register(()=>{if(this.components.get(container)===record)this.components.delete(container);});
    owner.addChild(component);
    const current=()=>this.components.get(container)===record&&!component._disposed&&!this._stopping;
    try {
      await component.render();
      // A replaced/closed mount must never resume session work or take ownership back.
      // 已替换或关闭的挂载不得继续应用会话或重新接管容器。
      if(!current())return component;
      if(options.session)await component.applySearchSession(options.session);
      if(!current())return component;
      const restoreKey=options.restoreKey;
      if(restoreKey){
        component.restoreKey=restoreKey;
        const input=component._input;
        const remember=()=>{this.lastQueries.set(restoreKey,input.value);};
        input.addEventListener('input',remember);
        component.register(()=>{this.lastQueries.set(restoreKey,input.value);input.removeEventListener('input',remember);});
        const saved=this.lastQueries.get(restoreKey);
        if(!options.session&&saved){input.value=saved;void component._doSearch(saved);}
      }
      return component;
    } catch(error) {
      if(!current())return component;
      this.unmount(container);
      this.report('error','搜索栏加载失败',error);
      throw error;
    } finally {
      if(this.mounting.get(container)===attempt)this.mounting.delete(container);
    }
  }
  unmount(container:HTMLElement) {
    const record=this.components.get(container);
    if (!record) return;
    const key=record.component.restoreKey;
    if(key)this.lastQueries.set(key,record.component._input?.value??record.component.getSearchSession().query);
    try { record.owner.removeChild(record.component); }
    catch (error) { this.report('warn', '卸载搜索栏失败', error); }
    this.components.delete(container);
  }

  /** Rebuild dead or empty embedded search bars in every open view. */
  recoverSearchBars(focusTarget?: HTMLElement) {
    if (this._stopping) return;
    this.app.workspace.iterateAllLeaves(leaf => {
      const root = leaf.view?.containerEl;
      if (!root?.isConnected) return;
      for (const container of root.querySelectorAll<HTMLElement>('.block-language-primecore-search')) {
        this.recoverContainer(container, leaf.view, container === focusTarget);
      }
    });
  }

  private recoverContainer(container: HTMLElement, owner: Component, forceFocus = false) {
    if (this.recovering.has(container) || this.mounting.has(container)) return;
    const failedAt = this.recoveryFailedAt.get(container);
    if (failedAt && Date.now() - failedAt < 30000) return;
    const record = this.components.get(container);
    const component = record?.component;
    const dead = !!component && (component._disposed || component._cleanedUp || !component._wrap?.isConnected || !component._dropdown?.isConnected);
    if (component && !dead) return;
    const query = container.querySelector<HTMLInputElement>(':scope > .primecore-search-root input[type="text"]')?.value.trim() ?? '';
    const oldInput = component?._input;
    const wasFocused = forceFocus || (!!oldInput && oldInput === oldInput.ownerDocument.activeElement);
    const restoreKey = component?.restoreKey ?? this.containerKeys.get(container);
    this.recovering.add(container);
    this.unmount(container);
    void this.mount(container, owner, restoreKey ? {restoreKey} : {})
      .then(restored => {
        this.recoveryFailedAt.delete(container);
        if (restored._disposed) return;
        if (query && !restored._input.value) {
          restored._input.value = query;
          void restored._doSearch(query);
        }
        if (wasFocused) restored._input.focus();
      })
      .catch(error => {
        this.recoveryFailedAt.set(container, Date.now());
        this.report('error', '搜索栏恢复失败', error);
      })
      .finally(() => this.recovering.delete(container));
  }
  async refreshComponents(rebuildIndex=false) {
    const operation=this._refreshQueue.catch(error=>this.report('error','上次刷新失败',error)).then(()=>this.rebuildMountedComponents(rebuildIndex));
    this._refreshQueue=operation;return operation;
  }
  async rebuildMountedComponents(rebuildIndex=false) {
    if(this._stopping)return;
    const mounted=[...this.components.entries()].map(([container,record])=>{
      const session=record.component.getSearchSession();
      return {container,...record,restoreKey:record.component.restoreKey,session:{...session,settings:refreshedSearchSettings(this.settings,session)},presentation:record.component.presentation};
    });
    // Keep one reference across the rebuild so unmounting the last search bar does
    // not dispose the index; only an explicit index refresh discards it.
    // 重建期间持有一份引用，避免最后一个搜索栏卸载时销毁索引；仅显式重建索引时丢弃。
    this.indexEngine.retain();
    try {
      mounted.forEach(({container})=>this.unmount(container));
      if(rebuildIndex)this.indexEngine.dispose();
      for (const {container,owner,session,presentation,restoreKey} of mounted) if(!this._stopping && container.isConnected) await this.mount(container,owner,{presentation,session,restoreKey});
    } finally {
      this.indexEngine.release();
    }
  }
  openFloatingSearch() {
    if(this.floatingSearch) {this.components.get(this.floatingSearch.contentEl)?.component._focusInput(true,true);return;}
    this.floatingSearch=new FloatingSearch(this);
    void this.floatingSearch.open();
  }
  openSettings(section?:'ai') {
    try {this.floatingSearch?.close();openPluginSettings(this.app,this.manifest.id);if(section==='ai')this.settingTab.revealSection('AI 搜索 · Preview');}
    catch(error) {this.report('error','打开插件设置失败',error);}
  }
  async openSearchPage(session?:SearchSession) {
    const leaves=this.app.workspace.getLeavesOfType(VIEW_TYPE);
    // Prefer the main area. On mobile a leaf parked in a collapsed side dock
    // stays invisible even after revealLeaf, which left only the closed floater.
    // 优先主区域；移动端停靠在收起侧栏的页面即使 revealLeaf 也不可见。
    let leaf=leaves.find(item=>item.getRoot()===this.app.workspace.rootSplit);
    if(!leaf&&!Platform.isMobile)leaf=leaves[0];
    if (!leaf) {leaf=this.app.workspace.getLeaf('tab');await leaf.setViewState({type:VIEW_TYPE,active:true});}
    await this.app.workspace.revealLeaf(leaf);
    if(leaf.view instanceof SearchView) {
      const component=this.components.get(leaf.view.contentEl)?.component;
      if(session&&component)await component.applySearchSession(session);
      component?._focusInput(!session?.query);
    }
    if(session)this.floatingSearch?.close();
  }
  onunload() {
    this._stopping=true;
    this.floatingSearch?.close();
    for (const container of [...this.components.keys()]) this.unmount(container);
    this.indexEngine?.dispose();
  }
}
