# 验证记录

## 2.1.0 — AI 搜索模式与多引擎 Web 搜索

- AI 搜索作为独立模式接入同一搜索框：输入停止 3.5 秒后自动请求，手动模式由双子星搜索键或回车提交；回答以 Markdown 和来源列表显示，支持重试、重新搜索、在途/完成缓存与过期响应丢弃。AI 问题按 `ai` 类型写入历史，重新打开恢复 AI 模式。
- 隔离测试库 `Radar-AI-Audit` 重载后实测 AI 选项面板：标题为“AI 搜索设置”，`aiSection` 显示、Vault/Web 区域均为 `none`；搜索引擎、语法、站点、文件类型与信息源不再渲染。面板打开时重新读取平台、Key 与触发方式；测试库中平台状态显示为“自定义 / 其它 API · 已配置 API Key”。
- 空查询从 AI 类别切回本地类别时恢复最近打开/搜索历史；全局搜索新增 AI 类别，普通库内/Web 搜索不触发 AI 请求。
- Web 多引擎独立多选：单选用 favicon，多选/全不选用 globe；每个引擎保留直搜行，建议返回后仍位于末尾；未选择引擎时不再回退首个引擎。模式入口固定 compass 图标，全局 Web 类别不显示额外搜索键。
- 设置页“选中的搜索引擎”整组串行保存，连续关闭不会用旧状态覆盖新选择；保存失败回滚，控件重建后仍保持已提交状态。
- 341 项测试、2098 个断言通过；类型检查、两组零警告 lint、96 个源码模块检查、构建与 `release:check 2.1.0` 通过。
- 提交 `2be4707`（功能）与 `f4d1a5e`（发布）；tag 与 Release 均为 `2.1.0`，三个发布资产齐全，远端 `main.js` 与本地构建 SHA-256 一致（`69f77bae…`），Check 与 Release 工作流通过。
- 已部署到 AstroScope 并重载：版本 2.1.0、`_loaded=true`。当前网络环境未重新发起 Tavily 实请求；2.0.11 记录中的网络失败结论仍然适用。

## 2.0.11 — 全局选项、引擎图标与 AI preview

- 全局模式的搜索选项按钮按 Vault 图标、预设名“广泛搜索”、1px 竖线、Web 引擎图标排列（图标 16/1/16px；切回 Vault 模式后文字恢复为图标右侧）；选项面板保留 Vault/Web 标签行（默认 Vault）。Google/Bing 芯片 favicon 加载成功（naturalWidth 32，显示 14px）；切换 Bing 后选项按钮变为 Bing favicon，Web 标签保持 globe；单次点击有效。
- 空查询点击“仅标题”后输入框插入 `intitle:`；全局模式下从 Vault 标签切到 Web 标签后结果顶栏选中“互联网”，点击语法按钮后查询变为 `intitle:Debian` 且仍保持互联网分类；AI 入口点击后顶栏同为互联网且弹窗打开。模拟 `is-mobile` 时引擎名称 `display:none`，只保留图标；选项按钮标签隐藏，Vault/Web 两个图标与竖线保留，图标间距缩为 1px 以适配 40px 按钮。
- AI 搜索 preview：Web 区顶部显示“向 Tavily 提问”和平台/Key 状态；弹窗包含问题输入框、提问/打开设置/关闭按钮与免费平台列表。配置 Tavily Key 后请求在当前网络环境返回 `net::ERR_CONNECTION_CLOSED`，弹窗显示“网络连接失败：请检查网络或代理后重试”，按钮恢复可重试；未出现密钥无效误判。
- 311 项测试、1904 个断言通过；类型检查、两组零警告 lint、95 个源码模块检查与构建通过。
- 提交 `6700181`，tag 与 Release 均为 `2.0.11`；三个发布资产与本地构建 SHA-256 一致，Check 与 Release 工作流通过。部署到 AstroScope 并重载，版本 2.0.11、`_loaded=true`。

## 2.0.10 — 选项面板精简与强调色

- Vault 选项面板已无“功能”区，也无“Tag 搜索”“Tags 视图”按钮。
- 面板根节点加上 `primecore-search-layer` 后，`--primecore-accent` 解析成功；Google 引擎芯片实测边框约 0.93px、强调色文字与 15% 背景；选中/高亮样式恢复。
- Web/全局模式 Web 标签：站点输入可用真实鼠标点击获得焦点并输入 `example.org`，面板保持打开。
- 60 个测试文件、311 项测试、1900 个断言通过；类型检查、两组零警告 lint、92 个源码模块检查与构建通过。
- 提交 `b432c3d`，tag 与 Release 均为 `2.0.10`；发布资产与本地构建 SHA-256 一致，Check 与 Release 工作流通过。部署到 AstroScope 并重载，版本 2.0.10、`_loaded=true`。

## 2.0.9 — 多级排除浮层

- 结果项右侧图标打开 360×184 浮动菜单，列出“排除这篇笔记”“排除目录：40-问题解决方案（第 1 级）”“编辑过滤规则”；点击目录后规则加入 `_quickExcludedPaths`，菜单保持打开且按钮变为“恢复目录”，过滤器按钮进入激活态。
- 搜索选项面板已无“多级排除”入口；Tag 搜索/Tags 视图仍保留。完整过滤器的多级排除目标不受影响。
- 60 个测试文件、311 项测试、1900 个断言通过；类型检查、两组零警告 lint、92 个源码模块检查与构建通过。
- 提交 `716d19d`，tag 与 Release 均为 `2.0.9`；三个发布资产与本地构建 SHA-256 一致，Check 与 Release 工作流通过。部署到 AstroScope 并重载，版本 2.0.9、`_loaded=true`。

## 2.0.8 — 并发补盲、内存保护与发布验证

- 日期：2026-11-28。恢复三个并发分支，保留中断前的修复和证据；本轮未重启压力测试或个人 Obsidian。
- 新复现并修复：标签/元素扫描无驻留预算、超长元素源码摘要、Unicode 高亮偏移、历史坐标未校验、清理结果提示范围漂移、目录建议/图标选择器释放遗漏、异步初始化与回填在卸载后继续运行、延迟菜单重开、断连提示、最近类型重复、SVG 图标长按失效。
- 255 项测试、1530 条断言、53 文件通过；88/88 可执行源码模块纳入 LCOV，行77.01%、函数67.53%，不宣称行为100%。详见 COVERAGE.md。
- 冻结依赖安装、类型检查、两套零警告 lint、91 源模块检查、构建、版本一致性、diff检查通过。组合 check 超过6秒时分开执行相同各项，保留每项通过证据。
- 发布提交 b7cc906，tag/Release 均为 2.0.8；Check 与 Release 工作流全部通过，三个下载资产 SHA-256 与本地构建一致。本次未部署或重载个人库。
- 独立审查未发现发布阻断；真实 Obsidian MarkdownRenderer 子组件生命周期、真机触控及未穷举组合仍为缺口。
- modern-web-guidance 检索高亮与异步生命周期；高亮保留 TreeWalker/textContent 的安全文本节点处理及 mark 回退，不修改渲染标记结构。

## 未发布 — 排序截断与初次读取恢复

- 本轮不重复内存并发/预算、增量取消和跨换行定位，新增失败回归确认内容先按相关度截断会漏掉名称/时间排序的首项，以及初次正文读取失败未加入重试队列。
- vault/global 内容查询按当前排序选择有界结果；指定名称或时间排序时不使用已按相关度截断的索引子集。共用比较器覆盖名称、修改和创建时间的六种方向，保留原始输入顺序作为平局规则。
- 初建正文或元数据暂时失败均加入可重试队列，正常增量刷新可补回正文和别名；不存在或已取消的目标不加入重试。
- 新增 3 项回归，覆盖 vault/global 六种排序、索引就绪/回退两条路径和初建正文/元数据读取恢复。186 项测试、1050 个断言通过；类型、两套 lint 和构建通过。无压力测试、无个人库改动、无发布部署。
- modern-web-guidance 已检索排序/候选排名，无直接对应纯数据筛选与宿主读取重试的专用指南。

## 未发布 — 内存保护新增逻辑回归修复

- 仅运行轻量合成用例，不重新启动压力测试、隔离宿主或个人 Obsidian；大规模语料仍保持删除状态。
- 新增 5 个回归，修复前分别复现：索引初建同时读取 12 个模拟大文件；降级后旧任务读取失败继续调度；关闭正文索引仍读正文/错误触发预算；跨换行定位先展开 12000 个候选；大附件被当作超预算正文使索引退化。
- 初建按已知文件大小组成约 8MiB 批次，大文件或大小未知文件最多 2 个，保留已知小文件批次吞吐；单个超过 32MiB 的 Markdown 输入提前退化。增量任务每次调度前检查构建令牌和状态。
- 初建/增量共用正文资格判定；关闭正文索引和非 Markdown 附件均跳过全文读取，但继续索引名称及缓存元数据。跨换行候选改为惰性迭代，零距离且上下文完全匹配时停止定位。
- 183 项测试、1020 个断言通过；类型检查、两套零警告 lint、构建及源码检查通过。合成文件只声明大小，不实际再生成大文件；原有初建/增量竞态及搜索回归继续通过。
- 按 break-up-long-tasks 指南，协作让步不等于取消；保留独立的令牌/状态检查，未以 scheduler.yield 代替取消语义。
- 保持 2.0.7 版本与前轮未提交改动，本轮没有提交、发布或部署。

## 未发布 — 2.0.7 移动内容搜索内存修复

- 按用户要求以最多 16 个逻辑 CPU、进程组 2GiB、禁用 swap 验证独立随机 Markdown；大组由 10 万调整为 6 万，后按用户要求停止并删除大组语料，保留报告与 300 文件组。所有压力实例已停止，个人库未动。
- 基线 300 文件索引与 6 万文件扫描/索引均出现实际 OOM；修复过程中 6 万篇完整扫描完成，索引超预算安全退化。宿主在加载大组时自身 V8 堆耗尽，未计为通过。详情与统计口径见 STRESS_TESTING.md。
- 修复惰性枚举、2 路读取、200 篇结果保护及提示、脱离大原文的有限摘要、初建/增量索引预算和协作让步。关闭原结果限制仍有内存保护上限，不能静默视为全量输出。
- 178 项测试、1008 个断言、类型、两套零警告 lint、构建通过；本轮不更改 2.0.7 版本，不发布或部署。
- modern-web-guidance 使用 performance 与 break-up-long-tasks，采用时间片与 scheduler.yield 的 Safari 计时器回退。

