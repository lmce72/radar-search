import type {IndexAdapter, IndexDocument, IndexMetadata, IndexFile, IndexConfig, IndexSearchOptions, IndexSearchResponse, SearchHit} from './types.ts';
import {pinyin as toPinyin} from 'pinyin-pro';
import {clearTimer, setTimer, type TimerId} from '../shared/timers.ts';
/* =============================================================================
 * searchIndexEngine.js — 倒排索引 + BM25 排序引擎 / Inverted index + BM25 engine
 * Version: 1.1
 *
 * 用途 / Purpose:
 *   给 PrimeCore 搜索栏提供「一次建索引、每键只算分」的全文检索，取代原先每次按键
 *   cachedRead 全库正文再逐条 includes 的做法（实测 2757 篇 / 1768ms 每键）。
 *   Gives the PrimeCore search bar an indexed full-text search: build once, then score per
 *   keystroke — replacing "cachedRead the whole vault on every keystroke".
 *
 * 算法来源 / Algorithm source:
 *   Omnisearch v1.31.0（scambier）的字段权重与后处理顺序 + MiniSearch 7.x 的 BM25+ 参数。
 *   Field weights and post-processing order from Omnisearch v1.31.0; BM25+ parameters
 *   (k1=1.2, b=0.7, d=0.5) and field-boost composition follow MiniSearch 7.x.
 *
 * 与 Omnisearch 的差异（有意）/ Deliberate deviations:
 *   1) 中文用 bigram 取代分词器依赖 —— 实测本库 200 篇样本里有 15,766 段纯中文长串，
 *      整段成 token 等于搜不到。CJK bigrams instead of an optional segmenter dependency.
 *   2) 内容侧不做 fuzzy —— bigram 上的编辑距离无意义，成本也不可控。
 *      No fuzzy on content; edit distance over bigrams is meaningless.
 *   3) 不落盘：索引只存内存，每次启动后台分块重建。In-memory only, rebuilt per session.
 *   4) 正文不驻留：文档表不保存 content，摘要由宿主对有展示的少数几篇再读一次。
 *      Full text is not retained; the host re-reads the few files it will display.
 *   5) 拼音只索引文件名、别名和标题：正文拼音会让索引体积失控，且名称检索才是主要预期。
 *      全拼与首字母走独立词条命名空间，权重低于原文精确命中。
 *      Pinyin is indexed for filenames, aliases and headings only — body pinyin would blow up
 *      the index, and name lookup is the main expectation. Full spellings and initials live in
 *      a separate term namespace with lower weights than literal matches.
 *
 * 数据契约（只依赖注入的 adapter，不碰 Obsidian/DOM）/ Contract:
 *   adapter = {
 *     listFiles(): {path, basename, stat:{mtime}}[]
 *     fileFor(path): {path, basename, stat:{mtime}} | null
 *     readText(path): Promise<string>
 *     getMeta(path): {tags:[{tag}], aliases, headings:[{level,heading}], frontmatter} | null
 *     isExcluded(path): boolean
 *   }
 *   引擎纯计算：零 DOM、零 innerHTML、零 Obsidian import。
 *   Pure computation: no DOM, no innerHTML, no Obsidian imports.
 *
 * 已知限制 / Known limitation:
 *   非 BMP 汉字（U+20000 以上）在 UTF-16 里是两个代理项码元，本引擎一律**跳过**含代理项的
 *   bigram，因此这类生僻字不进索引、也搜不到（换取的是索引里没有「半字」噪声）。
 *   Non-BMP Han characters are two surrogate code units in UTF-16; any bigram involving a
 *   surrogate is skipped outright, so such rare characters are neither indexed nor searchable —
 *   the trade keeps half-character noise out of the index.
 * ========================================================================= */

/** The public surface consumed by the search bar; implemented by the engine below. */
export interface SearchEngineApi {
  readonly state: string;
  search(query: string, options?: IndexSearchOptions): IndexSearchResponse;
  setConfig(config: IndexConfig): unknown;
  attachApp(app: unknown): unknown;
  setPauseHook(fn: (() => boolean) | null): void;
  retain(): number;
  release(): number;
  init(adapter: IndexAdapter, config?: IndexConfig): Promise<unknown>;
  flushReindex(): Promise<void>;
  dispose(): void;
}

