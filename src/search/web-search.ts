import * as Obsidian from 'obsidian';
import type {SearchBarCtor} from '../ui/search-bar-host.ts';
import type {SearchEngine, SearchGroup,SearchItem} from '../types.ts';
import {completeWebSyntax} from './web-syntax.ts';

/** Expand every query slot with a literal, encoded value. / 全部查询占位符统一编码替换。 */
export function webSearchUrl(template:string,query:string):string {
  return template.split('{q}').join(encodeURIComponent(query));
}

export function normalizeSuggestions(value:unknown):string[] {
  return Array.isArray(value)?value.filter((item):item is string=>typeof item==='string'&&!!item.trim()).slice(0,6):[];
}

// One cohesive behavior; shared state belongs to SearchBarComponent.
export const withWebSearch = <T extends SearchBarCtor>(Base: T) => class extends Base {
_resolveWebEngines(): SearchEngine[] {
            const allEnabled = (this.cfg.engines || []).filter(e => e.enabled);
            return this._activeEngineIds!==null
                ? allEnabled.filter(e => this._activeEngineIds.includes(e.id))
                : allEnabled;
        }

_buildWebGroups(q: string, engines: SearchEngine[], isStale: () => boolean, onGroups: (groups: SearchGroup[]) => void): void {
            let _requestUrl: typeof Obsidian.requestUrl | undefined;
            try { _requestUrl = Obsidian.requestUrl; } catch { /* unavailable in test hosts */ }

            // Direct search stays available while suggestions load and after they arrive.
            // 建议等待期间及返回后始终保留原查询的直搜入口。
            const directItems=engines.map((engine):SearchItem=>({label:`在${engine.name}搜索引擎去搜「${q}」`,action:()=>{
                const url=webSearchUrl(engine.url,q);this._recordHistory(engine.name,q,{kind:'url',url});this._openUrl(url);
            }}));
            const slots:SearchGroup[]=engines.map((engine,index)=>({title:engine.name,items:[directItems[index]]}));

            const _flush = () => {
                if (isStale()) return;
                // 只回调已就绪的槽（过滤掉还在 pending 的 null）
                const ready = slots.filter(Boolean);
                const syntax=this._mode==='web'||this._mode==='global'&&this._preferredResultCategory==='web'?completeWebSyntax(q):[];
                const syntaxGroup:SearchGroup={title:'Web 语法补全',items:syntax.map(option=>({label:option.label,icon:'code',keepOpen:true,
                    action:()=>{this._input.value=option.value;this._syncClearBtn();this._onInput(option.value);this._suppressHistoryFocus=true;this._input.focus();this._input.setSelectionRange(option.caret,option.caret);}}))};
                if (ready.length > 0||syntax.length) onGroups([...(syntax.length?[syntaxGroup]:[]),...ready]);
            };
            _flush();

            engines.forEach((eng, i) => {
                if (!eng.suggest || !_requestUrl) return;

                const suggestUrl = webSearchUrl(eng.suggest,q);
                _requestUrl({ url: suggestUrl, method: "GET" })
                    .then(res => {
                        if (isStale()) return;
                        const data: unknown = res.json ?? JSON.parse(res.text ?? "null");
                        let rawSuggestions: unknown = [];
                        if (eng.id === "google" || eng.id === "duckduckgo") {
                            rawSuggestions = Array.isArray(data) && Array.isArray(data[1]) ? data[1].slice(0, 6) : [];
                        } else if (eng.id === "bing") {
                            try { const bing = data as {AS?: {Results?: Array<{Suggests?: Array<{Txt?: string}>}>}}; rawSuggestions = bing.AS?.Results?.[0]?.Suggests?.map(s => s?.Txt) ?? []; } catch { /* malformed payload */ }
                        } else {
                            if (Array.isArray(data) && Array.isArray(data[1])) rawSuggestions = data[1].slice(0, 6);
                        }
                        const suggestions=normalizeSuggestions(rawSuggestions);
                        if(!suggestions.length)return;
                        slots[i] = {
                            title: eng.name,
                            items: [...suggestions.map(s => ({
                                    label: s,
                                    action: () => {
                                        this._input.value = s;
                                        this._syncClearBtn();
                                        this._recordHistory(eng.name,s,{kind:'url',url:webSearchUrl(eng.url,s)});
                                        this._openUrl(webSearchUrl(eng.url,s));
                                    }
                                  })),directItems[i]]
                        };
                        _flush();
                    })
                    .catch(err => {
                        this._log("warn", `[SearchBar] ${eng.name} suggest 请求失败:`, err);
                    });
            });
        }

async _searchWeb(q: string): Promise<void> {
            if (!this._webSearchVer) this._webSearchVer = 0;
            const ver = ++this._webSearchVer;

            const engines = this._resolveWebEngines();
            if (engines.length === 0) { this._renderDropdown([]); return; }

            this._buildWebGroups(
                q,
                engines,
                () => this._isWebStale(ver),
                (ready) => this._renderDropdown(ready)
            );
        }
};