## 2.0.7 — 输入框焦点切换

- 面板打开且输入框仍聚焦时，点击输入框：面板 `display:none`、`_vaultPanelOpen=false`，结果下拉恢复为 history 空闲视图，输入框保持焦点。
- 输入框新获得焦点时同样先收起搜索选项面板与模式菜单；面板按钮点击仍正常。
- 32 个测试文件、171 项测试、991 个断言通过；类型检查、两组零警告 lint、90 个源码模块检查与构建通过。
- 提交 `a3f945b`，tag 与 Release 均为 `2.0.7`；发布资产与本地构建 SHA-256 一致，Check 与 Release 工作流通过。部署到 AstroScope 并重载，版本 2.0.7、`_loaded=true`。

## 2.0.6 — 内容匹配序号

- 内容/标签摘要的每个命中块在“第 n 行”左侧新增序号徽标；实测 18×18 强调色圆形、11px 粗体数字，按文件分组从 1 递增。
- Markdown 元素结果（标题、Callout 等）不显示该序号；原有行号定位与点击行为不变。
- 32 个测试文件、171 项测试、991 个断言通过；类型检查、两组零警告 lint、90 个源码模块检查与构建通过。
- 提交 `b9a3582`，tag 与 Release 均为 `2.0.6`；三个发布资产与本地构建 SHA-256 一致，Check 与 Release 工作流通过。部署到 AstroScope 并重载，版本 2.0.6、`_loaded=true`。

## 2.0.5 — 2026-11-27 发布检查

- 合并第三至第七轮独立扫描中已验证的修复；manifest/package/versions 均更新为 2.0.5，最低 Obsidian 版本不变。
- frozen-lockfile 安装无依赖变化；171 项测试、991 个断言、类型检查、两套零警告 lint、90 个源码模块与 manifest 检查、构建及 2.0.5 版本检查通过。
- 本地组合 check 在 6 秒上限处停止，类型检查和普通 lint 已完成，剩余 review 与源码检查单独通过；CI 发布门禁将执行完整组合检查。
- 独立测试实例已加载 2.0.5，延迟旧挂载失败后最新组件存活、未 disposed，未产生错误报告。此前真实书签跳转、分页清理及 Reading/Live Preview 双实例验证见下方扫描记录。
- 发布仅包含 main.js、manifest.json、styles.css；不包含个人设置、历史和测试库数据。
- 发布提交 d743bb6，tag/Release 标题均为 2.0.5；main/tag 的 Check 与 Release 均成功。发布工作流完整 check、171 项测试、构建及版本检查全部通过。
- GitHub 三个发布附件与本地构建 SHA-256 一致，已部署到 AstroScope，经官方 CLI 定向卸载/加载后 version=2.0.5、loaded=true，三条插件命令正常注册。BPM 托管状态保持不变（核心 enabled 集合仍不含该插件）。
- 部署前备份位于插件目录 .deploy-backups/2.0.5-2026-11-27T09-45-11.013Z/。部署后发布产物哈希一致，data.json 与原 32 个历史文件 SHA-256 全部不变；未执行个人库开发测试或宿主重启。

## 2.0.5 扫描阶段 — 2026-11-27 第七轮独立缺陷扫描

- 本轮新增范围为组件异步挂载所有权，不重复前六轮匹配、索引、记录、书签、文件处理或长按提示缺陷。沿用原组件类与 mount 调用链，新增任务身份与统一当前记录检查，没有新增产品类或 UI 布局。
- 修复前独立 Obsidian 复现：同容器第二次挂载成功后，第一次延迟 render 拒绝，导致最新组件被卸载。修复后最新组件仍在 components 映射中且未 disposed，未报告已取消任务的错误。
- 独立子进程运行真实 main.ts 的 5 项生命周期回归，隔离 SDK 与 SearchBar 界面替身：旧失败、新挂载标记归属、关闭后停止应用会话、会话恢复中被替换后不再注册监听、当前挂载失败正常清理和报错。前三项修复前失败，修复后全部通过。
- 独立 Obsidian 1.15.1、端口 19223：QA-seven-embed.md 中两处真实 fenced 搜索块，在 Reading 和 Live Preview 各验证 2 个可见实例；刷新后均保留 needle，旧实例 disposed=true，最终 pending mounts=0；随后切换到 Target.md。
- 宿主同时缓存隐藏编辑器与可见阅读视图，所以 DOM 可出现 4 个已挂载块、仅 2 个可见；每块只有一个根节点。这不是重复 UI。多实例验证按当前可见视图计数，保留隐藏视图的宿主生命周期。
- 171 项测试、991 个 Bun 断言通过；类型检查、两套零警告 lint、90 个源码模块与 manifest 检查、构建及 git diff --check 通过。命令均遵守 6 秒上限。
- 主测试进程覆盖率仍为已加载 61/90 个源码文件、行 81.72%、函数 77.37%；新生命周期子进程未合并覆盖率，不能虚报 main.ts 行覆盖提升。详情见 COVERAGE.md。
- modern-web-guidance 已检索取消异步初始化及组件生命周期；未找到对应 Obsidian 宿主挂载契约的专用指南，使用现有 Component 生命周期和任务身份保护。
- 前轮改动保留，扫描阶段版本为 2.0.4，未执行提交、发布或个人库部署；修复归入 2.0.5。

## 2.0.5 扫描阶段 — 2026-11-27 第六轮独立缺陷扫描

- 本轮新增缺陷范围为书签目标与持久化、原生异步打开错误；不重复前五轮。检查了查询拆分与标签/属性组合，未把未确认的兼容性疑点计作修复。
- 根据隔离 Obsidian 实际 openBookmark/openBookmarkInLeaf 实现确认：文件书签使用 subpath，图谱书签使用 options，openBookmark 返回 Promise。修复前回归确认文件书签被当作普通文件打开，持久化解析也丢弃这些字段。
- 新增 4 项回归，覆盖标题/块及图谱目标往返、原生书签分发、可选接口缺失时位置回退和异步失败捕获。166 项测试、986 个断言通过；类型检查、两套零警告 lint、90 个源码模块与 manifest 检查、构建及 git diff --check 通过。命令均遵守 6 秒上限。
- 独立 Obsidian 1.15.1：QA-six-bookmarks.md 标题定位在零基第 15 行，块定位在第 17 行；标题书签从独立 history-sixth-qa 历史目录读取后，仍交给原生书签处理并保留 subpath。
- 图谱记录通过磁盘保存/读取及历史重放，search、showAttachments=false、localJumps=2 均原样传给原生入口；本用例拦截图谱入口以检查参数，未把图谱渲染记为通过。标题与块实际执行原生打开。测试后恢复原历史存储和书签方法，未写个人库。
- modern-web-guidance 已检索 parse search query / tokenize text input，未找到专门对应纯文本查询或宿主书签契约的指南；本轮无 UI 布局变更。
- 覆盖率更新为已加载 61/90 个源码文件，行 81.72%、函数 77.37%；统计口径及缺口见 COVERAGE.md，不代表全插件覆盖。
- 前轮修改保留，扫描阶段版本为 2.0.4，未执行提交、发布或个人库部署；修复归入 2.0.5。

## 2.0.5 扫描阶段 — 2026-11-27 第五轮独立缺陷扫描

- 新增范围为文件处理回退与触控提示生命周期；不重复前四轮已修复缺陷。预设规则组合和组件相关路径也已阅读，本轮未将未复现的疑点列为缺陷。
- 修复前两项文件处理用例均失败：可选注册表缺失将内置格式交给外部应用；指定外部处理但不可用时静默内部打开。修复后覆盖 Markdown/PDF/Canvas/PNG 原生回退及明确的失败报告。
- 独立 Obsidian 1.15.1 的合成触屏操作复现：长按出现 1 个提示，touchcancel 后仍剩 1 个；修复后为 0。新增单元回归同时覆盖解绑清理和其他按钮提示的归属保护。不是移动端真机验证。
- 同一隔离实例临时屏蔽插件所见的可选注册表，Target.md 仍由真实 Markdown 视图打开，外部打开次数为 0；外部接口不可用时收到失败报告。已恢复宿主引用及设置，未启动外部应用。
- 162 项测试、978 个断言通过；类型检查、两套零警告 lint、90 个源码模块与 manifest 检查、构建及 git diff --check 通过。所有命令遵守 6 秒上限。
- 覆盖率测量：轮前已加载 58/90 个源码文件，行 81.74%、函数 78.81%；轮后 61/90，行 81.32%、函数 77.41%。新增 UI 文件扩大了统计范围；未加载文件未计入 Bun All files，不是全插件覆盖率。完整说明见 COVERAGE.md。
- modern-web-guidance 已搜索事件解绑并完整阅读 js 指南；本轮采用现有生命周期接口修复提示归属，不新增指南中的克隆、URL 或取消信号 API。
- 前两轮未提交改动保留，扫描阶段版本为 2.0.4，未执行提交、发布或个人库部署；修复归入 2.0.5。

## 2.0.5 扫描阶段 — 2026-11-27 第四轮独立缺陷扫描

- 本轮聚焦记录分页清理与删除身份，不重复前三轮索引、单字符、快捷键、设置滚动、历史换行定位、Markdown 链接语法、结构化属性或 Web 地址模板。
- 修复前用例复现：历史当前页按钮传入全量记录、清空整日或全部日期；最近打开单日清理误删其他页和过滤隐藏项。新增回归同时验证相同时间戳的独立条目、并发新增、目标重新打开及写入失败后的恢复。
- 158 项测试、957 个断言通过；类型检查、两套零警告 lint、90 个源码模块与 manifest 检查、构建、git diff --check 通过。所有命令遵守 6 秒超时。
- 独立 Obsidian 1.15.1，Vault 独立临时测试 Vault：真实按钮验证历史第二页清理、跨日期一页清理及同时间戳单条删除；其余页、隐藏 Web 记录和其他日期均保留。历史样例写入独立 history-fourth-qa 目录。
- 同一隔离实例最近打开使用独立 primecore-search-fourthqa 数据目录：第二页仅删除 QA-link-audit.md，保留第一页的 Elements.md、Target.md 和类型过滤隐藏的 Canvas；测试后恢复原记录存储与运行选项。未写个人库。
- modern-web-guidance 已检索并完整阅读 capture-location-agnostic-data；本轮未改变日历日期模型或日期运算，未引入 Temporal 或相关依赖。
- 前一轮未提交修复完整保留。扫描阶段版本为 2.0.4，未执行提交、发布或个人库部署；修复归入 2.0.5。