export function createSearchIndexEngine() {
    "use strict";

    const VERSION = "1.1";

    interface EngineVault { on(name: string, fn: (file: {path?: string}, oldPath?: string) => void): unknown; offref(ref: unknown): void }
    interface EngineApp { vault?: EngineVault }

    type NumericArray = { length: number; set(source: ArrayLike<number>): void; [index: number]: number };
    type NumericArrayCtor = new (length: number) => NumericArray;
    interface Progress { done: number; total: number; ratio: number; phase: string }
    type ProgressHandler = (progress: Progress) => void;
    interface Stats { buildMs: number; lastQueryMs: number; docs: number; terms: number; postings: number; fallback?: boolean }
    interface DeltaShard { fields: Map<string, FieldIndex>; docs: Map<string, IndexDocument> }
    interface QueryTerm { type: 'cjkFirst' | 'bigram' | 'word' | 'cjkMulti' | 'pinyin' | 'pinyinInitial'; key?: string | number; text: string; terms?: QueryTerm[]; prefix?: boolean }
    type QueryGroup = QueryTerm[];
    interface TokenizeQueryResult { groups: QueryGroup[]; tokens: string[]; tags: string[]; raw: string; loose: boolean }
    interface TokenizeIndexResult { words: Map<string, number>; bigrams: Map<number, number> | null; derived?: Map<string, number> }
    interface FieldIndexOptions { wordKeys: string[]; bigramKeys: Uint32Array; termOffset: Uint32Array; postings: Uint32Array; df: Uint32Array; docLen: Uint32Array; sumLen: number; docCount: number }

    // ─── BM25+ 参数（与 MiniSearch 默认值一致）/ BM25+ params (MiniSearch defaults) ──
    const K1 = 1.2;
    const B = 0.7;
    const D = 0.5;

    // ─── 字段权重（取自 Omnisearch 默认设置）/ Field boosts (Omnisearch defaults) ────
    const FIELD_WEIGHTS = {
        basename: 10, aliases: 10, directory: 7,
        headings1: 6, headings2: 5, headings3: 4,
        tags: 2, content: 1
    };
    // 元数据字段：用于把命中分成「文件名类」与「内容类」两个分组
    const META_FIELDS = ["basename", "aliases", "directory", "headings1", "headings2", "headings3", "tags"];
    const CONTENT_FIELD = "content";

    // ─── 查询与后处理常量 / Query and post-processing constants ──────────────────
    const MIN_PREFIX_LEN = 1;         // Search-as-you-type includes a one-letter final token.
    const MAX_PREFIX_TERMS = 64;      // 单个查询词最多展开的词条数 / max expansions per query term
    const MAX_SCAN_POSTINGS = 200000; // 单词条 posting 扫描预算 / per-term posting scan budget
    const PREFIX_WEIGHT = 0.375;      // MiniSearch 前缀权重系数 / MiniSearch prefix weight
    const TITLE_EXACT_BOOST = 200;    // 标题完整命中倍率 / exact title multiplier
    const TITLE_PREFIX_BOOST = 100;   // 标题前缀命中上限，查询后字符越多倍率越低 / prefix ceiling
    const TITLE_CONTAINS_BOOST = 1.5; // 标题中段命中倍率 / contains multiplier
    const TAG_EXACT_BOOST = 100;      // #标签 精确命中倍率 / exact tag multiplier
    const MAX_TOKEN_CHARS = 64;       // 拉丁词条最长字符数，超长视为噪声 / longest Latin token kept
    const TF_CAP = 255;               // 词频上限（打包进 8 位）/ term frequency cap
    const DOC_ID_SHIFT = 8;           // posting 打包：docId << 8 | tf（docId 上限 2^24）
    const MAX_DOCS_PER_SLICE = 500;   // 单次分片最多处理的文档数（状态边界）
    const SLICE_MS = 6;               // 单次分片同步工作时长上限（ms）
    const BIG_FILE = 32 * 1024;       // 超此长度的正文按块 tokenize / chunk large notes
    const BIG_FILE_CHUNK = 32 * 1024;
    const DELTA_MAX_DOCS = 200;
    const MAX_INDEX_TERMS=400000,MAX_INDEX_POSTINGS=2000000,MAX_PINYIN_TERMS=150000,MAX_PINYIN_POSTINGS=250000;
    const TOKEN_SPLIT_RE = /[\s\p{P}\p{S}]+/u;
    // 围栏代码块：整体剔除（代码会显著撑大索引）
    const FENCED_CODE_RE = /(^|\n)[ \t]*(?:```|~~~)[\s\S]*?(?:\n[ \t]*(?:```|~~~)[^\n]*|$)/g;
    const BASE64_RE = /data:[^;)]*;base64,[A-Za-z0-9+/=_-]*/g;
    const HASHTAG_RE = /(^|\s)#([^\s#]+)/g;
    const SUR_LO = 0xD800;
    const SUR_HI = 0xDFFF;
    const COMBINING_RE = /\p{M}/gu;

    // ─── 拼音（只用于文件名、别名和标题）/ Pinyin for names, aliases and headings ───
    // 用控制字符把拼音词条放进独立命名空间：普通词条的前缀区间不会与拼音词条相撞。
    // Control-character prefixes keep pinyin terms in their own key namespace, so a normal
    // prefix range can never collide with a pinyin term.
    const PINYIN_PREFIX = "\u0001";
    const PINYIN_INITIAL_PREFIX = "\u0002";
    const PINYIN_TERM_WEIGHT = 0.7;
    const PINYIN_PREFIX_WEIGHT = 0.45;
    const PINYIN_INITIAL_WEIGHT = 0.35;
    const PINYIN_MAX_VARIANTS = 3;
    const PINYIN_FIELDS = ["basename", "aliases", "headings1", "headings2", "headings3"];
    // 标准无声调拼音音节表，用于把连写拼音切成音节（搜索时做相邻音节配对）。
    // Standard toneless syllable table used to segment run-on pinyin into syllables.
    const PINYIN_SYLLABLES = new Set(`a ai an ang ao
ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu
ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo
da dai dan dang dao de dei den deng di dia dian diao die ding diu dong dou du duan dui dun duo
e ei en eng er
fa fan fang fei fen feng fo fou fu
ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo
ha hai han hang hao he hei hen heng hm hng hong hou hu hua huai huan huang hui hun huo
ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun
ka kai kan kang kao ke kei ken keng kong kou ku kua kuai kuan kuang kui kun kuo
la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lue lun luo lv lve
m ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu
n na nai nan nang nao ne nei nen neng ng ni nian niang niao nie nin ning niu nong nou nu nuan nue nun nuo nv nve
o ou
pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu
qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun
ran rang rao re ren reng ri rong rou ru rua ruan rui run ruo
sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo
ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo
wa wai wan wang wei wen weng wo wu
xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun
ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun
za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo`.split(/\s+/).filter(Boolean));
    const PINYIN_PREFIXES = new Set<string>();
    for (const syllable of PINYIN_SYLLABLES) for (let i = 1; i <= syllable.length; i++) PINYIN_PREFIXES.add(syllable.slice(0, i));

    // ─── 小工具 / Utilities ───────────────────────────────────────────────────
    function isCJKChar(code: number): boolean {
        return (code >= 0x3040 && code <= 0x30FF) || (code >= 0x3400 && code <= 0x4DBF) ||
               (code >= 0x4E00 && code <= 0x9FFF) || (code >= 0xF900 && code <= 0xFAFF) ||
               (code >= 0xAC00 && code <= 0xD7AF);
    }
    function isSurrogate(code: number): boolean { return code >= SUR_LO && code <= SUR_HI; }
    function hasCJK(s: string): boolean {
        for (let i = 0; i < s.length; i++) if (isCJKChar(s.charCodeAt(i))) return true;
        return false;
    }
    /** Split one token into CJK / non-CJK runs, preserving order.
     * 把一个 token 按 CJK 与非 CJK 连续段切开，保持原有顺序。 */
    function* scriptRuns(token: string): Generator<{cjk: boolean; text: string}, void, unknown> {
        if (!token) return;
        let start = 0, cjk = isCJKChar(token.charCodeAt(0));
        for (let i = 1; i <= token.length; i++) {
            const next = i < token.length ? isCJKChar(token.charCodeAt(i)) : cjk;
            if (i === token.length || next !== cjk) {
                yield { cjk, text: token.slice(start, i) };
                start = i; cjk = next;
            }
        }
    }
    /** Preserve Latin/numeric runs embedded in CJK text, using one boundary rule on both sides.
     * 中日韩混合文本中的拉丁字母和数字连续段，索引与查询共用相同边界。 */
    function* mixedScriptTerms(token:string):Generator<string,void,unknown> {
        let start=0;
        for(let i=0;i<token.length;i++)if(isCJKChar(token.charCodeAt(i))){
            if(i>start)yield token.slice(start,i);
            yield token[i];start=i+1;
        }
        if(start<token.length)yield token.slice(start);
    }
    // 打包中文 bigram：两个 UTF-16 码元 → 32 位无符号整数
    function packBigram(c1: number, c2: number): number { return (((c1 << 16) | c2) >>> 0); }
    function normalizeText(text: string): string {
        // NFKC 先把全角字母/数字折成 ASCII（２０２６ → 2026），再把拼音的 ü 统一写成 v
        // （nv/lv 是中文输入法的通行拼写），最后做重音折叠。
        // NFKC folds full-width letters/digits to ASCII, then ü becomes v (the common IME
        // spelling for nv/lv), before accent folding.
        return String(text).normalize("NFKC").replace(/[üÜǖǘǚǜ]/g, "v").normalize("NFD").replace(COMBINING_RE, "").normalize("NFC").toLowerCase();
    }
    /** 标题匹配倍率：精确 > 前缀 > 中段；查询词后的字符越少，前缀倍率越高。
     *  Title match boost: exact > prefix > contains, and fewer characters after the query
     *  ranks higher within the prefix tier (the Quick Switcher principle). */
    function titleMatchBoost(name: string, query: string): number {
        const at = name.indexOf(query);
        if (at < 0) return 1;
        const trailing = name.length - at - query.length;
        if (at === 0) {
            if (trailing === 0) return TITLE_EXACT_BOOST;
            return 1 + (TITLE_PREFIX_BOOST - 1) / (1 + trailing / Math.max(1, query.length / 2));
        }
        return 1 + (TITLE_CONTAINS_BOOST - 1) / (1 + (at + trailing) / Math.max(1, query.length));
    }
    /** One pinyin item per UTF-16 code unit, aligned with `tok.length`.
     * 每个 UTF-16 码元一个拼音项，与 `tok.length` 对齐；无法对齐时返回 null。 */
    function tokenPinyin(tok: string): Array<{cjk: boolean; syllable: string}> | null {
        let raw: string[];
        try { raw = toPinyin(tok, {toneType: "none", type: "array"}); }
        catch { return null; }
        if (!Array.isArray(raw) || raw.length !== tok.length) return null;
        return raw.map((item, i) => ({cjk: isCJKChar(tok.charCodeAt(i)), syllable: normalizeText(item)}));
    }
    // 单字多音读音缓存：建索引时只对唯一汉字调用 / cache alternate readings per character
    const pinyinReadingsCache = new Map<string, string[]>();
    function pinyinReadingsOf(char: string): string[] {
        const cached = pinyinReadingsCache.get(char);
        if (cached) return cached;
        let readings: string[] = [];
        try {
            const raw = toPinyin(char, {toneType: "none", type: "array", multiple: true});
            if (Array.isArray(raw)) readings = [...new Set(raw.map(item => normalizeText(item)).filter(item => /^[a-z]+$/.test(item)))].slice(0, 2);
        } catch { /* 生僻字缺少读音时跳过 / skip characters without a reading */ }
        pinyinReadingsCache.set(char, readings);
        return readings;
    }
    /** Add pinyin terms for one CJK-bearing token: per-character syllables, adjacent full
     *  syllable pairs and adjacent initial pairs. Pairs give phrase adjacency; unigrams make
     *  single-character queries work. / 逐字全拼、相邻全拼对与相邻首字母对。 */
    function addPinyinTerms(tok: string, out: Map<string, number>): void {
        const parts = tokenPinyin(tok);
        if (!parts) return;
        const bump = (key: string) => { out.set(key, (out.get(key) || 0) + 1); };
        for (let i = 0; i < parts.length; i++) {
            const a = parts[i];
            if (!a.cjk || !/^[a-z]+$/.test(a.syllable)) continue;
            bump(PINYIN_PREFIX + a.syllable);
            for (const alt of pinyinReadingsOf(tok[i])) if (alt !== a.syllable) bump(PINYIN_PREFIX + alt);
            const b = parts[i + 1];
            if (b && b.cjk && /^[a-z]+$/.test(b.syllable)) {
                bump(PINYIN_PREFIX + a.syllable + b.syllable);
                bump(PINYIN_INITIAL_PREFIX + a.syllable[0] + b.syllable[0]);
            }
        }
    }
    /** Segment run-on pinyin into complete syllables, plus a trailing incomplete prefix.
     * 把连写拼音切成完整音节，并识别末尾尚未打完的音节前缀。 */
    function segmentPinyin(token: string): {complete: string[][]; partial: {syllables: string[]; rest: string} | null} {
        const complete: string[][] = [];
        const path: string[] = [];
        const seen = new Set<string>();
        const walk = (pos: number) => {
            if (complete.length >= PINYIN_MAX_VARIANTS) return;
            if (pos === token.length) {
                const key = path.join("\u0000");
                if (!seen.has(key)) { seen.add(key); complete.push(path.slice()); }
                return;
            }
            for (let len = Math.min(6, token.length - pos); len >= 1; len--) {
                const syllable = token.slice(pos, pos + len);
                if (!PINYIN_SYLLABLES.has(syllable)) continue;
                path.push(syllable); walk(pos + len); path.pop();
                if (complete.length >= PINYIN_MAX_VARIANTS) return;
            }
        };
        walk(0);
        let partial: {syllables: string[]; rest: string} | null = null;
        if (!complete.length) {
            const path2: string[] = [];
            const walk2 = (pos: number): boolean => {
                for (let len = Math.min(6, token.length - pos); len >= 1; len--) {
                    const part = token.slice(pos, pos + len);
                    if (PINYIN_SYLLABLES.has(part)) {
                        path2.push(part);
                        if (walk2(pos + len)) return true;
                        path2.pop();
                    } else if (pos + len === token.length && PINYIN_PREFIXES.has(part)) {
                        partial = {syllables: path2.slice(), rest: part};
                        return true;
                    }
                }
                return false;
            };
            walk2(0);
        }
        return {complete, partial};
    }

    function now() {
        return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    }
    // 二分：≥ key 的最小下标 / lower bound
    function lowerBound(arr: ArrayLike<string | number>, key: string | number, isNum: boolean): number {
        let lo = 0, hi = arr.length;
        while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            const v = arr[mid];
            if (isNum ? v < key : v < key) lo = mid + 1; else hi = mid;
        }
        return lo;
    }

    // 可增长 typed buffer：替代「每词条一个小数组」的对象开销
    // Growable typed buffer — avoids one small Array object per term.
    class Grow {
  declare T: NumericArrayCtor;
  declare a: NumericArray;
  declare n: number;

        constructor(Type: NumericArrayCtor, cap?: number) { this.T = Type; this.a = new Type(cap || 1024); this.n = 0; }
        push(v: number) { if (this.n === this.a.length) { const b = new this.T(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = v; }
    }

    /* ─────────────────────────────────────────────────────────────────────────
     * posting 池 / posting pool
     *
     * 「链表式」累积：head[termId] 指向该词条 posting 链头，next[p] 串起同词条其它 posting。
     * 于是构建期不需要每个词条一个数组对象，峰值落在 typed array 而不是几十万个装箱对象上。
     * 同一 (词条, 文档) 的连续追加会就地累加词频 —— 这让「大文件按块喂入」与「同文档多段写入」
     * 都只产生一条 posting，df 才等于真实文档数。
     * A linked-list posting accumulator, so the build peak lives in typed arrays instead of one
     * boxed Array per term. Consecutive appends for the same (term, doc) merge in place, so
     * chunked writes still yield exactly one posting per term per document.
     *
     * 词与 bigram 必须各用一个池：bigram 的 termId 若写成「当时的词表长度 + bigramId」，
     * 词表随后继续增长时就会与词的 termId 撞号，posting 串到别的词条上（实测：中文 bigram
     * 命中数从 20 掉到 2、拉丁词凭空多出无关文档）。
     * Words and bigrams MUST use separate pools: deriving a bigram term id from the current word
     * count collides with word ids as the dictionary keeps growing, which silently attaches
     * postings to the wrong term (measured: CJK hits dropped 20 → 2, Latin terms gained
     * unrelated documents).
     * ───────────────────────────────────────────────────────────────────────── */
    class PostingPool {
  declare _head: Grow;
  declare _next: Grow;
  declare _pDoc: Grow;
  declare _pTf: Grow;
  declare _headLen: number;

        constructor() {
            this._head = new Grow(Int32Array, 4096);
            this._next = new Grow(Int32Array, 4096);
            this._pDoc = new Grow(Uint32Array, 4096);
            this._pTf = new Grow(Uint8Array, 4096);
            this._headLen = 0;
        }
        add(termId: number, docId: number, tf: number) {
            while (this._headLen <= termId) { this._head.push(-1); this._headLen++; }
            const h = this._head.a[termId];
            if (h !== -1 && this._pDoc.a[h] === docId) {
                const merged = this._pTf.a[h] + tf;
                this._pTf.a[h] = merged > TF_CAP ? TF_CAP : merged;
                return;
            }
            const p = this._pDoc.n;
            this._pDoc.push(docId);
            this._pTf.push(tf > TF_CAP ? TF_CAP : tf);
            this._next.push(-1);
            this._next.a[p] = h;
            this._head.a[termId] = p;
        }
        release() { this._head = null; this._next = null; this._pDoc = null; this._pTf = null; }
    }

    class FieldBuilder {
  declare _wordIds: Map<string, number>;
  declare _wordKeys: string[];
  declare _biIds: Map<number, number>;
  declare _biKeys: number[];
  declare _wordPool: PostingPool;
  declare _biPool: PostingPool;
  declare docLen: Uint32Array;
  declare sumLen: number;
  declare _derivedCount: number;
  declare _derivedPostings: number;

        constructor(docCount: number) {
            this._wordIds = new Map();
            this._wordKeys = [];
            this._biIds = new Map();
            this._biKeys = [];
            this._wordPool = new PostingPool();
            this._biPool = new PostingPool();
            this.docLen = new Uint32Array(docCount || 0);
            this.sumLen = 0;
            this._derivedCount = 0;
            this._derivedPostings = 0;
        }

        wordIdOf(key: string): number {
            let id = this._wordIds.get(key);
            if (id === undefined) {
                id = this._wordKeys.length; this._wordIds.set(key, id); this._wordKeys.push(key);
                const first = key.charCodeAt(0);
                if (first === PINYIN_PREFIX.charCodeAt(0) || first === PINYIN_INITIAL_PREFIX.charCodeAt(0)) this._derivedCount++;
            }
            return id;
        }
        bigramIdOf(key: number): number {
            let id = this._biIds.get(key);
            if (id === undefined) { id = this._biKeys.length; this._biIds.set(key, id); this._biKeys.push(key); }
            return id;
        }
        addWord(key: string, docId: number, tf: number) {
            const first = key.charCodeAt(0);
            if (first === PINYIN_PREFIX.charCodeAt(0) || first === PINYIN_INITIAL_PREFIX.charCodeAt(0)) this._derivedPostings++;
            this._wordPool.add(this.wordIdOf(key), docId, tf);
        }
        addBigram(key: number, docId: number, tf: number) { this._biPool.add(this.bigramIdOf(key), docId, tf); }
        addLength(docId: number, len: number) { this.docLen[docId] += len; this.sumLen += len; }

        get termCount(){return this._wordKeys.length+this._biKeys.length;}
        get postingCount(){return this._wordPool._pDoc.n+this._biPool._pDoc.n;}
        /** 派生拼音词条数：用独立预算，避免拼音把主体索引挤到降级。
         *  Derived pinyin term count; it has its own budget so pinyin cannot push the main
         *  index over the fallback threshold. O(1): incremented when a term id is first created. */
        get derivedTermCount(){ return this._derivedCount; }
        /** 派生拼音 posting 数：与主体 posting 分开计预算，拼音不会把主索引挤到降级。
         *  Derived pinyin postings are budgeted separately so transliterations cannot push the
         *  main index into fallback mode. */
        get derivedPostingCount(){ return this._derivedPostings; }
        /** 冻结：词表排序 + posting 压紧成扁平数组 / sort dictionaries, compact postings */
        freeze() {
            const wordCount = this._wordKeys.length;
            const biCount = this._biKeys.length;
            const termCount = wordCount + biCount;

            // 1) 每个词条的 posting 数：走一遍链，不建中间数组
            //    （旧实现为每个词条建一个数组，本库 40 万词条 → 40 万个小对象，既是长任务也是 GC 压力）
            // Count postings per term by walking the chains — no per-term arrays. The previous
            // version built one Array per term; 400k terms here meant 400k small objects, which
            // was both the 205 ms long task and heavy GC pressure.
            const counts = new Uint32Array(termCount);
            const countPool = (pool: PostingPool, n: number, offset: number) => {
                for (let t = 0; t < n; t++) {
                    let c = 0, p = t < pool._headLen ? pool._head.a[t] : -1;
                    while (p !== -1) { c++; p = pool._next.a[p]; }
                    counts[offset + t] = c;
                }
            };
            countPool(this._wordPool, wordCount, 0);
            countPool(this._biPool, biCount, wordCount);
            let total = 0;
            for (let i = 0; i < termCount; i++) total += counts[i];

            // 2) 词表排序：直接用**原生排序**，再用 intern Map 反查原始 id。
            //    旧写法把「下标数组 + JS 比较器」排序 —— 35 万个 bigram 要跑约 600 万次回调，
            //    是构建期最大的单个长任务。原生排序在 C++ 里做，随后 35 万次 Map 查找是纳秒级。
            // Sort natively and map back through the intern Map. Sorting an index array with a JS
            // comparator cost roughly 6M callback invocations for 350k bigrams — the single largest
            // long task in the build. The native sort runs in C++, and the 350k Map lookups that
            // follow are nanosecond-scale.
            const wordKeys = this._wordKeys.slice().sort();          // 默认按 UTF-16 码元序，与二分查找的 `<` 同序
            const bigramKeys = Uint32Array.from(this._biKeys).sort(); // 类型化数组默认按数值升序
            const wordOrder: number[] = new Array<number>(wordCount);
            for (let i = 0; i < wordCount; i++) wordOrder[i] = this._wordIds.get(wordKeys[i]);
            const biOrder: number[] = new Array<number>(biCount);
            for (let i = 0; i < biCount; i++) biOrder[i] = this._biIds.get(bigramKeys[i]);

            // 3) 按排序后顺序求偏移与 df / offsets + df in sorted order
            const termOffset = new Uint32Array(termCount + 1);
            const df = new Uint32Array(termCount);
            let cursor = 0;
            for (let i = 0; i < wordCount; i++) {
                const o = wordOrder[i];
                df[i] = counts[o]; termOffset[i] = cursor; cursor += counts[o];
            }
            for (let i = 0; i < biCount; i++) {
                const o = biOrder[i];
                df[wordCount + i] = counts[wordCount + o];
                termOffset[wordCount + i] = cursor; cursor += counts[wordCount + o];
            }
            termOffset[termCount] = cursor;
            if (cursor !== total) throw new Error(`posting 计数不一致：${cursor} ≠ ${total}`);

            // 4) 第二遍走链，把 posting 直接写进扁平数组 / second walk writes postings in place
            const postings = new Uint32Array(total);
            const fillPool = (pool: PostingPool, n: number, offset: number, order: number[]) => {
                for (let i = 0; i < n; i++) {
                    const orig = order[i];
                    let p = orig < pool._headLen ? pool._head.a[orig] : -1;
                    let w = termOffset[offset + i];
                    while (p !== -1) {
                        postings[w++] = (((pool._pDoc.a[p] << DOC_ID_SHIFT) | pool._pTf.a[p]) >>> 0);
                        p = pool._next.a[p];
                    }
                }
            };
            fillPool(this._wordPool, wordCount, 0, wordOrder);
            fillPool(this._biPool, biCount, wordCount, biOrder);

            // 5) 释放构建期结构 / release build-time structures
            this._wordIds = null; this._biIds = null; this._wordKeys = null; this._biKeys = null;
            this._wordPool.release(); this._biPool.release();

            return new FieldIndex({ wordKeys, bigramKeys, termOffset, postings, df, docLen: this.docLen, sumLen: this.sumLen, docCount: this.docLen.length });
        }
    }

    /* ─────────────────────────────────────────────────────────────────────────
     * 单字段倒排表（只读）/ Per-field read-only index
     * 词条 id 排列：0..W-1 词、W..W+B-1 bigram —— 与 termOffset/df/postings 同一坐标系。
     * Term ids run words first, then bigrams, in the same coordinate space as termOffset/df.
     * ───────────────────────────────────────────────────────────────────────── */
    class FieldIndex {
  declare wordKeys: string[];
  declare bigramKeys: Uint32Array;
  declare termOffset: Uint32Array;
  declare postings: Uint32Array;
  declare df: Uint32Array;
  declare docLen: Uint32Array;
  declare sumLen: number;
  declare docCount: number;

        constructor(o: FieldIndexOptions) {
            this.wordKeys = o.wordKeys;
            this.bigramKeys = o.bigramKeys;
            this.termOffset = o.termOffset;
            this.postings = o.postings;
            this.df = o.df;
            this.docLen = o.docLen;
            this.sumLen = o.sumLen;
            this.docCount = o.docCount;
        }
        get termCount() { return this.df.length; }
        get wordCount() { return this.wordKeys.length; }
        // 真实平均值，不设下限：`|| 1` 会把「全为 0」的字段谎报成 1，与 MiniSearch 不一致
        // The true average, with no floor: an `|| 1` guard would report a legitimately empty field
        // as 1. Callers guard the divisor themselves.
        get avgLen() { return this.docCount > 0 ? this.sumLen / this.docCount : 0; }
        lookupWord(key: string): number {
            const i = lowerBound(this.wordKeys, key, false);
            return (i < this.wordKeys.length && this.wordKeys[i] === key) ? i : -1;
        }
        lookupBigram(key: number): number {
            const i = lowerBound(this.bigramKeys, key, true);
            return (i < this.bigramKeys.length && this.bigramKeys[i] === key) ? this.wordCount + i : -1;
        }
        /** 拉丁前缀 → 排序词表区间 [from,to) / Latin prefix range */
        prefixRange(prefix: string): [number, number] {
            return [lowerBound(this.wordKeys, prefix, false), lowerBound(this.wordKeys, prefix + "￿", false)];
        }
        /** 中文首字 → bigram 区间（即中文的前缀搜索）/ CJK first-code unit range */
        bigramFirstCodeRange(code: number): [number, number] {
            const lo = packBigram(code, 0), hi = packBigram(code, 0xFFFF);
            return [lowerBound(this.bigramKeys, lo, true), lowerBound(this.bigramKeys, hi + 1, true)];
        }
        /** 词条 id → 是否属于词表（否则为 bigram）/ whether a term id belongs to the word list */
        isWordTerm(termIndex: number): boolean { return termIndex < this.wordCount; }
    }

    /* ─────────────────────────────────────────────────────────────────────────
     * 搜索引擎 / Search engine（单例）/ singleton
     * ───────────────────────────────────────────────────────────────────────── */
    class SearchIndexEngine {
  declare VERSION: string;
  declare _debug: boolean;
  declare _app: EngineApp | null;
  declare _adapter:IndexAdapter;
  declare _cfg:import("../types.ts").IndexSettings;
  declare _state: string;
  declare _progress: Progress;
  declare _fields: Map<string, FieldIndex>;
  declare _docs:IndexDocument[];
  declare _pathToId:Map<string,number>;
  declare _removed:Set<number>;
  declare _delta: DeltaShard | null;
  declare _reindexQueue:Set<string>;
  declare _refCount: number;
  declare _disposeTimer:TimerId|null;
  declare _unsubs:(()=>void)[];
  declare _buildToken: number;
  private _pathVersions=new Map<string,number>();
  private _rebuildTimer:TimerId|null=null;
  declare _pauseHook:(()=>boolean)|null;
  declare _progressHandlers: ProgressHandler[];
  declare _stats: Stats;

        constructor() {
            this.VERSION = VERSION;

            this._debug = false;
            this._app = null;
            this._adapter = null;
            this._cfg = { enabled: true, content: true, bigrams: true, pinyin: true, debug: false };

            this._state = "idle";        // idle | building | ready | degraded
            this._progress = { done: 0, total: 0, ratio: 0, phase: "idle" };

            this._fields = new Map();    // field → FieldIndex
            this._docs = [];             // docId → {path,basename,directory,mtime,tags,aliases,...}（不含正文）
            this._pathToId = new Map();
            this._removed = new Set();   // 被删除 / 被 delta 取代的 docId

            // delta 分片：以 path → 最新文档 的形式保存，查询时与主索引合并
            // Delta shard: latest doc per path, merged into results at query time.
            this._delta = null;          // { fields:Map, docs:Map<path,doc>, order:[] }

            this._reindexQueue = new Set();
            this._refCount = 0;
            this._disposeTimer = null;
            this._unsubs = [];
            this._buildToken = 0;
            this._pauseHook = null;
            this._progressHandlers = [];
            this._stats = { buildMs: 0, lastQueryMs: 0, docs: 0, terms: 0, postings: 0 };
        }

        // ── 日志（一律有开关）/ logging, always behind a switch ───────────────
        setDebug(on: boolean): void { this._debug = !!on; }
        _log(..._args:unknown[]) { if (this._debug) { try { console.debug("[SearchIndex]", ..._args); } catch { /* 日志失败不得影响调用方 */ } } }
        _warn(..._args:unknown[]) { if (!this._debug) return; try { console.warn("[SearchIndex]", ..._args); } catch { /* ignore */ } }

        get state() { return this._state; }
        get progress() { return Object.assign({}, this._progress); }
        get stats() { return Object.assign({}, this._stats); }
        onProgress(fn: ProgressHandler): void { if (typeof fn === "function") this._progressHandlers.push(fn); }
        offProgress(fn: ProgressHandler): void { const i = this._progressHandlers.indexOf(fn); if (i >= 0) this._progressHandlers.splice(i, 1); }
        _emitProgress() { for (const fn of this._progressHandlers) { try { fn(this.progress); } catch (e) { this._warn("progress 回调抛错:", e); } } }

        /** 配置注入（幂等）；只影响后续构建 / idempotent config injection */
        setConfig(partial:IndexConfig) {
            if (!partial || typeof partial !== "object") return this._cfg;
            Object.assign(this._cfg, partial);
            if (partial.debug !== undefined) this.setDebug(partial.debug);
            return this._cfg;
        }

        /** 宿主注入 app（用于订阅 vault 事件）；引擎其余部分只认 adapter */
        attachApp(app: EngineApp) { this._app = app; this._subscribe(); return this; }

        /** 初始化：注入 adapter、订阅事件、启动后台构建（幂等）/ init (idempotent) */
        async init(adapter:IndexAdapter, cfg:IndexConfig={}) {
            if (cfg) this.setConfig(cfg);
            if (!adapter) throw new Error("init 需要 adapter");
            this._adapter = adapter;
            this._subscribe();
            if (this._state === "idle" && this._cfg.enabled !== false) await this._startBuild();
            return this;
        }

        retain() {
            this._cancelScheduledDispose();
            this._refCount++;
            return this._refCount;
        }
        release() {
            this._refCount = Math.max(0, this._refCount - 1);
            if (this._refCount === 0) this._scheduleDispose();
            return this._refCount;
        }
        // Keep the in-memory index for a grace period so closing and reopening the
        // search UI does not trigger another full build. / 关闭搜索后保留索引一小段时间，
        // 避免再次打开时全量重建。
        _scheduleDispose() {
            if (this._disposeTimer) return;
            this._disposeTimer = setTimer(() => {
                this._disposeTimer = null;
                if (this._refCount === 0) this.dispose();
            }, 30000);
        }
        _cancelScheduledDispose() {
            if (this._disposeTimer) { clearTimer(this._disposeTimer); this._disposeTimer = null; }
        }
        dispose() {
            this._cancelScheduledDispose();
            clearTimer(this._rebuildTimer);this._rebuildTimer=null;
            this._buildToken++;
            this._pathVersions.clear();
            for (const un of this._unsubs) { try { un(); } catch (e) { this._warn("注销监听失败:", e); } }
            this._unsubs = [];
            this._fields = new Map();
            this._docs = [];
            this._pathToId = new Map();
            this._removed = new Set();
            this._delta = null;
            this._reindexQueue.clear();
            this._state = "idle";
            this._progress = { done: 0, total: 0, ratio: 0, phase: "idle" };
        }

        /** 构建期让路钩子：返回 true 表示「现在别干活」/ pause hook */
        setPauseHook(fn: (() => boolean) | null): void { this._pauseHook = typeof fn === "function" ? fn : null; }
        _shouldPause() { try { return this._pauseHook ? !!this._pauseHook() : false; } catch (e) { this._warn("pause hook 抛错:", e); return false; } }
        /**
         * 让出主线程。**不用 requestIdleCallback**：它带 timeout 时在忙渲染器上会一直等到超时，
         * 每批一次就把构建从 ~3s 拖到 18.6s（实测）。宏任务 setTimeout(0) 已足以让输入与滚动
         * 处理器先跑（浏览器在宏任务之间处理输入），代价是 ~1ms。
         * Yield with a macrotask. requestIdleCallback is deliberately NOT used: with a timeout it
         * waits until that timeout whenever the renderer is busy, which stretched the build from
         * ~3s to 18.6s (measured) at one yield per batch. setTimeout(0) already lets input and
         * scroll handlers run, for about a millisecond.
         */
        async _yield() {
            await new Promise<void>(resolve => setTimer(() => resolve(), 0));
            if (this._shouldPause()) await new Promise<void>(resolve => setTimer(() => resolve(), 0));
        }

        // ── vault 事件订阅 / vault event subscription ────────────────────────
        _subscribe() {
            if (this._unsubs.length || !this._app) return;
            const app = this._app;
            if (!app.vault || typeof app.vault.on !== "function") return;
            const reg = (name: string, fn: (file: {path?: string}, oldPath?: string) => void) => {
                try { const ref = app.vault.on(name, fn); this._unsubs.push(() => app.vault.offref(ref)); }
                catch (e) { this._warn(`订阅 vault.${name} 失败:`, e); }
            };
            reg("modify", (f: {path?: string}) => { if (f && f.path) this.queueReindex([f.path]); });
            reg("create", (f: {path?: string}) => { if (f && f.path) this.addPaths([f.path]).catch(e => this._warn("create 增量失败:", e)); });
            reg("delete", (f: {path?: string}) => { if (f && f.path) this.removePaths([f.path]); });
            reg("rename", (f: {path?: string}, oldPath: string) => {
                if (oldPath) this.removePaths([oldPath]);
                if(f?.path&&this._adapter){
                    // Folder events need every descendant, not an unindexable folder path.
                    // 文件夹事件须处理全部子文件，而非不可索引的目录本身。
                    const path=f.path;
                    const paths=this._adapter.fileFor(path)?[path]:this._adapter.listFiles().filter(file=>file.path.startsWith(path+'/')).map(file=>file.path);
                    this.addPaths(paths).catch(e=>this._warn('rename 增量失败:',e));
                }
            });
            this._log("已订阅 vault 事件");
        }

        // ── 分词 / tokenization ──────────────────────────────────────────────
        /**
         * 索引侧分词 → { words, bigrams, derived }
         * 中文保留单字及可选 bigram，避免漏掉词尾和独立字；拉丁词条整词收录。
         * 拼音词条单列在 derived 中：它们参与检索，但不计入 BM25 的字段长度（派生词不是原文长度）。
         * CJK unigrams cover terminal/isolated characters; optional bigrams rank phrases.
         * Pinyin terms live in `derived`, so they are searchable without inflating the BM25
         * field length — a transliteration is not text the author wrote.
         */
        _tokenizeForIndex(text: string, useBigrams: boolean, usePinyin = false): TokenizeIndexResult {
            const words = new Map<string, number>();
            const bigrams: Map<number, number> | null = useBigrams ? new Map<number, number>() : null;
            const derived: Map<string, number> | null = usePinyin ? new Map<string, number>() : null;
            if (!text) return { words, bigrams, derived: derived || undefined };

            if(text.length>4*1024*1024)throw new Error('Index field exceeds temporary memory budget');
            let t = String(text);
            if (t.indexOf("data:") !== -1) t = t.replace(BASE64_RE, " ");
            if (t.indexOf("```") !== -1 || t.indexOf("~~~") !== -1) t = t.replace(FENCED_CODE_RE, " ");
            t = normalizeText(t);

            const parts = t.split(TOKEN_SPLIT_RE);
            for (let i = 0; i < parts.length; i++) {
                if(words.size+(bigrams?.size||0)+(derived?.size||0)>MAX_INDEX_TERMS)throw new Error('Index vocabulary exceeds memory budget');
                const tok = parts[i];
                if (!tok) continue;
                if (hasCJK(tok)) {
                    for(const term of mixedScriptTerms(tok))if(term.length<=MAX_TOKEN_CHARS)words.set(term,(words.get(term)||0)+1);
                    if (derived) addPinyinTerms(tok, derived);
                    if (!bigrams) continue;
                    // 只对相邻的两个 CJK 码元建 bigram：跨拉丁/数字的 bigram（如「文s」）是噪声，
                    // 查询侧也按同一规则生成。Only adjacent CJK code units form a bigram; pairs
                    // crossing Latin/digits are noise, and queries use the same rule.
                    for (let k = 0; k + 1 < tok.length; k++) {
                        const c1 = tok.charCodeAt(k), c2 = tok.charCodeAt(k + 1);
                        if (!isCJKChar(c1) || !isCJKChar(c2) || isSurrogate(c1) || isSurrogate(c2)) continue;
                        const key = packBigram(c1, c2);
                        bigrams.set(key, (bigrams.get(key) || 0) + 1);
                    }
                } else if (tok.length <= MAX_TOKEN_CHARS) {
                    words.set(tok, (words.get(tok) || 0) + 1);
                }
            }
            return { words, bigrams, derived: derived || undefined };
        }

        /**
         * 查询侧分词 → 组（组内 AND、组间 OR）
         * 严格模式为每个 token 生成多种解释：原文词、连写拼音、首字母；解释之间 OR，
         * 解释内部 AND。宽松模式仍用于中文召回兜底：中文 bigram 各自成组（组间 OR）。
         * Strict mode produces alternative interpretations per token (literal word, run-on
         * pinyin, initials): OR across interpretations, AND inside each. Loose mode remains the
         * CJK recall fallback where each CJK bigram becomes its own OR group.
         */
        _tokenizeQuery(raw: string, useBigrams: boolean, loose: boolean): TokenizeQueryResult {
            const rawStr = raw == null ? "" : raw;
            const tags: string[] = [];
            let m: RegExpExecArray | null;
            HASHTAG_RE.lastIndex = 0;
            while ((m = HASHTAG_RE.exec(rawStr)) !== null) { if (m[2]) tags.push(m[2].toLowerCase()); }

            const norm = normalizeText(rawStr).trim();
            if (!norm) return { groups: [], tokens: [], tags, raw: norm, loose: !!loose };
            const usePinyin = this._cfg.pinyin !== false;

            /** 单个 token → CJK 短语词条 + 拉丁/数字词条（一个 AND 组的原始材料）。
             *  CJK 短语在启用 bigram 时要求相邻两字；关闭时退化为逐字 AND。 */
            const splitTerms = (tok: string): { cjk: QueryTerm[]; latin: QueryTerm[] } => {
                const cjk: QueryTerm[] = [], latin: QueryTerm[] = [];
                for (const run of scriptRuns(tok)) {
                    if (run.cjk) {
                        if (run.text.length === 1) { cjk.push({type:"word", key:run.text, text:tok}); continue; }
                        if (useBigrams) {
                            for (let k = 0; k + 1 < run.text.length; k++) {
                                const c1 = run.text.charCodeAt(k), c2 = run.text.charCodeAt(k + 1);
                                if (!isCJKChar(c1) || !isCJKChar(c2) || isSurrogate(c1) || isSurrogate(c2)) continue;
                                cjk.push({type:"bigram", key:packBigram(c1, c2), text:tok});
                            }
                        } else {
                            for (const ch of run.text) if (!isSurrogate(ch.charCodeAt(0))) cjk.push({type:"word", key:ch, text:tok});
                        }
                    } else {
                        // 与索引侧一致：一个非 CJK 连续段就是一个词，不按数字再切（否则
                        // abc123def 会被拆成三个必须同时出现的词）。与索引同一规则。
                        // Match the index: one non-CJK run is one word; splitting on digits
                        // would require abc + 123 + def to all exist separately.
                        if (run.text.length <= MAX_TOKEN_CHARS) latin.push({type:"word", key:run.text, text:tok});
                    }
                }
                return {cjk, latin};
            };

            /** 拼音解释：完整音节两两配对优先，末尾残音用前缀，纯辅音首字母兜底。
             *  Pinyin interpretations: adjacent syllable pairs first, a trailing partial as a
             *  prefix, and initial pairs only for consonant-only tokens without a syllable
             *  reading (so English words like "test" never turn into initials). */
            const pinyinVariants = (tok: string): QueryTerm[][] => {
                if (!usePinyin || tok.length < 2 || !/^[a-z]+$/.test(tok)) return [];
                const out: QueryTerm[][] = [];
                const {complete, partial} = segmentPinyin(tok);
                for (const seg of complete) {
                    if (seg.length === 1) out.push([{type:"pinyin", key:seg[0], text:tok, prefix:true}]);
                    else {
                        const terms: QueryTerm[] = [];
                        for (let i = 0; i + 1 < seg.length; i++) terms.push({type:"pinyin", key:seg[i] + seg[i+1], text:tok});
                        if (terms.length) out.push(terms);
                    }
                }
                if (partial) {
                    const {syllables, rest} = partial;
                    const terms: QueryTerm[] = [];
                    for (let i = 0; i + 1 < syllables.length; i++) terms.push({type:"pinyin", key:syllables[i] + syllables[i+1], text:tok});
                    const key = syllables.length ? syllables[syllables.length-1] + rest : rest;
                    terms.push({type:"pinyin", key, text:tok, prefix:true});
                    // 打字过程中保留「已完整音节」的宽解释，让 中文 在输入 zhongwens 时仍可见。
                    // Keep the complete-syllable reading while typing so 中文 stays visible for
                    // "zhongwens" before the next syllable is finished.
                    if (syllables.length >= 2) {
                        const broad: QueryTerm[] = [];
                        for (let i = 0; i + 1 < syllables.length; i++) broad.push({type:"pinyin", key:syllables[i] + syllables[i+1], text:tok});
                        out.push(broad);
                    }
                    out.push(terms);
                }
                if (!complete.length && !partial && tok.length <= 6 && /^[bcdfghjklmnpqrstvwxyz]+$/.test(tok)) {
                    const initials: QueryTerm[] = [];
                    for (let i = 0; i + 1 < tok.length; i++) initials.push({type:"pinyinInitial", key:tok[i] + tok[i+1], text:tok});
                    if (initials.length) out.push(initials);
                }
                const seen = new Set<string>(), unique: QueryTerm[][] = [];
                for (const terms of out) {
                    if (!terms.length || terms.length > 31) continue;
                    const key = terms.map(term => term.type + ":" + term.key).join("|");
                    if (seen.has(key)) continue;
                    seen.add(key); unique.push(terms);
                    if (unique.length >= PINYIN_MAX_VARIANTS) break;
                }
                return unique;
            };

            /** 单个 token 的所有解释；解释之间 OR。 */
            const variantsFor = (tok: string): QueryTerm[][] => {
                if (!tok) return [];
                if (!hasCJK(tok)) {
                    const out: QueryTerm[][] = [];
                    if (tok.length <= MAX_TOKEN_CHARS) out.push([{type:"word", key:tok, text:tok}]);
                    out.push(...pinyinVariants(tok));
                    // 数字与拼音连写（2026nian）按「数字词 + 拼音词」解释；整词解释仍在上面。
                    // Run-on digits + pinyin ("2026nian") gets a digits + pinyin interpretation;
                    // the whole-token literal interpretation above remains available.
                    const alnum = /^(\d+)([a-z]+)$/.exec(tok) || /^([a-z]+)(\d+)$/.exec(tok);
                    if (alnum) {
                        const digits = /^\d/.test(tok) ? alnum[1] : alnum[2];
                        const letters = /^\d/.test(tok) ? alnum[2] : alnum[1];
                        const py = pinyinVariants(letters);
                        if (py.length) out.push([{type:"word", key:digits, text:tok}, ...py[0]]);
                    }
                    return out;
                }
                const {cjk, latin} = splitTerms(tok);
                const all = [...cjk, ...latin];
                return all.length ? [all] : [];
            };

            /** 严格：token 解释的组合（组间 OR）；宽松：拉丁词合成一组，中文 bigram 各自成组。 */
            const groupsFor = (tokens: string[]): QueryGroup[] => {
                if (!loose) {
                    // 解释之间 OR，解释内部 AND；组合数设上限，避免多 token 查询指数膨胀。
                    // OR across interpretations, AND inside each; cap the cross-product.
                    let combos: QueryTerm[][] = [[]];
                    for (const tok of tokens) {
                        const variants = variantsFor(tok);
                        if (!variants.length) continue;
                        const next: QueryTerm[][] = [];
                        for (const combo of combos) {
                            for (const variant of variants) {
                                next.push([...combo, ...variant]);
                                if (next.length >= 16) break;
                            }
                            if (next.length >= 16) break;
                        }
                        combos = next;
                    }
                    return combos.filter(combo => combo.length && combo.length <= 31);
                }
                const latin: QueryTerm[] = [], singletons: QueryTerm[][] = [];
                for (const tok of tokens) {
                    const {cjk, latin: words} = splitTerms(tok);
                    latin.push(...words);
                    for (const term of cjk) singletons.push([term]);
                }
                const out: QueryGroup[] = [];
                if (latin.length) out.push(latin);
                out.push(...singletons);
                return out;
            };

            const splitTokens = norm.split(TOKEN_SPLIT_RE).filter(Boolean);
            const groups = groupsFor(splitTokens);
            // 组C：连字符再切分。必须从「按空白切」的原始词出发 —— 标点切分已经把连字符吃掉，
            // 若从 splitTokens 出发，组C 会与组A 完全同构，等于把每个文档的分数整体翻倍（白做功）。
            // Group C re-splits on hyphens and must start from whitespace-split tokens: the
            // punctuation splitter already removes hyphens, so deriving group C from splitTokens
            // would make it identical to group A and silently double every score.
            const rawTokens = norm.split(/\s+/).filter(Boolean);
            if (rawTokens.some(t => t.indexOf("-") !== -1)) {
                const hy: string[] = [];
                for (const t of rawTokens) { if (t.indexOf("-") !== -1) hy.push(...t.split("-").filter(Boolean)); else hy.push(t); }
                const extra = groupsFor(hy);
                const key = (gs: QueryGroup[]) => JSON.stringify(gs.map(g => g.map(term => term.key !== undefined ? term.key : term.terms?.map(x => x.key))));
                if (extra.length && key(extra) !== key(groups)) groups.push(...extra);
            }
            return { groups, tokens: splitTokens, tags, raw: norm, loose: !!loose };
        }

        // ── 文档抽取 / document extraction ───────────────────────────────────
        _extractDoc(file:IndexFile, meta:IndexMetadata, text:string):IndexDocument {
            const path = file.path;
            const idx = path.lastIndexOf("/");
            const basename = file.basename || path.slice(idx + 1).replace(/\.[^.]+$/, "");
            const directory = idx > 0 ? path.slice(0, idx) : "";

            // 标签：frontmatter 的 tags/tag + 正文标签（cache.tags 不含 frontmatter，须合并）
            const tags: string[] = [];
            if (meta) {
                const fm = meta.frontmatter || {};
                const pushTag = (v: unknown) => {
                    if (v === null || v === undefined) return;
                    const arr = Array.isArray(v) ? v : [v];
                    for (const one of arr) { const s = String(one).trim().replace(/^#/, ""); if (s) tags.push(s); }
                };
                pushTag(fm.tags); pushTag(fm.tag);
                if (Array.isArray(meta.tags)) for (const t of meta.tags) { if (t && t.tag) tags.push(String(t.tag).replace(/^#/, "")); }
            }
            const aliases: string[] = [];
            // Native CachedMetadata stores aliases in frontmatter; custom adapters may
            // also expose the normalized top-level field. / 兼容宿主缓存与自定义适配器。
            for(const raw of [meta?.aliases,meta?.frontmatter?.aliases]){
                for(const value of Array.isArray(raw)?raw:[raw])if(typeof value==='string'&&value.trim()&&!aliases.includes(value.trim()))aliases.push(value.trim());
            }

            const h1: string[] = [], h2: string[] = [], h3: string[] = [];
            if (meta && Array.isArray(meta.headings)) {
                for (const h of meta.headings) {
                    if (!h || !h.heading) continue;
                    if (h.level === 1) h1.push(h.heading);
                    else if (h.level === 2) h2.push(h.heading);
                    else if (h.level === 3) h3.push(h.heading);
                }
            }

            return {
                path, basename, directory,
                mtime: (file.stat && file.stat.mtime) || 0,
                aliases, tags,
                // 索引用的标签文本：数组直接进分词器会变成 "a,b" 这种伪词条
                // Tag text for indexing — passing the raw array would tokenize as "a,b".
                tagsText: tags.join(" "),
                aliasesText: aliases.join(" "),
                headings1: h1.join(" "), headings2: h2.join(" "), headings3: h3.join(" "),
                content: text || ""
            };
        }

        /**
         * 把一个字段的分词结果写进构建器。
         * 字段长度取「去重后的词条数」而非出现次数 —— MiniSearch 的 fieldLength 是
         * `new Set(tokens).size`，BM25 的长度归一化依赖它；用出现次数会让长度偏大、
         * 分数整体漂移（实测 3% 量级）。词频仍按真实出现次数记录。
         * Write one field's tokens into the builders. The field length is the number of UNIQUE
         * terms, not occurrences: MiniSearch's fieldLength is `new Set(tokens).size` and BM25's
         * length normalisation depends on it (using occurrences shifted every score by ~3%).
         * Term frequencies still record true occurrence counts.
         */
        _flushTokens(builders: Record<string, FieldBuilder>, docId: number, field: string, words: Map<string, number>, bigrams: Map<number, number> | null, derived?: Map<string, number>) {
            const b = builders[field];
            if (!b) return;
            // 派生的拼音词条参与检索，但不计入字段长度：它们不是作者写下的原文。
            // Derived pinyin terms are searchable but excluded from field length — they are
            // not text the author wrote.
            const len = words.size + (bigrams ? bigrams.size : 0);
            for (const [key, tf] of words) b.addWord(key, docId, tf);
            if (derived) for (const [key, tf] of derived) b.addWord(key, docId, tf);
            if (bigrams) for (const [key, tf] of bigrams) b.addBigram(key, docId, tf);
            if (len) b.addLength(docId, len);
        }

        /** 把一篇文档的某些字段写进构建器 / write selected fields of one doc into builders */
        _indexFields(builders: Record<string, FieldBuilder>, docId: number, doc: IndexDocument, useBigrams: boolean, onlyFields: string[] | null) {
            const fields = onlyFields || Object.keys(builders);
            for (const field of fields) {
                // 数组型字段（tags/aliases）走各自的文本形态 / array-valued fields use their text form
                const text = field==='basename'&&!/\.md$/i.test(doc.path)?doc.path.slice(doc.path.lastIndexOf('/')+1):field === "tags" ? doc.tagsText : (field === "aliases" ? (doc.aliasesText || doc.aliases) : (doc as unknown as Record<string, unknown>)[field]) as string;
                // Attachment extensions are searchable names, not body content.
                // 附件后缀属于可搜索文件名；原始 basename 和正文索引保持各自语义。
                if (!text) continue;
                // 拼音只进名称类字段；正文拼音会让索引体积失控，也不是用户的主要预期。
                // Pinyin is limited to name-like fields; body pinyin would explode the index and
                // is not what users expect from a name search.
                const usePinyin = this._cfg.pinyin !== false && PINYIN_FIELDS.indexOf(field) !== -1;
                const t = this._tokenizeForIndex(text, useBigrams, usePinyin);
                this._flushTokens(builders, docId, field, t.words, t.bigrams, t.derived);
            }
        }

        _newBuilders(fieldList: string[], docCount: number): Record<string, FieldBuilder> {
            const b: Record<string, FieldBuilder> = {};
            for (const f of fieldList) b[f] = new FieldBuilder(docCount);
            return b;
        }
        _enabledFields() {
            const fields = META_FIELDS.slice();
            if (this._cfg.content !== false) fields.push(CONTENT_FIELD);
            return fields;
        }

        // ── 构建 / build ─────────────────────────────────────────────────────
        _indexesBody(file:IndexFile):boolean {
            return this._cfg.content!==false&&(file.extension?file.extension.toLowerCase()==='md':/\.md$/i.test(file.path));
        }
        _excludedPath(path:string):boolean {
            try{return !!this._adapter.isExcluded?.(path);}
            catch(error){this._warn(`isExcluded 抛错 ${path}:`,error);return false;}
        }
        _checkBudget(builders:Record<string,FieldBuilder>):void {
            let terms=0,postings=0,derivedTerms=0,derivedPostings=0;
            for(const builder of Object.values(builders)){
                terms+=builder.termCount;postings+=builder.postingCount;
                derivedTerms+=builder.derivedTermCount;derivedPostings+=builder.derivedPostingCount;
            }
            // 拼音词条与 posting 使用独立上限：达到上限说明名称类字段异常庞大，让索引降级比
            // 让主体词表被拼音挤爆更安全；主体预算按扣除拼音后的数量计算。
            // Pinyin terms and postings have their own caps; the main budget is computed after
            // subtracting them, so transliterations never push a healthy index into fallback.
            if(terms-derivedTerms>MAX_INDEX_TERMS||derivedTerms>MAX_PINYIN_TERMS
                ||postings-derivedPostings>MAX_INDEX_POSTINGS||derivedPostings>MAX_PINYIN_POSTINGS)
                throw new Error('Index memory budget exceeded; using bounded live search');
        }
        _degrade(error:unknown):void {
            this._buildToken++;clearTimer(this._rebuildTimer);this._rebuildTimer=null;this._reindexQueue.clear();
            this._fields=new Map();this._docs=[];this._pathToId.clear();this._delta=null;
            this._stats={...this._stats,docs:0,terms:0,postings:0,fallback:true};
            this._state='degraded';this._progress.phase='degraded';this._emitProgress();
            this._warn('索引达到内存预算或构建失败，回退实时扫描:',error);
        }
        async _startBuild() {
            const token = ++this._buildToken;
            clearTimer(this._rebuildTimer);this._rebuildTimer=null;this._pathVersions.clear();
            this._state = "building";
            const t0 = now();
            try {
                // Exclusions precede budgets: skipped bodies must never force fallback.
                // 排除先于内存预算，不读取的正文不应使索引降级。
                const files = (this._adapter.listFiles() || []).filter(f => f && f.path&&!this._excludedPath(f.path));
                const useBigrams = this._cfg.bigrams !== false;
                const fieldList = this._enabledFields();
                const builders = this._newBuilders(fieldList, files.length);


                // 先占位，保证 docId 与文件下标一致（跳过的文件留空槽）
                this._docs = new Array<IndexDocument>(files.length);
                // Reserve IDs before awaiting reads so delete/modify can invalidate them.
                // 读取前预留 ID，让读取期间的删除和修改也能使基础快照失效。
                this._pathToId = new Map(files.map((file,index)=>[file.path,index]));
                this._removed = new Set();
                this._delta = null;

                this._progress = { done: 0, total: files.length, ratio: 0, phase: "reading" };
                this._emitProgress();

                let sliceStart = now(), inSlice = 0;
                // Small known files keep throughput; large/unknown files share an 8 MiB batch.
                // 小文件保持吞吐，大文件或大小未知的文件限制批次体积与并发。
                const READ_BATCH=16,BATCH_BYTES=8*1024*1024;
                for(let base=0;base<files.length;){
                    if(token!==this._buildToken)return;
                    const start=base,batch:IndexFile[]=[];let bytes=0,large=0;
                    while(base<files.length&&batch.length<READ_BATCH){
                        const file=files[base],size=this._indexesBody(file)?file.stat?.size:0;
                        const weight=size===undefined?4*1024*1024:Math.max(0,size);
                        const big=size===undefined||size>256*1024;
                        if(batch.length&&(bytes+weight>BATCH_BYTES||big&&large>=2))break;
                        if(weight>32*1024*1024)throw new Error('Index input exceeds full-text read budget');
                        batch.push(file);base++;bytes+=weight;if(big)large++;
                    }
                    const loaded = await Promise.all(batch.map(async (file, k) => {
                        const idx = start + k;
                        const excluded=this._excludedPath(file.path);
                        if (excluded) return { idx, excluded: true };
                        const retry=()=>{if(token===this._buildToken&&this._adapter?.fileFor(file.path))this.queueReindex([file.path]);};
                        let text = "", meta: IndexMetadata | null = null;
                        try { if(this._indexesBody(file))text = await this._adapter.readText(file.path); }
                        catch (e) { this._warn(`读取失败，稍后重试 ${file.path}:`, e);retry(); }
                        try { meta = this._adapter.getMeta ? this._adapter.getMeta(file.path) : null; }
                        catch (e) { this._warn(`元数据读取失败 ${file.path}:`, e);retry(); }
                        return { idx, file, text, meta };
                    }));
                    if (token !== this._buildToken) return;

                    for (const item of loaded) {
                        if (item.excluded||this._removed.has(item.idx)) { this._removed.add(item.idx); continue; }
                        const i = item.idx, file = item.file, text = item.text;
                        const doc = this._extractDoc(file, item.meta, text);
                        this._docs[i] = doc;
                        this._pathToId.set(doc.path, i);

                        if (text && text.length > BIG_FILE && this._cfg.content !== false) {
                            // 长文：按块分词，块间让出主线程；词频与「去重词条数」在整篇范围内合并，
                            // 否则分块会把同一词条重复计入字段长度。Large notes are tokenized in
                            // slices (yielding between them) but merged per document first, so
                            // neither term frequency nor the unique-term length is counted twice.
                            const accWords = new Map<string, number>(), accBigrams: Map<number, number> | null = useBigrams ? new Map<number, number>() : null;
                            for (let c = 0; c < text.length; c += BIG_FILE_CHUNK) {
                                const t = this._tokenizeForIndex(text.slice(c, c + BIG_FILE_CHUNK), useBigrams);
                                for (const [k2, v] of t.words) accWords.set(k2, (accWords.get(k2) || 0) + v);
                                if (accBigrams && t.bigrams) for (const [k2, v] of t.bigrams) accBigrams.set(k2, (accBigrams.get(k2) || 0) + v);
                                if(accWords.size+(accBigrams?.size||0)>MAX_INDEX_TERMS)throw new Error('Document exceeds index memory budget');
                                if (token !== this._buildToken) return;
                                await this._yield();
                            }
                            this._flushTokens(builders, i, CONTENT_FIELD, accWords, accBigrams);
                            this._indexFields(builders, i, doc, useBigrams, META_FIELDS);
                        } else {
                            this._indexFields(builders, i, doc, useBigrams, null);
                        }
                        // 正文不驻留：摘要是由宿主对有展示的少数几篇再读一次
                        // Full text is not retained — the host re-reads the few files it displays.
                        doc.content = "";
                        this._checkBudget(builders);
                    }

                    inSlice += batch.length;
                    if (now() - sliceStart > SLICE_MS || inSlice >= MAX_DOCS_PER_SLICE) {
                        this._progress = { done: base, total: files.length, ratio: Math.min(1, base / files.length), phase: "reading" };
                        this._emitProgress();
                        await this._yield();
                        inSlice = 0; sliceStart = now();
                    }
                }

                if (token !== this._buildToken) return;
                this._progress = { done: files.length, total: files.length, ratio: 1, phase: "indexing" };
                this._emitProgress();
                await this._yield();

                const frozen = new Map<string, FieldIndex>();
                for (const field of fieldList) {
                    if (token !== this._buildToken) return;
                    frozen.set(field, builders[field].freeze());
                    await this._yield();
                }
                if (token !== this._buildToken) return;

                this._fields = frozen;
                this._state = "ready";
                this._stats.buildMs = Math.round(now() - t0);
                this._stats.docs = this._docs.length;
                let terms = 0, postings = 0;
                for (const f of this._fields.values()) { terms += f.termCount; postings += f.postings.length; }
                this._stats.terms = terms; this._stats.postings = postings;
                this._progress = { done: files.length, total: files.length, ratio: 1, phase: "ready" };
                this._emitProgress();
                this._log(`索引完成：${this._stats.docs} 篇 / ${terms} 词条 / ${postings} postings / ${this._stats.buildMs}ms`);
            } catch (e) {
                if(token!==this._buildToken)return;
                this._degrade(e);
            }
        }
        async rebuild() { return this._startBuild(); }

        // ── 增量维护 / incremental maintenance ───────────────────────────────
        /** modify → 只入队（打字期间不重建）/ queue only, never rebuild mid-typing */
        queueReindex(paths: string[]) { for (const p of paths) if (p) this._reindexQueue.add(p); }
        get pendingReindex() { return this._reindexQueue.size; }

        async flushReindex() {
            if (!this._reindexQueue.size) return;
            const paths = [...this._reindexQueue];
            this._reindexQueue.clear();
            await this._applyDelta(paths);
        }
        async addPaths(paths: string[]): Promise<void> { return this._applyDelta(paths); }

        removePaths(paths: string[]) {
            const known=new Set([...this._pathToId.keys(),...this._delta?.docs.keys()||[],...this._pathVersions.keys()]);
            const affected=new Set([...paths,...[...known].filter(path=>paths.some(parent=>path===parent||path.startsWith(parent+'/')))]);
            for (const p of affected) {
                this._pathVersions.set(p,(this._pathVersions.get(p)||0)+1);
                const id = this._pathToId.get(p);
                if (id !== undefined) { this._removed.add(id); this._pathToId.delete(p); }
                if (this._delta && this._delta.docs.has(p)) this._delta.docs.delete(p);
                this._reindexQueue.delete(p);
            }
            if (this._delta) this._rebuildDelta();
        }

        /** 重新读取这些路径并写入 delta 分片 / re-read paths into the delta shard */
        async _applyDelta(paths: string[]) {
            if (!this._adapter || this._state === "idle"||this._state==="degraded") return;
            const token=this._buildToken;
            const versions=new Map([...new Set(paths)].map(path=>{const version=(this._pathVersions.get(path)||0)+1;this._pathVersions.set(path,version);return [path,version];}));
            if (!this._delta) this._delta = { fields: new Map<string, FieldIndex>(), docs: new Map<string, IndexDocument>() };
            let pendingCharacters=0;
            for (const [p,version] of versions) {
                if(token!==this._buildToken||this._state==='idle'||this._state==='degraded')return;
                const file = this._adapter.fileFor ? this._adapter.fileFor(p) : null;
                if (!file||this._excludedPath(p)) { this.removePaths([p]); continue; }
                if(this._indexesBody(file)&&(file.stat?.size||0)>32*1024*1024){this._degrade(new Error('Index input exceeds full-text read budget'));return;}
                let text = "", meta: IndexMetadata | null = null;
                try { if(this._indexesBody(file))text = await this._adapter.readText(p); } catch (e) {
                    this._warn(`增量读取失败 ${p}:`, e);
                    if(token===this._buildToken&&this._pathVersions.get(p)===version&&this._adapter.fileFor(p))this.queueReindex([p]);
                    continue;
                }
                if(token!==this._buildToken||this._state==='idle')return;
                if(this._pathVersions.get(p)!==version)continue;
                if(!this._adapter.fileFor(p)){this.removePaths([p]);continue;}
                try { meta = this._adapter.getMeta ? this._adapter.getMeta(p) : null; } catch (e) {
                    this._warn(`增量元数据失败 ${p}:`, e);
                    // Keep the committed snapshot until this transient metadata read recovers.
                    // 元数据暂时失败时保留已提交快照，并等待下次刷新重试。
                    if(token===this._buildToken&&this._pathVersions.get(p)===version&&this._adapter.fileFor(p))this.queueReindex([p]);
                    continue;
                }
                if(token!==this._buildToken||this._state==='idle')return;
                const doc = this._extractDoc(file, meta, text);
                this._delta.docs.set(p, doc);
                pendingCharacters+=text.length;
                if(pendingCharacters>4*1024*1024){this._rebuildDelta();pendingCharacters=0;if(this._state==='degraded')return;}
                const oldId = this._pathToId.get(p);
                if (oldId !== undefined) this._removed.add(oldId);   // 主索引里的旧版本作废
            }
            this._rebuildDelta();
            if(this._state==='degraded')return;
            const live = this._delta.docs.size;
            if (live > DELTA_MAX_DOCS) {
                this._log(`delta 达 ${live} 篇，转后台完整重建`);
                if(!this._rebuildTimer)this._rebuildTimer=setTimer(()=>{
                    this._rebuildTimer=null;
                    if(token===this._buildToken&&this._state!=='idle')void this.rebuild().catch(e=>this._warn('重建失败:',e));
                },0);
            }
        }

        /** delta 分片整体重建（文档数很小，代价可忽略）/ rebuild the tiny delta shard */
        _rebuildDelta() {
            if (!this._delta) return;
            const docs = [...this._delta.docs.values()];
            if (!docs.length) { this._delta.fields = new Map<string, FieldIndex>(); return; }
            const useBigrams = this._cfg.bigrams !== false;
            const fieldList = this._enabledFields();
            const builders = this._newBuilders(fieldList, docs.length);
            try{for (let i = 0; i < docs.length; i++) {
                // Keep token counts, not full bodies, so later delta rebuilds retain earlier notes.
                const doc=docs[i];
                if(!doc.contentTokens)doc.contentTokens=this._tokenizeForIndex(doc.content,useBigrams);
                this._indexFields(builders,i,doc,useBigrams,fieldList.filter(field=>field!==CONTENT_FIELD));
                if(fieldList.includes(CONTENT_FIELD))this._flushTokens(builders,i,CONTENT_FIELD,doc.contentTokens.words,doc.contentTokens.bigrams);
                docs[i].content = "";   // 正文不驻留 / do not retain full text
                this._checkBudget(builders);
            }}catch(error){this._degrade(error);return;}
            const frozen = new Map<string, FieldIndex>();
            for (const f of fieldList) frozen.set(f, builders[f].freeze());
            this._delta.fields = frozen;
        }

        // ── 打分 / scoring ───────────────────────────────────────────────────
        /**
         * 对一组字段索引打分，返回按 docId 的累计分。
         * 组内 AND 用位掩码判定：一个文档必须命中组内**每一个**查询词才算命中该组；
         * 组间 OR 用求和合并（与 MiniSearch 的 combineWith 语义一致）。
         * Score one set of field indexes. AND inside a group is enforced with a per-token bitmask
         * (a doc must match every token of the group); groups combine by summing scores, matching
         * MiniSearch's combineWith semantics.
         * @returns {{name:Float32Array, content:Float32Array, hits:number[]}}
         */
        _scoreFields(fields: Map<string, FieldIndex>, docCount: number, q: TokenizeQueryResult, removed: Set<number>, idfN: number, prefixEnabled: boolean) {
            const name = new Float32Array(docCount);
            const content = new Float32Array(docCount);
            const groupName = new Float32Array(docCount);
            const groupContent = new Float32Array(docCount);
            const mask = new Uint32Array(docCount);
            const hits: number[] = [];
            const seen = new Uint8Array(docCount);
            const N = idfN || (fields.get(CONTENT_FIELD) || fields.get(META_FIELDS[0]) || { docCount }).docCount || 1;

            for (const group of q.groups) {
                if (!group.length || group.length > 31) continue;
                const fullMask = (1 << group.length) - 1;
                const touched: number[] = [];

                for (let ti = 0; ti < group.length; ti++) {
                    const isLast = (ti === group.length - 1) && prefixEnabled !== false;
                    const bit = 1 << ti;
                    for (const [field, fi] of fields) {
                        const weight = (FIELD_WEIGHTS as Record<string, number>)[field] || 1;
                        const avg = fi.avgLen || 1;   // 空字段不会命中，这里只防除零 / divisor guard
                        const isMeta = META_FIELDS.indexOf(field) !== -1;
                        let budget = MAX_SCAN_POSTINGS;

                        const applyTerm = (termIndex: number, termWeight: number) => {
                            if (termIndex < 0) return;
                            const df = fi.df[termIndex];
                            if (!df) return;
                            const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
                            const from = fi.termOffset[termIndex], to = fi.termOffset[termIndex + 1];
                            budget -= (to - from);
                            for (let p = from; p < to; p++) {
                                const packed = fi.postings[p];
                                const docId = packed >>> DOC_ID_SHIFT;
                                if (docId >= docCount || removed.has(docId)) continue;
                                const tf = packed & 0xFF;
                                const len = fi.docLen[docId] || 1;
                                const s = idf * (D + (tf * (K1 + 1)) / (tf + K1 * (1 - B + B * (len / avg)))) * weight * termWeight;
                                if (isMeta) groupName[docId] += s; else groupContent[docId] += s;
                                if ((mask[docId] & bit) === 0) {
                                    if (mask[docId] === 0) touched.push(docId);
                                    mask[docId] |= bit;
                                }
                            }
                        };

                        for (const term of this._expandTerm(fi, group[ti], isLast)) {
                            if (budget <= 0) break;
                            applyTerm(term.termIndex, term.weight);
                        }
                    }
                }

                // 组内 AND 判定 → 并入总分 / enforce the AND, then fold into the totals
                for (const docId of touched) {
                    if ((mask[docId] & fullMask) === fullMask) {
                        name[docId] += groupName[docId];
                        content[docId] += groupContent[docId];
                        if (!seen[docId]) { seen[docId] = 1; hits.push(docId); }
                    }
                    mask[docId] = 0; groupName[docId] = 0; groupContent[docId] = 0;   // 复位供下一组复用
                }
            }
            return { name, content, hits };
        }

        /**
         * 单词条展开：精确命中 + （仅组内最后一个词的）前缀/中文首字区间展开
         * Expand one query term: exact, plus prefix (last token of a group only) and the CJK
         * first-code-unit range, which is this engine's equivalent of a CJK prefix search.
         */
        _expandTerm(fi: FieldIndex, term: QueryTerm, isLast: boolean): Array<{termIndex: number; weight: number}> {
            const out: Array<{termIndex: number; weight: number}> = [];
            if (!term) return out;
            if (term.type === "word") {
                const key = term.key as string;
                const exact = fi.lookupWord(key);
                if (exact >= 0) out.push({ termIndex: exact, weight: 1 });
                if (isLast && key.length >= MIN_PREFIX_LEN) {
                    const [from, to] = fi.prefixRange(key);
                    const cap = Math.min(to, from + MAX_PREFIX_TERMS);
                    for (let i = from; i < cap; i++) {
                        if (i === exact) continue;
                        const extra = fi.wordKeys[i].length - key.length;
                        out.push({ termIndex: i, weight: PREFIX_WEIGHT * key.length / (key.length + 0.3 * Math.max(0, extra)) });
                    }
                }
            } else if (term.type === "bigram") {
                const idx = fi.lookupBigram(term.key as number);
                if (idx >= 0) out.push({ termIndex: idx, weight: 1 });
            } else if (term.type === "pinyin") {
                // 拼音词条在独立命名空间里，按全拼（或末尾残音前缀）展开。
                // Pinyin terms live in their own namespace; match the full spelling or a
                // trailing partial prefix.
                const key = PINYIN_PREFIX + (term.key as string);
                const exact = fi.lookupWord(key);
                if (exact >= 0) out.push({ termIndex: exact, weight: PINYIN_TERM_WEIGHT });
                if (term.prefix) {
                    const [from, to] = fi.prefixRange(key);
                    const cap = Math.min(to, from + MAX_PREFIX_TERMS);
                    for (let i = from; i < cap; i++) {
                        if (i === exact) continue;
                        const extra = fi.wordKeys[i].length - key.length;
                        out.push({ termIndex: i, weight: PINYIN_PREFIX_WEIGHT * key.length / (key.length + 0.3 * Math.max(0, extra)) });
                    }
                }
            } else if (term.type === "pinyinInitial") {
                const idx = fi.lookupWord(PINYIN_INITIAL_PREFIX + (term.key as string));
                if (idx >= 0) out.push({ termIndex: idx, weight: PINYIN_INITIAL_WEIGHT });
            } else if (term.type === "cjkFirst") {
                const [from, to] = fi.bigramFirstCodeRange(term.key as number);
                const cap = Math.min(to, from + MAX_PREFIX_TERMS);
                for (let i = from; i < cap; i++) out.push({ termIndex: fi.wordCount + i, weight: 1 });
            }
            return out;
        }

        // ── 查询 / search ───────────────────────────────────────────────────
        /**
         * 打分并汇总成结果行（主索引 + delta 分片）/ score base and delta shards into result rows
         */
        _collect(q: TokenizeQueryResult, prefixEnabled: boolean):SearchHit[] {
            const n = this._docs.length;
            const corpusSize=n+(this._delta?.docs.size||0);
            const base = this._scoreFields(this._fields, n, q, this._removed, corpusSize, prefixEnabled);
            const results: SearchHit[] = [];
            for (const docId of base.hits) {
                const total = base.name[docId] + base.content[docId];
                if (total <= 0) continue;
                const d = this._docs[docId];
                if (!d) continue;
                results.push({ path: d.path, basename: d.basename, mtime: d.mtime, tags: d.tags, score: total, nameScore: base.name[docId], contentScore: base.content[docId] });
            }
            // Use a shared population at least as large as either shard's document frequency.
            if (this._delta && this._delta.fields.size && this._delta.docs.size) {
                const docs = [...this._delta.docs.values()];
                const dres = this._scoreFields(this._delta.fields, docs.length, q, new Set(), corpusSize, prefixEnabled);
                for (const docId of dres.hits) {
                    const total = dres.name[docId] + dres.content[docId];
                    if (total <= 0) continue;
                    const d = docs[docId];
                    if (!d) continue;
                    results.push({ path: d.path, basename: d.basename, mtime: d.mtime, tags: d.tags, score: total, nameScore: dres.name[docId], contentScore: dres.content[docId], isDelta: true });
                }
            }
            return results;
        }

        /**
         * 同步查询（纯计算、无 I/O）/ synchronous, I/O-free search.
         * 严格模式零命中且查询含中文时，先降级为「逐字 AND」（允许字不全部相邻），仍有零命中
         * 才用宽松模式（中文 bigram 各自成组）。逐字 AND 比 bigram OR 精确得多。
         * When the strict pass finds nothing and the query contains CJK, one character-AND pass
         * runs first (all characters must appear, adjacency optional); only if that is empty does
         * the loose bigram-OR pass run. Character-AND is far more precise than OR-ing bigrams.
         * @returns {{ready:boolean, results:Array, queryMs?:number, fallback?:boolean}}
         */
        search(rawQuery:string, opts:IndexSearchOptions={}):IndexSearchResponse {
            const o = Object.assign({ limit: 60, nameLimit: 30, contentLimit: 60 }, opts || {});
            if (this._state !== "ready") return { ready: false, results: [] };
            if (!rawQuery || !String(rawQuery).trim()) return { ready: true, results: [] };

            const t0 = now();
            const useBigrams = this._cfg.bigrams !== false;
            const prefixEnabled = o.prefix !== false;
            const q = this._tokenizeQuery(rawQuery, useBigrams, false);
            if (!q.groups.length) return { ready: true, results: [] };

            // Apply type/path constraints before the candidate limit.
            // 类型和路径过滤必须先于候选截断，避免目标附件被其它类型挤掉。
            const accepted=(hits:SearchHit[])=>o.acceptPath?hits.filter(hit=>o.acceptPath(hit.path)):hits;
            let results = accepted(this._collect(q, prefixEnabled));
            let fallback = false;
            if (!results.length && o.looseFallback !== false && q.tokens.some(hasCJK)) {
                // 第一层兜底：逐字 AND（bigram 未命中时仍要求全部汉字出现）。
                // First fallback: character AND — every character must appear, adjacency optional.
                if (useBigrams) {
                    const qChars = this._tokenizeQuery(rawQuery, false, false);
                    if (qChars.groups.length) results = accepted(this._collect(qChars, prefixEnabled));
                }
                // 第二层兜底：中文 bigram 各自成组（组间 OR），只在逐字 AND 也为空时使用。
                // Second fallback: each CJK bigram becomes its own OR group.
                if (!results.length) {
                    const qLoose = this._tokenizeQuery(rawQuery, useBigrams, true);
                    if (qLoose.groups.length) results = accepted(this._collect(qLoose, prefixEnabled));
                }
                fallback = results.length > 0;
            }
            if (!results.length) return { ready: true, results: [], queryMs: Math.round((now() - t0) * 100) / 100, total: 0 };

            // 后处理：标题匹配按「精确 > 前缀 > 中段」加权；前缀命中时查询后的字符越少倍率越高。
            // #标签 精确命中 ×100。Title matches use exact > prefix > contains; within prefix
            // matches, fewer trailing characters yield a higher multiplier.
            const titleNeedle = q.tokens.join(" ").trim();
            for (const r of results) {
                if (titleNeedle && r.basename) {
                    const boost = titleMatchBoost(normalizeText(r.basename), titleNeedle);
                    if (boost !== 1) r.score *= boost;
                }
                if (q.tags.length && r.tags) {
                    for (const t of q.tags) { if (r.tags.indexOf(t) !== -1) { r.score *= TAG_EXACT_BOOST; break; } }
                }
                r.isNameMatch = r.nameScore > 0;
                r.isContentMatch = r.contentScore > 0;
            }
            results.sort((a, b) => b.score - a.score);
            // 分数不在此处取整：取整会把相差不到 0.001 的文档顺序颠倒，也让分数失去可比性
            // Scores are NOT rounded here: rounding reorders documents that differ by <0.001 and
            // makes the values incomparable. Presentation is the host's business.
            const top = results.slice(0, o.limit);
            this._stats.lastQueryMs = Math.round((now() - t0) * 100) / 100;
            this._stats.fallback = fallback;
            return { ready: true, results: top, queryMs: this._stats.lastQueryMs, total: results.length, fallback };
        }
    }

    return new SearchIndexEngine();
}
