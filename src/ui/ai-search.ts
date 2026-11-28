import {AiResults} from './ai-results.ts';
import type {SearchBarCtor} from './search-bar-host.ts';

/** Reuse the search shell for AI, with no additional modal or search input.
 * AI 沿用搜索框与结果区域，不创建额外弹窗和输入框。 */
export const withAiSearch=<T extends SearchBarCtor>(Base:T)=>class extends Base {
  _isAiSearch():boolean {return this._mode==='ai'||this._mode==='global'&&this._preferredResultCategory==='ai';}
  _clearAiResults():void {if(this._aiResults){this.removeChild(this._aiResults);this._aiResults=null;}}
  _showAiResults(query:string):void {
    if(this._disposed)return;
    ++this._vaultSearchVer;++this._webSearchVer;++this._historyVer;
    this._resultToolView='results';this._resultCategory='ai';this._preferredResultCategory='ai';
    if(this._richPreview){this.removeChild(this._richPreview);this._richPreview=null;}
    this._contentHitControls=[];this._itemEls=[];this._activeIdx=-1;
    this._markdownFilterEl?.hide();this._attachmentFilterEditor?.el.hide();
    this._prepBar('results');this._syncContentExpandButton();
    if(!this._aiResults||!this._aiResults.el.isConnected){
      this._clearAiResults();this._dropdownInner.empty();
      this._aiResults=this.addChild(new AiResults(this._dropdownInner,this.app,()=>this.plugin.settings,()=>this.plugin.openSettings(),url=>this._openUrl(url)));
    }
    this._aiResults.setQuery(query);this._syncSearchAction();this._showDropdown();
  }
};