## 2.0.5 扫描阶段 — 2026-11-27 第三轮独立缺陷扫描

- 本轮新增范围为链接语法、结构化属性和 Web URL 模板，不重复前两轮索引竞态、单字符、快捷键表格、设置滚动和历史多行定位。
- 新增 5 项回归测试，修复前全部失败；覆盖嵌套标签、标题/尖括号目标、引用标签规范化及首定义优先、属性对象数组和多个查询占位符。语法依据：https://spec.commonmark.org/0.31.2/#links 。
- 154 项测试、946 个断言通过；类型检查、两套零警告 lint、90 个源码模块与 manifest 检查、构建通过。所有命令遵守 6 秒超时。
- 独立 Obsidian 1.15.1 测试库 独立临时测试 Vault：重载成功，实际 YAML 对象数组命中；四种链接均返回完整原始范围与正确跳转目标；Web 动作生成地址与历史地址一致，全部占位符被编码替换。Web 打开函数已替身拦截，未访问外部搜索页。样例 QA-link-audit.md 保留供体验。
- modern-web-guidance 已检索文本与 Markdown 链接解析，未返回适用指南；本轮不修改 UI 布局。
- 扫描阶段源码版本为 2.0.4，修复归入 2.0.5。

## 2.0.4 — 2026-11-27 发布前独立缺陷扫描

- 本轮新增扫描聚焦索引增量生命周期与历史多行定位，不重复上轮单字符、快捷键表格和设置滚动的用例。
- 新增 6 个索引回归用例，修复前全部失败：旧读取覆盖新修改、增量读取中删除后复活、初次构建中删除失效、失败增量丢失重试、文件夹改名/删除未更新子文件，以及卸载后延迟任务重建索引。修复后全部通过。
- 新增多行历史目标回归，修复前无法从 CRLF 片段定位到 LF 编辑器文本；现在 LF/CRLF/CR 相互定位均保留原文范围。
- 独立 Obsidian 1.15.1、2.0.4 构建实测：文件夹改名后结果仅含新路径，删除后结果为 0；CRLF Callout 跳转后选中完整三行 LF 片段。
- 149 项测试、928 个断言通过；类型检查、两套零警告 lint、90 个源码模块与 manifest 检查、构建及 2.0.4 版本一致性检查通过。
- 本地组合 check 遵守 6 秒命令上限，超时后已拆分通过全部子检查；发布流水线会执行完整 check 作为发布门禁。
- 旧测试实例继续保留供体验；个人库只在正式发布后接收发布产物及 CLI 定向重载。
- 发布提交为 eb02e8d，tag 与 GitHub Release 标题均为 2.0.4；main/tag 的 Check 和 Release 工作流全部成功，CI 内完整 bun run check、149 项测试、构建及版本检查均通过。
- 三个 GitHub 发布附件与本地构建 SHA-256 一致；已部署发布附件到 AstroScope 并经 CLI 定向重载，运行期 version=2.0.4、loaded=true，三条插件命令正常注册。
- AstroScope 使用 BPM 托管，核心 enabled 集合中不含该插件；标准 plugin:reload 因此拒绝。通过 CLI eval 定向 unloadPlugin/loadPlugin 完成重载，未改变 BPM 托管状态，也未重启宿主。
- 备份位于插件目录 .deploy-backups/2.0.4-2026-11-27T09-05-08.222Z/。部署前后既有设置逐项一致，仅新增 searchShortcuts；原 32 个历史文件 SHA-256 保持一致。
- 运行期 manifest 缓存需要合并更新，保留宿主的 dir 字段；直接用磁盘 JSON 替换整个缓存会丢失加载路径，已在隔离实例中验证并修正部署流程。



## 2.0.0 — 2026-11-27 页码输入、记录视图保持与过滤器单行

- 当前页码改为正方形 `input:number`：桌面实测 24×24，390px 窄屏 28×28；输入页码后按回车或失焦跳转，超出范围收敛到首/末页。搜索历史（5 页）与结果分组（2 页）均验证页码变化后条目内容随之切换。
- 空闲记录视图在输入框聚焦且查询为空时保持显示；宽度与断点变化只重新锚定，不再关闭。强制移除结果层后点击输入框会调用自愈重建，新组件重新显示记录视图并恢复焦点。
- 插件设置保存、模型表格重建和宿主重新渲染设置页时保留 `.vertical-tab-content` 滚动位置；修复 `_dateInput` 已移除导致的类型检查失败。
- 过滤器快捷排除目标改为单行：390px 浮动搜索下路径 72px 截断、按钮 120px，同为一行且无横向溢出；完整路径通过 `title` 提示。点击目标可切换排除状态并保持过滤器视图。
- 126 项自动测试、809 个断言通过；类型检查、两组零警告 lint、85 个源码模块检查及构建通过。功能验证在独立测试 Vault 与端口 19223 完成；个人库只用于最终部署与冒烟检查，临时改动的设置项已还原。
- 提交 `1e26010`，tag 与 Release 均为 `2.0.0`；GitHub Release 的 main.js、manifest.json、styles.css 与本地构建 SHA-256 一致，Check 与 Release 工作流均通过。
- 部署到 AstroScope：备份在本插件目录 `.deploy-backups/`；重载后 manifest 为 2.0.0、`_loaded=true`，最近打开与开发者日志设置保持原值，五个搜索引擎名称未被测试残留；浮动搜索冒烟检查正常。

## 2.0.1 — 2026-11-27 过滤器/排序返回恢复原结果

- 过滤器与排序视图打开时记录当前查询词、分组快照和滚动位置。点击返回、按 Escape 或点工具视图自己的返回按钮时恢复原分组，不再重新进入空闲记录/搜索历史视图；输入框被清空时也会补回原查询词。
- 应用筛选、排序、清除临时过滤等实际修改仍调用 `_doSearch` 重新查询，避免显示已过期的结果。
- 独立测试 Vault 与浮动搜索验证：清空输入后从过滤器返回仍显示 Elements、Target 两组原结果；排序返回同样恢复；应用“排除当前文件”后过滤器保持激活并重跑查询。
- 126 项测试、809 个断言、类型检查、两组零警告 lint、85 个源码模块检查与构建通过。
- 提交 `03ea4ca`，tag 与 Release 均为 `2.0.1`；发布资产与本地构建 SHA-256 一致，Check 与 Release 工作流通过。部署到 AstroScope 并重载，版本 2.0.1、`_loaded=true`，设置保持不变。

## 2.0.2 — 2026-11-27 筛选栏静态说明

- Markdown 元素筛选栏与最近打开类型筛选栏改为与“后缀过滤”相同的卡片：`margin:6px 10px`、1px 边框、6px 圆角、强调色 7% 混合背景；卡片内左侧为静态 `list-filter` 图标＋“元素筛选”/“类型筛选”，无折叠箭头或收缩行为。
- 说明元素只读，不参与点击；卡片宽 720.8px，说明图标左缘 376.6px，与顶栏“最近打开”时钟图标 376.8px 对齐。说明、“最近打开”、类型筛选三处字号统一为 `var(--font-small)`，实测均为 13.995px；600px 以下整组说明隐藏，700px 窗口下卡片宽 310px、说明为 `display:none`，只保留紧凑选择器与“按文档”。
- 筛选按钮缩为 26×26、图标 12px；最近打开类型按钮改为相同圆角方块（5px），选中时强调色边框与 8% 强调色背景，实测按钮 26×26、图标 12×12。
- 元素筛选栏移除全部 8 条分组竖线，间距 4px；全选按钮实测背景为强调色 8% 混合、边框与图标为强调色，不再是实心强调色填充；组图标与类型筛选方块一致。
- 元素分组菜单：展开后点击分组图标，菜单 `hidden` 从 false 变为 true，组按钮 `aria-pressed` 同时由 false 变 true；反复点击不残留浮层。
- 分组菜单切换：同一分组连续点击时保持该组菜单展开并切换整组；移到另一分组显示新菜单；点击表格/公式或全选关闭所有分组菜单。
- Markdown 结果内容增加 `markdown-preview-view` 上下文后，H2 实测字体为主题标题字体 FZHei-B01、字重 675；字号统一为 12px，与结果正文一致；标题行内 `vertical-align:middle`，与 H2 徽标/行号中心偏差 0.5px。表格与公式增加横向滚动。
- Callout 实测：内边距 6×9、标题字重 600、标题字号 12px、图标 14×14、内容区 padding 0。其余元素沿用原生渲染。
- 元素筛选共 9 个按钮（全选＋6 个多选分类＋表格、公式两个单元素分类）；点击“表格”直接切换 `aria-pressed` 为 true，不创建浮动菜单；“公式”同样直接切换。
- 未闭合注释修复：`> %%` 不再开启跨行注释；`markdownElements('> %% …\n## 标题')` 返回标题/无序列表/引用且无 comment，行首未闭合 `%%` 仍按注释处理。
- 元素定位改为字面搜索：含 `a+b [c] (d) \^ $e$`、换行与 `> flowchart` 的大段片段可正确返回原偏移，不再抛 Invalid regular expression。
- 129 项测试、818 个断言通过。
- 提交 `fd553b7`，tag 与 Release 均为 `2.0.2`；三个发布资产与本地构建 SHA-256 一致，Check 与 Release 工作流通过。部署到 AstroScope 并重载，版本 2.0.2、`_loaded=true`，既有元素筛选与设置保留。
- 列表分组菜单选项实测为“有序列表／无序列表／任务”；解析测试验证无序 1、有序 2、任务 1，前缀 `有序列表:`/`无序列表:` 正常识别；旧设置 `list` 迁移为两者。
- 127 项测试、814 个断言通过。
- 说明标签右侧增加 12px 内边距，标签文字到首个按钮实测 14px；元素与最近打开两栏共用同一规则。
- 添加文件类型弹窗设置 `z-index:1000002`，实测位于结果下拉之上并完整居中显示；文件处理方式与按日期清理弹窗共用 `raiseModalAboveLayers()`。
- 修复单字符拉丁查询：输入 `n` 时索引前缀最短长度为 2，原路径返回空；现回退 fuzzy 扫描，实测 Vault 文件 1、非 Markdown 文件 6（exclidraw/canvas/svg/json/csv/txt）。非 Markdown 分类下显示 3 条当前页结果，后缀过滤保持“已选 6/7”。
- 顶栏默认视图：首个类别（文件）带图钉；把“标签”拖到首位后图钉移到标签、文件失去图钉；菜单首行同步显示图钉。查询 `exclidraw` 时标签无结果，自动跳到“非 Markdown”，图钉仍标记默认的标签。
- 图钉只在空闲记录视图显示：最近打开视图 1 个图钉、搜索 `needle` 后结果视图 0 个。菜单顺序为图钉 → 勾选 → 拖动手柄：图钉 200.4–216.4px，勾选紧随其后，手柄 252.4px 起。搜索类别栏左侧“设置搜索类别”说明图标 x≈32.5px，与下方“类型筛选”说明 x≈32.0px 对齐，标签右侧到首个类别 14px；悬停气泡文本为“拖动调整搜索类别顺序，第一个是默认值；点击开启关闭”。
- 记录视图顶栏的“记录设置”说明已移除；搜索框旁“搜索选项”按钮恢复图标＋标签，实测宽 91px、标签 `display:flex`。桌面悬停首个类别时右侧标签显示；首个类别常显“文件”＋图钉，结果视图当前类别常显“文件”与计数 2。
- “设置搜索类别”说明增加 `pointer-events:auto` 后可真实悬停触发气泡，文本为“拖动调整搜索类别顺序，第一个是默认值；点击开启关闭”，气泡左缘与说明对齐（x≈26.5）。模拟 `is-mobile` 时“搜索选项”按钮宽 40px、标签 `display:none`。
- 查询词 `n` 与空闲视图竞态：有词时立即设置结果下拉 `display:none`，随后结果出现；强制调用 `_showRecentFiles`/`_showHistory` 被空查询守卫拦截，结果 DOM 未被替换。
- 筛选方块图标居中：按钮中心 174.979px、图标中心 174.975px，偏差 0.004px（修复前 1.69px）。
- 126 项测试、809 个断言、类型检查、两组零警告 lint、86 个源码模块检查与构建通过。

