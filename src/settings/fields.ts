export const LABELS = {
  searchShortcuts:'自定义快捷键',
  vaultOptions:'搜索选项',excludePaths:'排除路径',defaultMode:'默认搜索模式',placeholderType:'占位文本模式',placeholder:'统一占位文本',
  placeholder_global:'全局搜索占位文本',placeholder_vault:'Vault 搜索占位文本',placeholder_web:'互联网搜索占位文本',placeholder_ai:'AI 搜索占位文本',
  browserTarget:'浏览器打开位置',historyRetentionMode:'历史显示范围',historyRetentionDays:'历史显示天数',
  recentFilesEnabled:'记录最近打开的内容',recentFilesDays:'最近打开保留天数',recentFilesLimit:'最近打开条数上限',defaultRecordView:'默认记录视图',newTabSearch:'新标签页 Radar Search 入口',searchMarkdown:'搜索 Markdown 元素',
  markdownElementTypes:'Markdown 元素类型',recentFileTypes:'自定义最近打开类型',recentTypeFilter:'最近打开类型过滤',warnUnknownFileType:'提示未知文件类型',fileTypeHandlers:'文件类型处理方式',tagResultMode:'标签结果显示方式',sourceOrder:'搜索种类顺序',
  defaultMarkdownResultMode:'默认元素结果显示模式',
  attachmentFileTypes:'非 Markdown 后缀标签',
  historyPageSize:'历史每页数量',dropdownPageSize:'结果每页数量',searchSheetBreakpoint:'底部卡片断点（像素）',
  vaultContentSearch:'搜索正文',vaultContentSearchMaxResults:'正文结果上限',searchWikiLinks:'搜索内链',searchMdLinks:'搜索外链',
  searchBookmarks:'搜索书签',searchTags:'搜索标签',searchCommands:'搜索命令',searchNonMarkdown:'搜索非 Markdown 文件',
  searchProperties:'搜索 YAML 属性',extendedContext:'扩展正文上下文',defaultExpandContent:'默认展开内容',vaultSortMode:'结果排序',limitContentResults:'限制正文结果数量',
  searchPresets:'搜索预设',defaultPreset:'默认预设',activeEngineId:'当前搜索引擎',activeEngineIds:'选中的搜索引擎',webSources:'互联网信息源',
  engines:'搜索引擎',searchIndex:'索引选项',debug:'开发者日志',
  aiProvider:'AI 搜索平台',aiApiKey:'API Key',aiEndpoint:'自定义 API 地址',aiModel:'模型',aiSearchTrigger:'AI 搜索触发方式',aiSources:'AI 搜索源'
};
export const VAULT_OPTION_KEYS = [
  'vaultContentSearch','vaultContentSearchMaxResults','limitContentResults','vaultSortMode','extendedContext','defaultExpandContent',
  'searchMarkdown','markdownElementTypes','defaultMarkdownResultMode','searchNonMarkdown','attachmentFileTypes','searchBookmarks','searchTags','tagResultMode','searchCommands','searchProperties','defaultPreset'
];
export const SETTINGS_GROUPS: [string,string[]][] = [
  ['搜索栏',['defaultMode','placeholderType','placeholder','placeholder_global','placeholder_vault','placeholder_web','placeholder_ai','searchSheetBreakpoint']],
  ['搜索快捷键',['searchShortcuts']],
  ['Vault 搜索',['vaultOptions','dropdownPageSize','excludePaths','searchPresets']],
  ['互联网搜索',['browserTarget','engines','activeEngineIds','webSources']],
  ['AI 搜索 · Preview',['aiSources','aiSearchTrigger']],
  ['新标签页与最近打开',['newTabSearch','recentFilesEnabled','recentFilesDays','recentFilesLimit','defaultRecordView','recentFileTypes','fileTypeHandlers','warnUnknownFileType']],
  ['历史与索引',['historyRetentionMode','historyRetentionDays','historyPageSize','searchIndex','debug']]
];
export const DESCRIPTIONS = {
  searchShortcuts:'自由选择动作、按键及生效范围；支持多组绑定和 Shift 反向。',
  recentFilesEnabled:'默认关闭。开启后记录打开的文件（含非 Markdown）和在搜索栏执行的命令，可与搜索历史切换。',
  recentFilesDays:'0 表示永久保留；1 只保留今天，2 包括昨天。按本地日期计算，正数会清理超期记录。',
  recentFilesLimit:'0 表示不限制条数。按最近打开时间去重；关闭记录后不再收集。',
  defaultRecordView:'搜索框空闲时默认显示最近打开或搜索历史；也可在记录视图右上角的图钉按钮切换。',
  searchMarkdown:'独立搜索标题、任务、引用、代码块、高亮等；支持 heading:关键词、task:关键词 等类型前缀。',
  defaultMarkdownResultMode:'按文档分组，或独立列出每个元素并在下方注明来源。也可在元素筛选栏右侧菜单中设置默认值。',
  attachmentFileTypes:'添加后缀生成标签，点击切换选中；多个选中后缀取并集。无标签时不限后缀，标签全部未选中时不显示附件。删除须开启删除模式。',
  defaultExpandContent:'默认开启。控制匹配内容与关联文档的初始展开状态；当前查询仍可手动展开或收起。',
  vaultOptions:'集中设置正文、专项搜索、结果数量、排序和默认预设；修改后自动保存。',
  placeholder:'统一占位文本模式下显示；留空使用默认提示。',
  placeholder_global:'按模式设置时显示；留空使用默认提示。',
  placeholder_vault:'按模式设置时显示；留空使用默认提示。',
  placeholder_web:'按模式设置时显示；留空使用默认提示。',
  placeholder_ai:'按模式设置时显示；留空使用默认提示。',
  searchSheetBreakpoint:'视口窄于该宽度时，搜索选项使用底部卡片。',
  excludePaths:'填写目录、glob 或 regex: 正则；支持目录补全与常用规则。空列表表示不排除。',
  searchPresets:'白名单仅搜索规则匹配项，黑名单排除匹配项。支持目录、glob 和 regex: 正则，可添加常用预设。',
  defaultPreset:'默认使用的预设；修改名称或删除预设时会自动更新。',
  activeEngineId:'选择一个引擎，或同时使用所有已启用引擎。',
  activeEngineIds:'点击切换选中状态；支持多个引擎。只有单选时显示该引擎图标，其余使用 globe。',
  historyRetentionMode:'永久或指定天数仅控制显示范围，不自动删除；选择不记录停止新增，已有记录仍可查看和清理。',
  engines:'搜索网址用 {q} 表示关键词。建议词接口可留空，启用后会把输入发送给该接口。标识自动生成，可通过“编辑”按钮修改。',
  webSources:'设置名称和域名，用于限定互联网搜索的信息来源。域名不含 https://。',
  searchIndex:'用下方开关配置全文索引，修改后点击保存。',
  debug:'排查问题时允许输出开发者日志；错误也会显示通知。',
  vaultSortMode:'相关度固定从高到低；修改/创建时间默认新→旧；名称默认 A→Z。可在这里选择升序或倒序。',
  aiProvider:'在搜索框选择 AI 搜索；停止输入约 3.5 秒后请求并在结果区显示回答。',
  aiSearchTrigger:'自动模式停止输入 3.5 秒后请求；手动模式仅点击双子星搜索键或按回车后请求。',
  aiApiKey:'仅保存在本插件 data.json；Preview 阶段请使用专用/可撤销的密钥。',
  aiSources:'可添加多个 API 搜索源并分别填写平台、Key 与模型；在 AI 面板中点击搜索源名称多选参与本次回答的来源。',
  aiEndpoint:'仅自定义平台需要；填写接收 POST JSON 的完整地址。',
  aiModel:'自定义平台或 OpenAI 兼容接口使用的模型名。'
};
export const PLACEHOLDERS = {
  placeholder:'例如：搜索笔记、命令或网页…',placeholder_global:'例如：搜索整个知识库…',
  placeholder_vault:'例如：输入文件名、标签或正文关键词…',placeholder_web:'例如：搜索互联网…',placeholder_ai:'例如：向 AI 提问…'
};