## 2.0.5 扫描阶段 — 2026-11-27 窄屏双列元素菜单与最近打开类型顶栏

- 600px 以下元素筛选改为双列菜单，桌面与窄屏入口互斥。“全部”右侧按目录顺序列出 18 种元素，浏览分类不写设置；分类 checkbox 独立控制整组，包含全选／全不选与半选，右侧逐项选择同步左侧状态。整组选择不影响其它分类。
- 独立体验库原生验证：390px 下菜单宽 360px，320px 下宽 304px 且左右留白；分类切换高度保持约 406.4px，多选前 230ms 内容不变，2 秒后刷新时菜单与筛选根节点保持。全选／全不选、保存失败恢复及焦点保持通过。
- 左右方向键切换两列；上下／Home／End 跳过隐藏元素，分类 checkbox 可参与键盘遍历。修复原生 popover 关闭时自动还原到搜索输入、从而切回历史的问题：关闭前先将焦点移出弹层。Escape 关闭菜单且保留搜索结果。
- 最近打开窄屏显示五个常用类型图标，下拉仅含其它、自定义后缀及添加入口。320px 下图标和菜单同排，桌面原有图标栏保留。实际选择其它和 EXCLIDRAW 后列表按类型更新，菜单保持打开；常用图标点击保留焦点，存储失败后状态回滚。
- 320px 下“临时生效设定”标签恢复完整显示，文字宽约 66px；有搜索词时仍隐藏该开关。桌面与窄屏筛选入口无重复。
- 126 项测试、809 个断言，类型检查、两组零警告 lint、85 个源码模块检查及构建通过。预览：element-two-column-mobile.png、recent-compact-types.png、temporary-label-mobile.png（docs/previews/）。这些是桌面窄屏验证，未声称完成真机触屏测试；个人库未部署，本次仍未提交或发布。独立体验实例与样例按用户要求保留。

## 2.0.5 扫描阶段 — 2026-11-27 元素显示模式、附件后缀标签与界面统一

- 全选与七类图标共用尺寸、边框和对齐规则；独立 Vault 测得全部为 30×30px 且顶部一致。元素模式菜单区分当前显示与默认设置：按文档／针对元素切换不写默认值，右侧圆按钮写入默认且不关闭菜单，失败状态保留且重试成功。
- 针对元素模式在分页前展平命中，不改变原始文档组或导航偏移；来源放下方，元素类型、行号、富文本和独立链接操作保留。合成两篇笔记共 8 个元素，每页 3 项时为 3 页；翻页、源位置跳转、返回文档模式及页面会话接续通过。
- 来源菜单图标与文字左对齐，排序手柄在右；窄屏菜单图标相对左边距均为 13.8px。搜索设置四项控件右边缘一致，字号均为 13px；多级排除复用功能行的左图标与右箭头，点击仍打开统一过滤器。
- 附件后缀标签一次添加多个、大小写归一化并去重，重复添加不重新选中已关闭标签。普通点击只切换选中，选中后缀取并集；全部关闭保留过滤入口，显式删除模式才移除。临时修改不写永久值，关闭转存；注入保存失败保持临时状态，恢复后可重试。设置页复用同一编辑器；设置刷新保留临时草稿，关闭设置释放编辑器。
- 独立测试中验证 TXT／SVG／Canvas 三种后缀取并集、关闭单种、全部关闭、删除、临时隔离与转存失败重试；关闭索引后回退扫描同样遵循选择。标签节点原位更新，键盘焦点保留。仅标签候选为空代表不限类型，有候选但全部未选中代表无附件。
- 修复原索引只收录 basename 导致 canvas 无法命中 .canvas 后缀的问题。完整构建、大小写、带点和完整文件名、新增及改名的增量索引通过。类型／路径谓词在候选截断前执行，100 篇同词笔记不会挤掉被筛选的附件。
- 后缀区使用原生 details／summary，默认收起；浅强调色背景、四边统一 1px CSS 边框。计数和两个开关都在首行；320px 时缩略标题文字，计数与两开关仍可见同排。实测四个中心纵坐标一致，四边计算宽度相同（应用缩放后为 0.8px）。点击开关及文字标签不会展开／收起区块。
- 添加框与胶囊同排，支持时用 field-sizing:content 并设上下限，旧引擎回退固定紧凑尺寸。输入框实测约 124px，可用文字宽 106px，placeholder 约 91.8px，完整可见。320px 展开布局不越界；桌面模拟不等于手机真机验证。
- 126 项回归、809 个断言通过；类型检查、两组零警告 lint、85 个源码模块检查及构建通过，所有命令限制 6 秒。预览保存在 docs/previews/suffix-filter-*.png、element-first-results.png、source-menu-aligned.png、options-unified.png。
- 按用户要求保留独立体验实例，并加入 SVG、Canvas、TXT、CSV、JSON、未知 .exclidraw 六个合成附件，补入测试“最近打开”。个人 AstroScope 未安装此批构建，也未提交、发布或调整版本号。

## 2.0.5 扫描阶段 — 2026-11-27 搜索渲染、分组筛选与多端布局

- 内链／外链合入元素结果；相对、平衡括号和引用式链接、代码语言、整块 Callout、HTML 注释隔离均有回归覆盖。内容／属性／元素支持真实标签约束，标签可分组列关联文档，Web 语法补全仅在对应来源显示。
- 内容与元素使用原生 MarkdownRenderer；当前页按需创建，解析并发不超过 2，片段限制 8000 字符；切换查询会卸载旧渲染组件。行元素保持同行，围栏代码／Callout／表格独占下一行；脚注只显示正文。任务复选框不再侵入行号胶囊。
- 七类元素图标的悬停菜单支持整组与逐项多选；全选按钮采用强调色背景。实测 230ms 时未显示长按菜单，330ms 时已显示；长按后的合成点击不额外切换整组。滚动取消提示。2 秒防抖前内容不变，之后更新且菜单与筛选栏 DOM 保持不变。
- 桌面原生拖放实际改变并保存种类顺序；修复 mousedown 阻断、宿主拖放干扰及悬停文字挤动目标的问题。固定开启的文件类别也可拖动，点击不会误跳为空结果。
- 最近打开的类型过滤使用共享多选状态，菜单内选择不关闭；局部刷新完整替换列表，不保留旧 Markdown 条目。已验证自定义后缀、处理注册表、手动系统关联、停用提示和设置重新开启；外部打开在合成测试中拦截，未启动外部应用。
- 桌面图标栏与窄屏下拉严格互斥；临时开关只在空查询显示，即使保留关键词查看历史也不显示。原生主题滚动条恢复细滑块并移除箭头。设置下拉最小宽度保留完整文案：桌面历史策略为 104px，文本可用 62.4px > 最长选项 52px；390px 设置容器下控件与下拉均为 358px。
- 390×844 窄屏：记录类型与“显示所有”中心在同一行，日期单独一行并居中；1024×1366 竖向宽屏下三项同排，依据组件宽度而非单一横竖屏判断。结果浮层在视口内，搜索输入单行，分页数字框 48×30px、确认按钮 30×30px。
- 独立空 Vault / Obsidian 1.15.1 验证浮动、页面与真实双代码块：阅读及 Live Preview 各有两条可见且独立的搜索栏；切换后导航与渲染正常，关闭测试叶片释放其组件。页面验证内容富文本、仅标签查询预览、旧渲染释放。设置弹出窗口中的七组菜单关闭后释放 owner，无新增残留。
- 历史／最近打开的延迟刷新不会覆盖过滤器编辑器；统一过滤器支持临时与写入预设，保留草稿。返回结果重新执行当前查询，避免中途更改元素筛选后恢复陈旧结果。最近打开新增和改名在存储失败后回滚，后续重试可成功。
- 已通过 120 项回归、763 个断言；类型检查、两组零警告 lint、82 个源码模块检查和构建通过。每条命令限制 6 秒，组合检查拆成独立命令。空测试 profile 未开启 CLI，运行期检查使用独立端口的 chrome-devtools-mcp；个人库未修改。桌面窄屏和合成触摸事件不等同于真机触屏验证。
- 临时开关关闭语义按用户确认改为原子保存当前来源和元素选择。运行期验证永久模式直接写盘、临时修改不写盘、关闭转存、重开／插件重载后保留；模拟存储失败保持临时模式和草稿，恢复写入后重试成功。刷新无关全局设置不会丢失临时选择，普通实例同步永久值、其它临时实例保持隔离。
- 新增“默认展开内容”，初始开启并持久化；在搜索选项内开关即时影响匹配组，关闭选项面板仍保留结果；当前查询可手动覆盖，新查询恢复该默认值。原生应用内验证开启、关闭、手动展开、切换查询和磁盘保存。
- 空白复现根因：原生渲染隐藏摘要开头的 frontmatter，后面的标题仍触发非首元素的 40px 间距。摘要中的属性改为可见 YAML 代码，保持原文跳转偏移；限定摘要标题间距为 4px，首元素顶部为 0。原生应用实测 YAML 内命中可见、两个标题间距均为 4px；390px 视口的结果宽 366.4px，输入高 40px，无水平越界。预览：docs/previews/content-preview-fixed.png、content-mobile-fixed.png。
- 摘要截断改为跟踪所有代码围栏，保留正文后开始的围栏并避免重复闭合；引用链接定义也匹配围栏长度与纯闭合行，防止四反引号内的三反引号泄漏伪链接定义。
- 连续元素筛选保存失败后，菜单图标从真实配置恢复，而不是退回上一次未保存的乐观状态。测试库连续注入两次失败后，内存、磁盘均为仅标题，文本组和全选按钮均为 mixed；保存恢复后其它筛选、临时转存仍可正常执行。
- 复现并修复 Vault 来源菜单第二次刷新误加入 Web 项；更新前后种类列表保持一致。标签结果显示方式保存失败时恢复选择框与内存配置，恢复写入后可重试并显示文档列表；默认展开设置失败不改变原值。
- 本轮结束前卸载测试实例，确认 components=0、菜单=0、结果／提示浮层=0，随后结束并移除独立测试进程及临时 Vault。
- 此批仍为未发布源码，未提交、打 tag、发布或部署到个人库。

## 2026-11-26 — 1.8.2

- 持久来源开关覆盖全部来源，保存失败回滚并可重试；永久设置同步到其它普通实例，临时实例保持隔离。Markdown 筛选校验部分／空选择，筛选先于匹配条数上限执行。
- 独立合成 Vault 中确认来源切换同时写入内存和磁盘，原生 checkbox 临时切换不写全局；预设 star 图标切换与插件重载后保留。
- 实际点击 Markdown 筛选验证隐藏粗体、临时标题筛选、关闭临时恢复、全部关闭后的重新开启，以及重载后筛选保留。页面入口保留临时会话；两段真实代码块在阅读、实时预览与再次切换后均可搜索，无运行错误。
- 390px 搜索框单行、类别 rail overflow-x:auto；320px 长文件名与内容自动换行，无横向溢出。Markdown 续行位于图标和行号下方，点击换行后的命中仍打开原始目标并高亮。结果分类保留滚动位置，当前分类可见。
- 全局选项标签背景透明、上边框为 0，仅显示选中下边框；鼠标与 Home 键切换正确。键盘焦点使用加粗的底线，不显示上／左／右轮廓。
- 102 项测试、664 个断言通过；类型检查、两组零警告 lint、73 个源码模块检查及构建通过。组合 check 受 6 秒单命令限制，按组成命令分别执行并通过。
- 预览：docs/previews/mobile-single-row.png、docs/previews/mobile-wrapped-results.png。移动端为桌面模拟，未声称通过真实触屏测试。
- 发布与部署完成：GitHub Release 1.8.2 的三个附件与本地构建逐字节一致，CI 全部通过。AstroScope 经 CLI 定向刷新 manifest 并重载后为 1.8.2、loaded=true，BPM 管理状态保留。既有设置逐项未变，仅新增 markdownElementTypes 默认值；history/ 未覆盖。隔离实例卸载后 components=0、浮层=0。


## 2026-11-26 最近打开与链接结果

- “最近文档”改为“最近打开”：记录所有打开的文件（含 PDF、图片等非 Markdown）和在搜索栏执行的命令；每条左侧显示文件类型图标（Markdown 为 files，PDF 为 file-text，命令为 command），非 Markdown 文件名前复用 `primecore-file-type` 胶囊。快速切换导入项不再单列分组，统一按时间戳并入今天/昨天/日期时间线。
- 空闲切换按钮的图标改为 flex 项并对文字应用 `text-box: trim-both cap alphabetic`；运行期实测图标与文字中心差 0.006px。
- 内链与外链搜索改为返回链接本身：内链行显示链接文字（优先 displayText），次行注明来源笔记，去重按解析后的目标（忽略 `#` 子路径），点击调用 `openLinkText` 打开目标；外链行显示完整 URL，点击交给浏览器。两者分别保持“内链”“外链”结果分类。
- 90 项自动测试、623 个断言通过；类型检查、两组零警告 lint、70 个源码模块检查和构建通过。
- 独立空 Vault（Obsidian 1.15.1，运行时 Vault 绝对路径经 CDP 核对）验证：最近打开显示“今天/昨天”、文件/命令图标、PDF 胶囊与导入项合并；点击文件打开、点击命令执行 `app:go-back` 并置顶；内链分类 2 项且点击跳转到 `Notes/Target Note.md`，去重修复后为 1 项；外链分类 2 项，图标为 external-link，点击把 URL 交给 `openUrl`。未启动外部浏览器。
- 测试构建只部署到仓库内 `dist/runtime-tag-vault`，使用临时 profile 与端口 19371；未写入个人 AstroScope 库，未创建 Release。
- 用户授权后替换 AstroScope 的三个构建产物，备份在 `dist/deployment-backups/2026-11-26T18-06-20`；`data.json` 校验和不变，31 个历史文件保留。
- 原生 CLI 套接字 `/run/user/1000/.obsidian-cli.sock` 已从文件系统消失（Obsidian 进程仍持有监听 fd），`obsidian` 与 `obsidian-cli` 均无法连接；改由 CDP 调用渲染层 `window.handleCli`，走同一 CLI 处理器。`plugin:reload` 因 BPM 未登记原生 `enabledPlugins` 返回“not enabled”，改用 CLI `eval` 调用 `app.plugins.unloadPlugin/loadPlugin` 完成重载。
- 重载后 `_loaded` 为 true、版本 1.7.4；运行期切换文案为“最近打开”，图标/文字中心差 0.0047px，记录仍在。`recent-files.json` 仅被插件自身规范化并补记当前活动文件。
- 最近打开顶栏与搜索历史共用同一套日期导航、显示所有与清除按钮（`_mkRecordDateNav` / `_bindClearRecordBtn`）；默认单日视图，可用前后箭头或日期框切换，“显示所有”按天分组。记录全部在今天时日期框只读、显示时钟图标＋“仅今天”，“显示所有”默认勾选且 disabled。
- 新增纯函数 `recentDateView` 与回归测试；92 项测试、631 个断言通过。独立空 Vault 实测：多日数据默认只显示今天、切到昨天显示 2 条且无日期标题、显示所有显示 4 条并带今天/昨天/更早标题；清除当前日只删该日记录；仅今天时日期框 `readOnly`、min=max=今天、显示所有 checked+disabled、时钟＋仅今天可见；搜索历史视图在重构后仍可正常切换日期与显示所有。
- 用户再次授权后部署 18:20 构建，备份在 `dist/deployment-backups/2026-11-26T18-20-14`；`data.json` 校验和不变，31 个历史文件保留。CLI 仍走 `window.handleCli(['eval'])` + `unloadPlugin/loadPlugin`，重载后 `_loaded` 为 true。
- AstroScope 运行期核对：最近打开日期框只读、min=max=今天、显示所有 checked+disabled、时钟＋“仅今天”可见；`primecore-date-only-today` 两条新 CSS 规则已加载；`dev:errors` 无本次重载后的新错误。`recent-files.json` 由插件自身补记当前活动文件 `PrimeCore.md`。
- 最近打开条目背景发灰的原因：Obsidian 的 `button:not(.clickable-icon)` 以更高优先级写入 `background-color: var(--interactive-normal)`、`box-shadow: var(--input-shadow)` 和 `color: var(--text-color)`。基础规则提升为 `.primecore-results button.primecore-recent-file` 并显式覆盖三项；运行期实测未悬停背景为 `rgba(0, 0, 0, 0)`、阴影 `none`、文字色正常。
- 快速切换自动补录：`syncQuickSwitcher` 每个插件会话执行一次，只添加缺失路径，保留已有记录的时间戳；启动时先补录再把当前文件记为最新，最近打开视图打开时也会重试（宿主列表为空时不置标记）。纯函数/存储测试覆盖增量、禁用状态与第二次调用不重复。
- 新增 `defaultRecordView` 设置（最近打开/搜索历史）与记录视图右上角图钉按钮：无边框、无背景、仅图标，`title`/`aria-label` 显示“设为默认：…”或“当前默认：…”，`aria-pressed` 与强调色表示当前默认；结果视图隐藏该按钮。设置页新增“默认记录视图”，记录功能关闭时与保留天数/条数一同隐藏。
- 95 项测试、644 个断言通过。独立空 Vault 实测：图钉在最近打开/搜索历史均显示且背景透明、无阴影、无边框、无文字；点击把默认从最近打开切到搜索历史并持久化，重载插件后初始空闲视图为搜索历史；结果视图图钉隐藏；自动补录只新增缺失项、保留已有时间戳且第二次打开不重复。
- 用户授权后部署 18:34 构建，备份在 `dist/deployment-backups/2026-11-26T18-34-46`。`data.json` 新增 `defaultRecordView: "recent"`，其余设置值逐项核对不变；31 个历史文件保留。
- AstroScope 运行期核对：最近打开条目未悬停背景为 `rgba(0, 0, 0, 0)`、阴影 `none`；图钉显示“当前默认：最近打开”、`aria-pressed=true`、无边框/背景/文字；自动补录把快速切换中的 5 个缺失文件加入记录（`source: quick-switcher`），已有 `PrimeCore.md` 未重复；重载后空闲视图为最近打开；`dev:errors` 无本次重载后的新错误。
- 按用户要求把默认视图控件从顶栏移入记录类型下拉菜单：每个菜单项右侧追加单选圆按钮，非默认为空心 `circle`，默认为 `circle-dot` 且使用强调色；点击只改默认并即时刷新两个圆，不关闭菜单、不切换当前视图；最近打开关闭采集时对应圆禁用。顶栏图钉及旧 CSS 已移除。用户明确要求样式改动不做运行期验证，仅通过类型检查、两组 lint、70 个源码模块检查、95 项测试与构建后直接部署；备份在 `dist/deployment-backups/2026-11-26T18-40-22`，重载后 `_loaded` 为 true。
- 搜索结果次行路径改为 `text-align: start`；别名胶囊改为强调色填充、4px 圆角、600 字重与 1px 6px 内边距。运行期用临时 DOM 核对：胶囊背景解析为强调色、文字为黑色、圆角 4px，路径为 start。
- 设置页增加容器查询（`container-type: inline-size`，阈值 520px）：窄容器下 `.setting-item` 改为纵向排列，控件占满整行，下拉框宽度 100%。在设置弹窗中把视图宽度强制为 390px 核对：行方向变为 column，说明区与控件均为 358px，下拉框 358px 且显示“永久”；恢复宽度后回到单行。桌面 634px 下保持单行，下拉框 68px 正常显示。
- 用户授权部署 18:47 构建（备份 `dist/deployment-backups/2026-11-26T18-47-04`）并 CLI 重载，`_loaded` 为 true。CSS 与数据文件校验和已核对。

## 2026-11-26 无限保留、停记、日期清理与记录类型菜单

- 最近文档天数和条数分别允许 0，均为 0 时不限日期及保存条数，按文件去重并分页呈现；其他数字设置继续要求正数。现有设置值与默认值不变。
- 搜索历史策略新增“不记录”，拦截点击结果、显式提交、关闭搜索框及异步保存产生的新记录；既有记录仍可读取与手动清理。
- 两类设置下方增加清理入口，Obsidian Modal 中使用同一行的 input:date —— input:date，可选择最近文档、搜索历史或两者。按本地自然日包含首尾日期，校验空值、无效日期与倒序区间；取消不写入，提交期间防重复执行。
- 86 项自动测试、600 个断言通过，覆盖无限保留、配置校验、跨月/闰日及倒序日期、关闭采集后清理、边界时间、范围外数据保留、历史清理与并发写入、关闭历史采集，以及索引暂未就绪、关闭采集与排队写入交错时不丢旧记录。类型、两组 lint、68 个源码检查、构建和 diff 检查通过。
- 在独立空 Vault 的 Obsidian 1.15.1 上经 chrome-devtools-mcp 核对路径。实际 Modal 清理两类合成记录后仅剩范围外数据；无效范围被拒绝；取消不改文件。设置包含不记录及两个 min=0 控件。390px 窄屏日期框保持同一行且不越界。
- 用户指出菜单被遮挡后确认：宿主菜单默认 z-index 为 65，插件结果浮层为 9101。改为只识别并提升本次创建的 DOM 菜单，实测菜单 9102、结果 9101，两项均通过 elementFromPoint 可点击性检查并截图确认。没有全局修改其他菜单层级。
- 自定义记录类型菜单包含图标和当前勾选，点击切换正常；组件卸载时关闭菜单。27 条合成记录在连续两次重载后完整保留，页面每次仅渲染 8 条。预览保存到 docs/previews/record-menu.png 与 record-cleanup.png。
- 已按本轮授权部署 AstroScope 并经 CLI unloadPlugin/loadPlugin 重载，BPM 启用配置不变。现有设置逐项核对一致；未对真实记录执行日期清理。

## 2026-11-26 历史跳转按钮与新标签页入口样式

- 历史跳转目标采用强调色圆角描边、透明背景、12px 文字和左侧跳转图标；保留焦点提示与触屏命中区域。原生 SVG 图标作为装饰，不重复朗读。
- 新标签页入口加入宿主 empty-state-action-list，沿用原生 text-icon-button、mod-pill 与 empty-state-action 样式，移除独立按钮的外边距和固定高度。仍使用原生 button 保留键盘操作，仅重置必要的按钮默认外观。
- 独立空 Vault 核对路径后通过 chrome-devtools-mcp 验证：新入口与相邻无快捷键条目的宽度、34.5px 高度、8px/12px 内边距、26px 圆角、13px 字号与边框一致；重复刷新仅保留一个入口。历史目标长标题截断且不越界，点击仍打开精确目标。深色与浅色效果经检查，合成预览已保存。
- 类型、两组 lint、源码检查、构建与 diff 检查通过。随后部署到 AstroScope 并通过 CLI 重载，保留设置和历史。

## 2026-11-26 部署至 AstroScope

- 用户明确授权部署及 CLI 重载后，替换 primecore-search 的三个构建产物，并备份旧产物。现有设置值与历史文件经部署前后核对保持不变；新增功能默认关闭值由正常设置归一化写入。
- CLI 核对目标 Vault 后执行重载。BPM 管理的实例未列入原生 enabledPlugins，plugin:reload 因而拒绝；改由 CLI eval 调用 unloadPlugin/loadPlugin，保持原启用配置。
- 运行期 _loaded 为 true，新标签页入口及最近文档服务已加载，最近文档记录与 Markdown 元素搜索默认关闭。未重启应用或重新发布版本。

## 2026-11-26 历史目标、Markdown 元素、最近文档与独立附件分类

- 本次为未发布源码变更，构建标识仍为 1.7.4；没有安装到个人库或创建 Release。
- 79 项自动测试、565 个断言通过；类型检查、两组零警告 lint、66 个源码模块检查、构建和 diff 空白检查通过。新增回归覆盖目标按实际路径/位置去重、目标数据校验、失效文件拒绝跳转、命令/URL/书签调度、最近文档默认关闭/日期边界/上限/重命名、Markdown 结构范围与附件分类。
- 独立空 Vault、profile、调试端口运行 Obsidian 1.15.1，经 chrome-devtools-mcp 核对 Vault 绝对路径后执行。仅包含合成 Markdown、未知后缀附件及测试命令。
- 历史中的命令目标按钮执行一次；标签目标重新打开原笔记并选中 #sample；Markdown 任务定位至原始任务行。命令按 ID 恢复；外部 URL 与非文件书签验证调度，不实际启动外部浏览器。
- Markdown 分类命中标题、任务、引用、代码块和高亮并标明行号；heading:Radar 类型查询可检索。未知后缀附件独立出现在非 Markdown 分类，第一行显示 XYZ 标记。
- 最近文档默认关闭且不读取/写入记录；开启后捕获文件打开、今天/昨天分组、最近时间去重、跨插件重载保留、天数/条数裁剪、点击打开、切换搜索历史、文件重命名/删除均已验证。关闭后不再采集。注入无效 JSON 时插件仍可加载和搜索，并明确报告最近文档加载失败。
- 新标签页入口重复刷新不产生重复按钮，设置关闭后移除；卸载清除插件 DOM，重新启用后可重建。两个真实嵌入代码块在阅读和实时预览间切换后均能执行 Markdown 元素查询，已有页面与缓存实例均返回预期结果；空结果提示、新标签页入口及最终卸载清理均通过。
- 桌面深色预览与 390×844 窄屏浅色布局已检查；窄屏结果边界位于视口内。CDP 的 mobile 视口切换会重载此 Electron 页面，须等待插件重新加载后再读取运行期状态。Wayland 下截图超时，隔离实例改用 X11 软件渲染完成预览，不改主实例。
- 合成预览保存在 docs/previews。未执行手机/平板真机触摸、系统软键盘、第三方主题与外部浏览器的完整端到端测试。

## 2026-11-09 专项搜索默认 pin 与选项顶栏

- 八个专项来源共用同一契约与行模板；会话开关不写设置，pin 独立保存默认开启状态，高亮对应持久设置。沿用原有设置字段，无数据迁移。
- 临时空 vault 验证：改变会话开关不改变默认值；pin 更新内存及磁盘；新浮动搜索采用默认值，现有实例保留会话状态，多个实例的 pin 高亮同步。
- 注入保存失败后按钮恢复可用、默认值未变，恢复保存函数后可重试。自动测试覆盖全部八个来源的保存等待、会话隔离与失败恢复。
- 全局模式的仓库／互联网按钮移入顶栏左侧，删除原文字标题与独立切换行；按钮采用原生 button，支持方向键、Home/End 和触控。
- `app.emulateMobile(true)` 与临时窗口 390×844 下验证：顶栏无横向溢出，pin 触控区域 44×44，位于开关右侧；合成滚动事件未修改默认值。
- 72 项自动测试、512 个断言通过；类型检查、两组零警告 lint、源码检查及构建通过。真实触屏手势仍需真机验证。

## 2026-11-06 移动输入、触控提示与结果元信息

- 页面视图按可用视口限制外框高度，输入行不参与 flex 压缩；输入法组合期间取消待执行查询，组合提交后恢复搜索。
- 临时空 vault 中启用 `app.emulateMobile(true)`，在 390 CSS 像素宽度验证页面；合成可视视口高度 360 时输入框保持聚焦、结果框留在可视区域，恢复高度后布局恢复。
- 合成 composition 事件验证中间拼音不触发查询，提交中文后进入正常查询防抖。合成触控验证长按只显示提示、不切换分类；滑动后返回起点不切换；轻触正常选择并显示所选标签。
- 标签等文件结果共用次行模板：来源/标签在左，完整原文件路径在右。别名作为独立文件结果显示，标题前为 Alias 胶囊；点击验证打开原文件。
- 自动测试覆盖索引与回退路径中的 Vault/Global 别名搜索、无效别名数据、目录排除、同名别名及滚动取消。70 项测试、459 个断言通过；类型检查、两组零警告 lint、源码检查及构建通过。
- 所有 UI 验证均在临时合成 vault 中进行；真实手机输入法、系统键盘弹出及真实触屏手势仍需真机复核。

验证日期：2026-10-15。

- Bun 1.3.12 构建成功；35 个 TypeScript 源码模块及 manifest 通过检查，产物包含 main.js、manifest.json、styles.css。
- 14 项自动测试、80 个断言通过：当前设置校验、废弃字段剔除、设置可达性、串行保存、历史并发、触摸防误触、中文索引、模型草稿隔离、预设/引擎引用同步和多字段保存前校验。
- 对更新前的配置逐项比较：全部 33 个当前设置值保留，三个预设图标改为等价的 Obsidian 原生名称。
- 在 Obsidian 1.14.4 的真实 DOM 中临时挂载两个搜索组件，使用内存文件夹具验证文件名搜索命中。
- 主设置页为 21 项、4 个分组，常用 Vault 搜索选项在按钮触发的子视图中集中呈现 13 项；所有 33 个当前字段均可达且没有重复入口。主视图保留 4 个组件编辑器，排除路径与结果分组编辑器移入子视图；无 JSON 文本框和表格内 details 展开控件。
- 两个组件卸载后新增浮层数量归零，组件错误列表为空。临时 DOM 已清理。
- 已安装并启用 `primecore-search`，设置页注册成功，插件数据文件已清除废弃字段。
- 命令面板的 `open-floating-search` 与 `open-search-page` 均能执行，分别显示直接挂载的浮动搜索栏和独立搜索标签页。
- 浮动搜索框在所属窗口中直接聚焦输入框，浮层与组件的 ownerDocument 一致；搜索页同样直接聚焦。测试后关闭新建页面并恢复原活动视图。
- 浮动容器实际宽度为视口的 70%、顶部位置为 30%、左边位置为 15%；没有 Modal 祖先容器。点击结果浮层保持搜索栏打开，Esc 和点击外部均正确关闭并移除容器。
- 遮罩复用命令面板的原生 CSS 类和 `--background-modifier-cover`，并采用命令面板实测的 0.85 遮罩元素不透明度。当前主题背景色为 `rgba(10, 10, 10, 0.4)`，模糊效果为 `none`，与原生命令面板一致。点击遮罩正确关闭搜索框，并同时移除遮罩和搜索容器。
- 四个搜索栏图标按钮的静息背景均使用 `--background-primary`，悬停使用 `--background-secondary`，移出后正确恢复；独立深浅主题容器中分别解析为白色和暗色背景。
- 输入框聚焦、失焦及重新聚焦时背景始终为 `--background-secondary`；边框在 `--interactive-accent` 与 `--background-modifier-border` 间切换，主题更新后仍保留正确焦点边框。
- 在真实 Obsidian DOM 中使用独立设置副本验证：新增引擎、阻止缺少 {q} 的搜索网址保存、刷新引擎下拉选项，以及预设重命名后同步默认选择。用户实际设置未被测试修改。
- 子视图运行期验证：排除路径和分组开关可保存；路径编辑直接返回不改变条目，应用只更新表格草稿；返回后父视图 DOM、草稿及滚动位置保留，视图栈深度恢复为 1。
- 表格操作顶栏位于目标内容上方，原来的底部按钮设置卡片已删除；36 个设置操作按钮背景均为透明，带图标和文字，横向排列。设置页不再使用 Modal 或弹窗注册集合。
- 四个分组标题、四个主页面编辑器标题及子视图标题均有原生 SVG 图标；主视图隐藏重复“设置”标题，分组标题使用统一的 15px 主题字号，模型说明保留且重复名称行已移除。
- 三个按搜索模式划分的占位文本选项仅在占位文本模式为 custom 时显示；统一模式下初始隐藏，切换后正确更新，已填写值保留。
- 自定义“放大镜 + 雷达”图标已注册到原生图标库，Ribbon 实际渲染 8 条路径和 1 个中心圆，viewBox 为 100 × 100。CSS 已加载内嵌 SVG 图标，SVG 原稿另行渲染确认形状。
- 源码不包含 Iconize 引用、前缀解析和旧配置路径；旧配置导入脚本及旧分组同步机制已删除。
- 实际设置页面渲染 14 行模型表格；当前 600 像素设置面板内表格正常适配，窄屏可独立横向滚动。

真实设备的触屏、手机/平板窄屏布局、外部建议词接口和实际浏览器跳转尚未验证。单元测试验证触摸位移过滤；本次运行期验证不发送搜索请求，不改动已有笔记与原组件。

- Radar Search：源码、构建脚本和测试已迁移为 TypeScript；`tsc --noEmit`、冻结依赖安装、发版版本一致性与禁止 v 前缀校验通过。

## 1.1.0 结果呈现与定位

- 38 个 TypeScript 源码模块通过检查；20 项测试、115 个断言通过。
- 浮动结果内部顶栏的分类按钮背景透明，选中项边框使用主题高亮色；无结果时仍保留分类入口。
- 实际点击“在搜索页打开”会传递关键词、内容分类、预设和排序；页面结果位于搜索栏下方，position 为 relative、maxHeight 为 none，不挂载到 body。
- 页面回车执行一次查询，结果保持显示；Vault/全局模式隐藏搜索按钮，互联网模式保留。
- 通过临时文件实测第二处中文匹配：CRLF 原文在编辑器中规范化后，正确选中第 6 行、第 5 列的目标文本；搜索页保留，临时文件和测试页面均已清理。
- 内存文件夹具验证同一文件可以同时出现在文件、内容、标签分类，#tag 搜索正常，其他 frontmatter 属性不混入标签结果。
- 测试期间插件持久化设置未改变。触屏交互仍需真机验证。

## 1.2.0 顶栏与过滤器

- 42 个 TypeScript 模块通过检查；25 项测试、172 个断言通过。新增覆盖 glob 多层目录、正则标志、目录边界、错误语法、预设命名、状态隔离和排序。
- 顶栏直接显示文件、内容、标签、命令及隐藏命令的数量，点击后内容区仅有选中类别的结果，没有纵向折叠分组。
- Obsidian 实测排序按钮可选择名称升序；临时过滤可插入 assets 常用规则并应用，根目录及嵌套 assets 均被排除，普通笔记保留。
- 在 Obsidian 当前活动窗口挂载独立组件，原生目录建议显示 30 项，点击 Components 后填入目录并保持过滤视图；组件与建议浮层已清理。
- 隔离持久化主机验证“保存为预设”进入命名视图、空名称报错、有效名称只保存一次、返回结果视图且原用户设置未改变。
- 设置页的“添加常用预设”位于表格上方，可添加合法 assets 规则草稿。全局排除和预设路径编辑复用相同的补全及规则列表控件。
- 设置现有字段为 32 个，移除无效的 resultGroupState，其他当前设置保留。触屏交互仍需真机验证。

## 1.3.0 浮层边界与多级排除

- 46 个 TypeScript 源码模块通过检查；31 项测试、286 个断言通过。新增覆盖小视口、可视区域偏移、锚点越界和上翻布局，以及逐级目录、字面路径、白名单中的额外排除和预设保存。
- Obsidian 1.14.4 内隔离挂载完整组件，错误报告为空、事件清理函数已绑定、没有“搜索栏加载失败”提示。修正选项顶栏错误挂载到 document 根节点的问题。
- 隐藏测试容器中渲染 200 条结果，真实布局的结果菜单四边均位于视口内，正文内容可滚动。测试 UI 已全部卸载。
- 真实 DOM 中通过单选项的 pointerdown 和 click 验证切换保存位置保持菜单打开；隔离设置副本验证多级排除写入预设一次、临时目录生效，用户实际设置未改变。
- 搜索选项标签静息时仍可见；操作标签按悬停或键盘聚焦显示，菜单选项与单选项文字保留。真实触屏设备仍需验证。

## 1.3.1 菜单布局修正

- 多级排除条目不再复用设置操作按钮，避免其居中样式覆盖菜单布局。真实主题中计算样式为 flex-start / left，图标位于文字左侧。
- 在 Obsidian 中验证 220、320、420 像素菜单宽度，均无横向溢出，长路径文字保持在条目范围内。
- 顶部使用 menuitemradio 按钮与左侧 check 图标，没有 input:radio；切换后仅一项 aria-checked 为 true 且仅该项具有 check，菜单保持打开。
- 完整挂载没有错误且事件绑定正常。隔离副本中的预设保存一次，实际用户设置不变，测试组件和浮层全部卸载。
- 搜索栏重复过滤入口已删除，搜索选项文字常驻；仅调整本次涉及的菜单和入口。31 项测试、286 个断言通过。

## 1.3.2 独立 Vault 代码检查与回归

在新建、初始无笔记且只安装本插件的测试 Vault 中，加入 6 篇 Markdown 与 1 个 SVG 测试文件，涵盖嵌套目录、两层 assets、标签、属性、内链、外链和重复中文正文。测试未使用主 Vault 的笔记或个人设置；测试 Vault 保留以便复查。没有向第三方发送测试搜索文本。

修复与代码检查结果：

- 索引正文项目遗漏 path，导致项目级目录排除入口不显示；现与扫描路径使用相同文件标识。
- 零结果分类禁用，并跳过键盘导航；分阶段搜索保留用户偏好的分类，恢复结果后重新选中，页面接力同样保留。
- 互联网模式直接呈现互联网项目，避免误用仓库分类过滤。接口建议词进入 UI 前过滤非字符串与空值。
- Obsidian 元数据缓存不含外部 URL，旧外链查询无法命中；改为共享的本地 URL 提取与文件项目构建，Vault/全局共用，包含过期查询检查。
- 组件渲染异常上抛到挂载入口统一回收并报告，浮动入口同步关闭遮罩；不再遗留可见但未绑定事件的半成品。
- 设置保存串行执行，磁盘成功后提交内存状态；失败的修改不混入后续快照。

运行期验证：

| 流程 | 结果 |
| --- | --- |
| 空 Vault 搜索 | 分类全部禁用，显示指定文字与 64px 图标；菜单在视口内 |
| 索引就绪前后 | 文件、正文、标签、属性、内链和外链均能产生测试项目 |
| 快速输入 | 连续 n / need / needle 输入最终仅保留 needle 查询 |
| 异步竞态 | 人为延迟旧查询的一次正文读取，新查询完成后旧结果未覆盖新结果 |
| 浮动到页面 | 内容分类、查询与搜索状态保留；结果内嵌于页面且浮动框关闭 |
| 多级排除 | 排除 Work/Nested 后两个后代笔记均消失；顶部 check 切换保持打开 |
| 过滤语法 | glob 排除根目录及嵌套 assets；白名单 Work 叠加排除 Nested 保留包含约束 |
| 预设保存 | 过滤视图进入命名视图，保存后真实配置包含规则并用于当前搜索 |
| 目录补全 | Work 匹配 3 个目录；选择后更新输入与草稿，过滤视图保留；返回无建议浮层残留 |
| 正文定位 | 原结果出现后在笔记前插入一行，点击第二处中文匹配仍选中第 5 行目标文本 |
| 历史与页面重用 | 两个并发历史记录均保存；并发打开搜索页仍只有一个页面 |
| 设置刷新 | 重建组件保留查询和内容分类；组件数量和索引引用均为 1 |
| 深浅主题 | 原生深色/浅色背景分别解析为深色/白色，菜单左对齐且不越界，已截图核对 |
| 重复开关 | 浮动搜索连续开关 10 次后无浮动层残留；已有页面和索引引用仍各为 1 |
| 加载异常 | 注入构建异常后组件回退，浮动搜索与遮罩均移除，原页面保留；恢复后可正常打开 |
| 磁盘异常 | 注入一次保存失败，旧字段未改变；下一次排队保存成功且未携带失败值 |

47 个 TypeScript 源码模块通过检查；38 项自动测试、308 个断言通过。控制台仅有主动注入的两条预期错误，无其他插件错误。真实触屏手势、第三方建议词服务和外部浏览器跳转未纳入本次验证。

## 1.3.3 社区检查修复

- 使用官方 eslint-plugin-obsidianmd 0.4.2，对全部 src/**/*.ts 启用 no-static-styles-assignment、no-unsupported-api 与 detach-leaves 三条规则，零错误、零警告。lint 已包含在 check 中，现有 CI 和发版流程自动执行。
- 原有 230 处直接样式写入迁移到 setCssStyles 或 CSS 类。SVG 图标同样使用宿主 API；大胶囊原先的 border-radius important 优先级改由专用 CSS 类保留，未丢失主题覆盖行为。
- 最低版本声明改为 1.7.2，与 Obsidian 类型声明中 Workspace.revealLeaf 的版本一致。manifest/package 为 1.3.3，versions 对应最低版本同步。
- 删除 onunload 中主动 detachLeavesOfType 的调用；仅清理组件、索引与临时浮层，工作区页面由宿主处理。
- 独立测试 Vault 中将搜索页面放到右侧栏，记录 leaf ID 后禁用再启用插件。禁用后该 leaf 仍存在且仍属右侧栏，启用并调用打开搜索页后恢复同一 ID、同一侧栏，组件数为 1。
- 真实 DOM 验证：完整挂载并绑定事件；历史记录和日期工具正常；内容结果分页、键盘选中背景及清除背景正常；搜索选项面板展开，大胶囊圆角计算值保持 100px；多级排除 check 切换保持打开且菜单左对齐、不越界。
- 浮动结果仍在视口内，遮罩不透明度保持 0.85；关闭后浮动搜索、遮罩和多级排除层数量为 0。错误报告为空。
- TypeScript 检查、38 项测试和 308 个断言、Bun 构建及发布版本校验通过。真实 Obsidian 1.7.2 安装包和触屏设备未实测，最低版本通过类型元数据与兼容性规则校验。

## 1.3.4 笔记嵌入按钮与设置入口

- 搜索栏的模式、选项、搜索与清除按钮不再同时以 touchend / click 执行动作。统一使用原生按钮 click，保留键盘激活和浏览器触摸点击合成；按下事件停止向编辑器冒泡，但不取消默认行为。
- 浮层外部检测由 click 冒泡阶段改到 pointerdown 捕获阶段，不受其他按钮的 stopPropagation 影响。另一嵌入搜索打开面板时，当前面板收起；外部关闭不恢复旧结果菜单。目录建议、多级排除和信息源编辑浮层仍作为内部操作区处理。
- 选项面板右上角添加原生 settings 齿轮及“插件设置”可访问名称。设置导航验证宿主方法后打开 primecore-search 页；接口不可用时报告明确错误，不静默失败。
- 独立测试 Vault 新建 Embedded search.md，包含两处真实代码块。阅读与实时预览交替 6 次，每次两处可见搜索栏均加载、绑定正常，选项/模式菜单可打开及关闭；组件总数稳定为 5（含隐藏模式与已有搜索页）。
- 离开测试笔记后嵌入组件为 0，仅已有搜索页组件保留；返回后两处搜索栏正常恢复，没有残留卸载组件。
- 真实 DOM 中第一处选项打开后，按下并点击第二处选项，第一处关闭、第二处保持打开。标准 TouchEvent 的开始/结束再跟随 click 后，选项面板保持打开，没有二次反转。
- 嵌入选项面板的齿轮打开宿主设置，activeTab 为 primecore-search，原面板收起。浮动及页面入口同样覆盖设置跳转。
- 新增自动测试覆盖触摸与 click 序列只激活一次、键盘 click、卸载解绑、不阻止按下默认行为，以及设置导航目标和不可用分支。
- 49 个 TypeScript 源码模块、三条官方 lint 检查、41 项测试与 320 个断言、构建及版本校验通过。插件错误报告为空；触摸序列为 DOM 合成事件，尚未进行真实手机/平板验证。

## 1.3.5 移动端可用区域、控件与索引审查

- 使用独立合成测试仓库；新增 25 篇分页笔记，不在个人仓库写入测试笔记或查询。
- 46 项测试通过，覆盖底部导航/工具栏可用视口、软键盘与偏移、每页条数修改后保留全部分类及重置页码。
- 新增索引回归：小主索引加 12 篇新增笔记，按前缀、英文正文、中文正文检索均保留全部命中；修改后旧词消失、新词可查，删除后其他笔记的正文命中不丢失。异步读取期间释放索引保持 idle，不恢复索引。
- 真实搜索页窄栏内 25 个文件、8 个标签匹配、25 个内容匹配正常呈现；翻到第 2 页，再将每页条数改为 5，返回第 1 页且三个分类都保留。
- 在真实 Obsidian 页面中加入合成底部导航，并在搜索页容器应用移动端布局：分页底部处于导航顶部之上，内部结果列表滚动。检查后立即清理合成导航和布局类；不使用主窗口视口模拟。
- 阅读/实时预览/阅读三次模式切换，每次两个真实 primecore-search 嵌入可打开和关闭搜索选项；组件数量稳定为 5（页面、两组模式嵌入）。
- 搜索网址输入框恢复原生 TextComponent 的背景与 1px 主题边框，保留 URL inputMode；原生下拉箭头正常。默认主题目标强调色对背景的对比度：浅色约 5.40:1、深色约 7.29:1；自定义主题取决于它们的颜色变量。
- 五语文档包含安装、使用、内嵌、过滤示例、隐私与数据说明、排错及末尾开发说明。
- 未执行手机/平板真机触摸测试；未测试外部建议词服务或实际外部浏览器跳转。

## 2026-11-26 1.8.0 发布与部署

- 版本提升至 1.8.0（package.json、manifest.json、versions.json 同步），`bun run release:check 1.8.0` 通过；95 项测试、644 个断言、类型检查、两组 lint、70 个源码检查与构建通过。
- 首次 Release 工作流失败：`tests/recent-view.test.ts` 经 `recent-files.ts` 引入了无运行时的 `obsidian` 包，其他测试文件的 mock 无法覆盖该导入。修复：移除 `recent-files.ts` 的 `normalizePath` 运行时依赖（路径本身即正斜杠），并移除 `recent-sync.test.ts` 的局部 obsidian mock，避免污染其他测试。修复提交 `0fee077`，标签移动到该提交后 Release 工作流成功。
- GitHub Release `1.8.0` 已发布，标题与标签均为 `1.8.0`，资产为 main.js、manifest.json、styles.css（450470 / 290 / 34653 字节）。
- 最终构建已部署到 AstroScope（备份 `dist/deployment-backups/2026-11-26T18-53-49`）并 CLI 重载：`_loaded` 为 true、版本 1.8.0、`defaultRecordView: recent`、最近打开路径 `.obsidian/plugins/primecore-search/recent-files.json`、7 条记录正常读取。

## 2.0.2 keyboard navigation follow-up

- Isolated native Obsidian: previous/next category, full wrap-around across five available categories, combined Ctrl+K / Ctrl+Shift+K, settings persistence and conflict rejection passed.
- Content result wrap-around selects index 0 and restores scrollTop 0; initial Down selects index 0. Empty lists do not calculate an invalid index.
- Touch-device branch: explicit floating-search activation focuses the input; routine filter actions retain the touch keyboard guard. Actual iOS/Android keyboard presentation remains a device check.
- Native testing caught and fixed copying KeyboardEvent with object spread (inherited properties were lost); regression coverage includes inherited event properties.

## 2.0.2 audit and short-query follow-up

- 139 tests / 891 assertions pass. Typecheck, ESLint, type-aware review, source/manifest check and build pass.
- Isolated native Obsidian: vault/global searches with n, 7, 学, 。 and 🚀 return filename/body/Markdown matches. Exact n ranks ahead of needle, followed by plan. Synthetic data only.
- Native element-first Enter invokes the match action once. Repeated settings display retains nested drafts; a save delayed by 100 ms retains the newer scroll position. Icon-picker composition Enter leaves it open; Escape closes only the picker and returns focus to the trigger.
- Real primecore-search blocks in Reading/Live Preview retain restoreKey across settings rebuild and retain an entered query across mode changes. Phone-width Markdown category checkboxes support select-all, mixed state and multi-select without closing.
- Closing the floater removes its dropdown/popups and leaves zero component timers/frames; both page search and reopening the floater work.
- Failure tests cover recent-record configure/clear rollback, queued shortcut collision, bounded scan cancellation, and sorting 40 candidates before truncation.
- Synthetic 1000-document index: build 112 ms, indexed queries 学/n/数学/needle n 0.41–1.68 ms. These measurements exclude UI rendering, real vault I/O and real-device mobile keyboards.
- Ranking references: https://www.algolia.com/blog/product/unveiling-the-search-algorithm-how-algolia-improved-search and https://www.meilisearch.com/blog/how-full-text-search-engines-work . Adopted prefix/exact-match, field priority and existing proximity scoring; no external search service added.
- Personal vault untouched; test instance retained for hands-on review. No release or deployment performed in this follow-up.

## 2.0.2 configurable action bindings and table editor

- Replaced the previous three fixed shortcut fields with a validated searchShortcuts action registry/list. Historical three-field checks above describe the superseded prototype; new migration, dispatch and editor checks are authoritative.
- Native isolated Obsidian: changing a formerly category-bound key to filter.open saved and opened the actual filter editor. Changing the same row again after saving retained the new action. Content expansion, category/result navigation, Shift reverse, history/recent selection and clearing the query passed.
- Native page navigation moved page 1 → 2 → 1. Search-interface binding worked from a toolbar button; a different text input and an open popup did not intercept it.
- Native table editor: six scoped column headers; each binding approximately 46.6 px tall. Desktop table fit its 699 px container; a 299 px container scrolled to the delete column (content width 694 px). The scroll region is keyboard focusable.
- Save failure retained draft and committed bindings independently; retry succeeded. Add/delete, recording Escape without closing settings, blank disabled bindings and initially clean state passed. Saving locks the list against concurrent edits.
- Unit coverage includes free action reassignment, multiple bindings per action, scope/ownership/editable/popup guards, Shift reverse collision, invalid actions/IDs/keys, migration and explicitly empty bindings.
- 142 tests / 913 assertions passed; typecheck, both lint configurations, source/manifest check and build verified for this delivery. Real mobile keyboard behavior remains a device check.
- Preview: docs/previews/shortcut-bindings.png . No personal-vault deployment or publication.
