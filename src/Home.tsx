import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownWideNarrow,
  ArrowUpRight,
  Bell,
  Bookmark,
  BookOpen,
  ChevronDown,
  Database,
  CloudOff,
  Gem,
  LayoutGrid,
  LibraryBig,
  List,
  LoaderCircle,
  Globe,
  NotebookPen,
  PanelLeft,
  Plus,
  Radar,
  RefreshCw,
  Search,
  Settings2,
  Settings,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { Discovery } from '@/components/Discovery';
import { metrics } from '@/lib/research';
import { purge, readIndex, refreshNews, saveSettings, storageKey, storePaper } from '@/lib/store';
import {
  errorText,
  GitHub,
  MenuItem,
  Modal,
  PaperCard,
  Popup,
  tone,
  type CardActions,
} from '@/components/desk';
import {
  clearFilters,
  Editor,
  FilterPanel,
  PreferencesPanel,
  toggle,
  type Filters,
} from '@/components/forms';
import { Reader } from '@/components/reader';
import {
  byId,
  defaults,
  emptyFeed,
  hasNote,
  quality,
  samePaper,
  scoreOf,
  topics,
  yearOf,
  type Paper,
  type Preferences,
} from '@/lib/library';

const repository = 'https://github.com/IAMXII/PaperLens';
const starRequest = '如果 PaperLens 对你有帮助，欢迎到 GitHub 点个 Star';

const pages = {
  library: '我的文献库',
  feed: '前沿追踪',
  favorites: '我的收藏',
  notes: '阅读笔记',
  trash: '回收站',
};
const navigation = [
  ['library', LibraryBig],
  ['feed', Radar],
  ['favorites', Bookmark],
  ['notes', NotebookPen],
] as const;
const sorts = ['最近添加', '最新发表', '质量评分', '认知程度', '引用量', 'GitHub Star'];
type Page = keyof typeof pages;
type Dialog =
  | { kind: 'detail'; id: string; view: 'overview' | 'review' | 'translate' | 'notes' }
  | { kind: 'edit'; paper?: Paper }
  | { kind: 'filter' | 'settings' | 'topics' | 'online' }
  | { kind: 'purge'; paper: Paper };

function arrange(first: Paper, second: Paper, sort: string) {
  if (sort === '最新发表')
    return second.published.localeCompare(first.published) || second.id.localeCompare(first.id);
  const numeric = (item: Paper) => {
    switch (sort) {
      case '质量评分':
        return scoreOf(item);
      case '认知程度':
        return item.understanding;
      case '引用量':
        return item.citations;
      case 'GitHub Star':
        return item.stars;
      default:
        return item.added;
    }
  };
  return (numeric(second) ?? -1) - (numeric(first) ?? -1);
}

export default function Home() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [prefs, setPrefs] = useState(defaults);
  const [feed, setFeed] = useState(emptyFeed);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState('');
  const [page, setPage] = useState<Page>('library');
  const [search, setSearch] = useState('');
  const [tier, setTier] = useState('全部文献');
  const [sort, setSort] = useState(sorts[0]);
  const [filter, setFilter] = useState<Filters>(clearFilters);
  const [grid, setGrid] = useState(false);
  const [nav, setNav] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState('');
  const [tracking, setTracking] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [limit, setLimit] = useState(30);
  const searchBox = useRef<HTMLInputElement>(null);
  const busy = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notify = useCallback((message: string) => {
    if (timer.current) clearTimeout(timer.current);
    setNotice(message);
    timer.current = setTimeout(() => setNotice(''), 3400);
  }, []);
  const refreshFeed = useCallback(
    async (manual = false) => {
      if (busy.current.has('feed')) return;
      busy.current.add('feed');
      setTracking(true);
      setSyncError('');
      try {
        const next = await refreshNews();
        setFeed(next);
        if (manual) notify(`追踪已更新 · ${next.sources.join('、')}`);
      } catch (error) {
        setSyncError(errorText(error));
        if (manual) notify(errorText(error));
      } finally {
        busy.current.delete('feed');
        setTracking(false);
      }
    },
    [notify],
  );
  const init = useCallback(async () => {
    setLoading(true);
    setFailure('');
    try {
      const data = await readIndex();
      setPapers(data.papers);
      setPrefs(data.prefs);
      setFeed(data.feed);
      if (data.prefs.auto && Date.now() - data.feed.time > 14400000) void refreshFeed();
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setLoading(false);
    }
  }, [refreshFeed]);
  useEffect(() => {
    void init();
    setGrid(localStorage.getItem(storageKey + ':view') === 'grid');
    function keys(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        event.preventDefault();
        searchBox.current?.focus();
        searchBox.current?.select();
      }
      if (event.key === 'Escape') setNav(false);
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [init]);
  useEffect(() => {
    if (loading || failure || !prefs.auto) return;
    const check = () => {
      if (!document.hidden && Date.now() - feed.time >= 14400000) void refreshFeed();
    };
    const id = setInterval(check, 14400000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, [loading, failure, feed.time, prefs.auto, refreshFeed]);

  const library = papers.filter((paper) => !paper.deleted);
  const savedIds = new Set(papers.map((paper) => paper.id));
  const directions = [...topics, ...prefs.extra.map((item) => item.name)];
  const allTags = Array.from(new Set([...directions, ...library.flatMap((item) => item.tags)]));
  const followed = directions.filter((name) => !prefs.muted.includes(name));
  const news = feed.items.filter(
    (item) =>
      !papers.some((row) => samePaper(row, item)) && item.tags.some((tag) => followed.includes(tag)),
  );
  const unseen = news.filter((item) => !prefs.opened.includes(item.id));
  const isFeed = page === 'feed';
  const base = isFeed
    ? news
    : page === 'trash'
      ? papers.filter((item) => item.deleted)
      : page === 'favorites'
        ? library.filter((item) => item.favorite)
        : page === 'notes'
          ? library.filter(hasNote)
          : library;
  const high = library.filter((paper) => quality(paper, prefs.threshold) === '高质量').length;
  const categories = ['全部文献', '高质量', '普通论文'];
  if (base.some((item) => quality(item, prefs.threshold) === '待评分') || tier === '待评分')
    categories.push('待评分');
  const query = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const activeFilter = !!(
    filter.tags.length ||
    filter.code ||
    filter.status ||
    filter.year ||
    filter.unrated
  );
  const results = base
    .filter((item) => {
      if (isFeed) {
        if (tier === '未查看' && prefs.opened.includes(item.id)) return false;
      } else if (tier !== '全部文献' && quality(item, prefs.threshold) !== tier) return false;
      if (filter.status && (item.status || '未读') !== filter.status) return false;
      if (filter.year && yearOf(item) !== filter.year) return false;
      if ((filter.code && !item.repo) || (filter.unrated && item.score != null)) return false;
      if (
        filter.tags.length &&
        !(filter.any
          ? filter.tags.some((tag) => item.tags.includes(tag))
          : filter.tags.every((tag) => item.tags.includes(tag)))
      )
        return false;
      if (!query.length) return true;
      const text = [
        item.id,
        item.doi,
        item.title,
        item.titleZh,
        ...item.authors,
        item.venue,
        item.repo,
        ...item.tags,
        item.note,
        item.summaryZh,
        item.summary,
        item.guide,
      ]
        .join(' ')
        .toLowerCase();
      return query.every((word) => text.includes(word));
    })
    .sort((first, second) => arrange(first, second, sort));
  const focused =
    dialog?.kind === 'detail'
      ? papers.find((item) => item.id === dialog.id) || feed.items.find((item) => item.id === dialog.id)
      : undefined;
  const close = () => setDialog(null);
  function go(target: Page) {
    setPage(target);
    setTier(target === 'feed' ? '全部动态' : '全部文献');
    setFilter(clearFilters);
    setSearch('');
    setNav(false);
    close();
    setLimit(30);
    setSort(target === 'feed' ? '最新发表' : '最近添加');
    window.scrollTo(0, 0);
  }
  function byTag(tag: string, sidebar = false) {
    const keepPage = !sidebar || page === 'library' || isFeed;
    if (!keepPage) go('library');
    setNav(false);
    setFilter({
      ...(keepPage ? filter : clearFilters),
      tags: toggle(keepPage ? filter.tags : [], tag),
    });
    window.scrollTo(0, 0);
  }
  async function savePrefs(next: Preferences) {
    try {
      const value = await saveSettings(next);
      setPrefs(value);
      return true;
    } catch (error) {
      notify(errorText(error));
      return false;
    }
  }
  async function update(paper: Paper, message?: string) {
    if (busy.current.has(paper.id)) {
      notify('这篇文献正在保存，请稍等');
      return;
    }
    busy.current.add(paper.id);
    setPending(paper.id);
    try {
      const item = await storePaper(paper);
      setPapers((current) => byId(current, item));
      if (message) notify(message);
      return item;
    } catch (error) {
      notify(errorText(error));
    } finally {
      busy.current.delete(paper.id);
      setPending('');
    }
  }
  async function trash(paper: Paper) {
    const moved = await update({ ...paper, deleted: true }, '已移入回收站，可在侧栏恢复');
    if (moved) close();
  }
  async function removePermanently(paper: Paper) {
    if (!paper.deleted || pending) return;
    setPending(paper.id);
    try {
      await purge(paper);
      setPapers((current) => current.filter((item) => item.id !== paper.id));
      close();
      notify('文献和个人评阅已彻底删除');
    } catch (error) {
      notify(errorText(error));
    } finally {
      setPending('');
    }
  }
  async function refresh(paper: Paper) {
    if (pending) return;
    setPending(paper.id);
    notify('正在核对 OpenAlex 和 GitHub…');
    try {
      const values = await metrics(paper);
      if (!Object.keys(values).length) {
        notify('未获取到新数据，已保留原有指标');
        return;
      }
      const misses = [
        values.citations == null ? '引用量' : '',
        (paper.repo || values.repo) && values.stars == null ? 'Star' : '',
      ].filter(Boolean);
      await update(
        { ...paper, ...values, project: paper.project || values.project },
        misses.length ? `部分更新成功，${misses.join('、')} 保留原值` : '指标已更新',
      );
    } catch (error) {
      notify(errorText(error));
    } finally {
      setPending('');
    }
  }
  async function collect(paper: Paper) {
    if (pending) return;
    const existing = papers.find((row) => samePaper(row, paper));
    if (existing) {
      show(existing);
      return;
    }
    const saved = await update(
      { ...paper, added: Date.now() },
      '已添加到文献库，可在详情中更新引用和 Star',
    );
    if (saved) go('library');
  }
  function show(paper: Paper, view: 'overview' | 'review' | 'translate' | 'notes' = 'overview') {
    if (isFeed && !savedIds.has(paper.id) && !prefs.opened.includes(paper.id))
      void savePrefs({ ...prefs, opened: [...prefs.opened, paper.id].slice(-300) });
    setDialog({ kind: 'detail', id: paper.id, view });
  }
  const actions: CardActions = {
    notify,
    show,
    update,
    filter: byTag,
    edit: (paper) => setDialog({ kind: 'edit', paper }),
    refresh,
    collect,
    trash,
    purge: (paper) => setDialog({ kind: 'purge', paper }),
  };
  const useGrid = (value: boolean) => {
    setGrid(value);
    localStorage.setItem(storageKey + ':view', value ? 'grid' : 'list');
  };
  const newTopic = () => setDialog({ kind: 'topics' });
  const feedDate = feed.time
    ? new Date(feed.time).toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : '2026-12-13 快照';

  return (
    <div className={`workspace ${nav ? 'nav-open' : ''} ${collapsed ? 'collapsed' : ''}`}>
      {nav && <button aria-label="收起侧边栏" className="scrim" onClick={() => setNav(false)} />}
      <aside>
        <button className="logo" onClick={() => go('library')}>
          <img width="35" height="35" src="./favicon.svg" alt="" />
          PaperLens
        </button>
        <div className="side-scroll">
          <nav aria-label="文献导航">
            {navigation.map(([target, Icon]) => (
              <button
                key={target}
                className={`nav-item ${page === target ? 'active' : ''}`}
                onClick={() => go(target)}
              >
                <Icon size={19} />
                {target === 'library' ? '文献库' : pages[target]}
                {target === 'feed' && unseen.length > 0 && <b className="counter">{unseen.length}</b>}
              </button>
            ))}
          </nav>
          <div className="side-section">
            <div className="side-label">
              研究方向
              <button
                className="icon"
                title="添加或管理研究方向"
                aria-label="管理研究方向"
                onClick={newTopic}
              >
                <Plus size={17} />
              </button>
            </div>
            {directions.map((tag) => (
              <button
                key={tag}
                aria-pressed={filter.tags.includes(tag) && (page === 'library' || isFeed)}
                className={`nav-item topic ${tone(tag)}`}
                onClick={() => byTag(tag, true)}
              >
                <i className="dot" />
                <span>{tag}</span>
                <small>
                  {(isFeed ? news : library).filter((paper) => paper.tags.includes(tag)).length}
                </small>
              </button>
            ))}
          </div>
        </div>
        <div className="side-bottom">
          <button
            className={`nav-item ${page === 'trash' ? 'active' : ''}`}
            onClick={() => go('trash')}
          >
            <Trash2 size={18} />
            回收站
          </button>
          <button className="nav-item" onClick={() => setDialog({ kind: 'settings' })}>
            <Settings size={18} />
            设置与导出
          </button>
          <div className="project-credit">
            <a
              className="creator-link"
              href="https://github.com/IAMXII"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="访问作者 IAMXII 的 GitHub 主页"
            >
              <GitHub size={18} /> @IAMXII <ArrowUpRight size={15} />
            </a>
            <a className="star-request" href={repository} target="_blank" rel="noopener noreferrer">
              如果 PaperLens 对你有帮助，欢迎到 GitHub <strong>点个 Star</strong>
            </a>
          </div>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <div className="top-inner">
            <button
              className="icon nav-toggle"
              aria-label="切换导航栏"
              onClick={() =>
                matchMedia('(max-width: 900px)').matches ? setNav(true) : setCollapsed(!collapsed)
              }
            >
              <PanelLeft size={20} />
            </button>
            <div className="search">
              <Search size={18} />
              <input
                ref={searchBox}
                type="search"
                placeholder="搜索库内文献，回车联网搜"
                maxLength={300}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    setDialog({ kind: 'online' });
                  }
                }}
                aria-label="搜索文献"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setLimit(30);
                }}
              />
              {search ? (
                <button className="icon" aria-label="清空搜索" onClick={() => setSearch('')}>
                  <X size={16} />
                </button>
              ) : (
                <kbd>⌘ K</kbd>
              )}
              <button
                className="websearch"
                disabled={loading || !!failure}
                onClick={() => setDialog({ kind: 'online' })}
              >
                <Globe size={15} />
                联网搜
              </button>
            </div>
            <div className="top-actions">
              <button
                className="sync"
                onClick={() => setDialog({ kind: 'settings' })}
                title="仅存储于本浏览器，点击导出备份"
              >
                {failure ? (
                  <CloudOff size={18} />
                ) : pending ? (
                  <LoaderCircle size={16} className="spin" />
                ) : (
                  <Database size={16} />
                )}
                {failure ? '存储不可用' : loading ? '加载中' : pending ? '处理中' : '本机存储'}
              </button>
              <button
                className="icon bell"
                title="查看追踪动态"
                aria-label="查看新论文"
                onClick={() => go('feed')}
              >
                <Bell size={20} />
                {!!unseen.length && <i />}
              </button>
              <a
                className="github-star"
                href={repository}
                target="_blank"
                rel="noopener noreferrer"
                title={starRequest}
                aria-label="Star on GitHub · 前往 IAMXII/PaperLens 开源仓库"
              >
                <GitHub size={18} />
                <span>
                  <span className="star-verb">Star on </span>GitHub
                </span>
                <Star size={15} fill="currentColor" aria-hidden="true" />
              </a>
              <button
                className="primary add"
                aria-label="添加文献"
                title="添加文献"
                disabled={loading || !!failure}
                onClick={() => setDialog({ kind: 'edit' })}
              >
                <Plus size={19} />
                <span>添加文献</span>
              </button>
            </div>
          </div>
        </header>
        <div className="main-inner">
          <div className="hero">
            <h1>{pages[page]}</h1>
            {page === 'library' ? (
              <div className="stats">
                <button onClick={() => go('library')}>
                  <LibraryBig size={17} />
                  <b>{library.length}</b>篇文献
                </button>
                <i />
                <button
                  onClick={() => {
                    go('library');
                    setTier('高质量');
                  }}
                >
                  <Gem size={17} />
                  <b>{high}</b>篇高质量
                </button>
                <i />
                <button
                  onClick={() => {
                    go('library');
                    setFilter({ ...clearFilters, code: true });
                  }}
                >
                  <GitHub size={17} />
                  <b>{library.filter((item) => item.repo).length}</b>个代码仓库
                </button>
              </div>
            ) : isFeed ? (
              <div className="stats">
                <button onClick={newTopic}>
                  <Radar size={17} />
                  <b>{followed.length}</b>个追踪方向
                </button>
                <i />
                <span>
                  <b>{unseen.length}</b> 篇未查看
                </span>
              </div>
            ) : (
              <p>
                {page === 'favorites'
                  ? `已收藏 ${base.length} 篇文献`
                  : page === 'notes'
                    ? `已为 ${base.length} 篇文献记录笔记`
                    : `可恢复 ${base.length} 篇文献及其评阅记录`}
              </p>
            )}
          </div>
          {isFeed && (
            <div className="feed-bar">
              <div>
                <strong>{feed.sources.join(' · ') || '研究动态'}</strong>
                <span>{tracking ? '正在检查新作…' : `最近检查：${feedDate}`}</span>
              </div>
              <div>
                <button className="outline small" onClick={newTopic}>
                  <Settings2 size={16} />
                  追踪设置
                </button>
                <button className="soft small" disabled={tracking} onClick={() => refreshFeed(true)}>
                  <RefreshCw size={15} className={tracking ? 'spin' : ''} />
                  立即更新
                </button>
              </div>
            </div>
          )}
          {isFeed && syncError && <p className="hint">{syncError}</p>}
          <div className="toolbar">
            <div className="tabs">
              {(isFeed ? ['全部动态', '未查看'] : categories).map((name) => (
                <button
                  key={name}
                  className={tier === name ? 'active' : ''}
                  onClick={() => {
                    setTier(name);
                    setLimit(30);
                  }}
                >
                  {name === '高质量' && <Gem size={16} />}
                  {name}
                </button>
              ))}
            </div>
            <div className="filters">
              {isFeed && !!unseen.length && (
                <button
                  className="mark-read link"
                  onClick={async () => {
                    if (await savePrefs({ ...prefs, opened: news.map((item) => item.id) }))
                      notify('已全部标为查看');
                  }}
                >
                  全部已阅
                </button>
              )}
              <button
                aria-label="筛选"
                className={`control ${activeFilter ? 'on' : ''}`}
                onClick={() => setDialog({ kind: 'filter' })}
              >
                <SlidersHorizontal size={16} />
                <span>筛选</span>
              </button>
              <Popup
                label="排序方式"
                button="control"
                trigger={
                  <>
                    <ArrowDownWideNarrow size={17} />
                    <span>{sort}</span>
                    <ChevronDown size={14} />
                  </>
                }
              >
                {sorts
                  .filter((option) => !isFeed || ['最新发表', 'GitHub Star'].includes(option))
                  .map((option) => (
                    <MenuItem
                      key={option}
                      checked={sort === option}
                      label={option}
                      onClick={() => setSort(option)}
                    />
                  ))}
              </Popup>
              <div className="switch-view">
                <button
                  title="列表视图"
                  aria-label="列表视图"
                  aria-pressed={!grid}
                  onClick={() => useGrid(false)}
                >
                  <List size={18} />
                </button>
                <button
                  title="网格视图"
                  aria-label="网格视图"
                  aria-pressed={grid}
                  onClick={() => useGrid(true)}
                >
                  <LayoutGrid size={16} />
                </button>
              </div>
            </div>
          </div>
          {(activeFilter || query.length > 0) && (
            <div className="active-filters">
              <span>找到 {results.length} 篇</span>
              {filter.tags.length > 1 && (
                <button className="match" onClick={() => setFilter({ ...filter, any: !filter.any })}>
                  {filter.any ? '满足任一' : '同时满足'}
                </button>
              )}
              {filter.tags.map((tag) => (
                <button key={tag} className={`tag ${tone(tag)}`} onClick={() => byTag(tag)}>
                  {tag}
                  <X size={13} />
                </button>
              ))}
              {filter.year && (
                <button onClick={() => setFilter({ ...filter, year: '' })}>
                  {filter.year} 年<X size={13} />
                </button>
              )}
              {filter.status && (
                <button onClick={() => setFilter({ ...filter, status: '' })}>
                  {filter.status}
                  <X size={13} />
                </button>
              )}
              {filter.code && (
                <button onClick={() => setFilter({ ...filter, code: false })}>
                  有代码
                  <X size={13} />
                </button>
              )}
              {filter.unrated && (
                <button onClick={() => setFilter({ ...filter, unrated: false })}>
                  我未评分
                  <X size={13} />
                </button>
              )}
              <button
                className="link"
                onClick={() => {
                  setFilter(clearFilters);
                  setSearch('');
                }}
              >
                清空筛选
              </button>
            </div>
          )}
          {loading ? (
            <div className="empty">
              <LoaderCircle className="spin" />
              正在读取文献库…
            </div>
          ) : failure ? (
            <div className="empty">
              <CloudOff />
              <h3>{failure}</h3>
              <button className="outline" onClick={init}>
                重新连接
              </button>
            </div>
          ) : results.length ? (
            <>
              <div className={grid ? 'grid' : 'paper-list'}>
                {results.slice(0, limit).map((paper) => (
                  <PaperCard
                    key={paper.id}
                    paper={paper}
                    actions={actions}
                    feed={isFeed}
                    loading={pending === paper.id}
                    notes={page === 'notes'}
                  />
                ))}
              </div>
              {limit < results.length ? (
                <button className="outline more" onClick={() => setLimit(limit + 30)}>
                  显示更多 · 还剩 {results.length - limit} 篇
                </button>
              ) : (
                <div className="list-end">共 {results.length} 篇文献</div>
              )}
            </>
          ) : (
            <div className="empty">
              <BookOpen size={34} />
              <h3>
                {activeFilter || search || tier === '高质量' || tier === '普通论文' || tier === '待评分'
                  ? '没有匹配的文献'
                  : page === 'favorites'
                    ? '还没有收藏文献'
                    : page === 'notes'
                      ? '暂时没有阅读笔记'
                      : page === 'trash'
                        ? '回收站为空'
                        : isFeed
                          ? '暂无符合条件的新作'
                          : '文献库为空'}
              </h3>
              <p>
                {page === 'notes'
                  ? '点击论文的「笔记」，写下想法或粘贴截图。'
                  : page === 'favorites'
                    ? '点击论文旁的书签图标，稍后再读。'
                    : isFeed
                      ? '可以调整追踪方向，或稍后刷新。'
                      : ''}
              </p>
              {search.trim() && (
                <button className="primary" onClick={() => setDialog({ kind: 'online' })}>
                  <Globe size={16} />
                  联网搜「{search.trim().slice(0, 26)}」
                </button>
              )}
              <button
                className="outline"
                onClick={() => {
                  if (isFeed && !activeFilter && !search && tier !== '未查看') newTopic();
                  else go(activeFilter || search || tier === '未查看' ? page : 'library');
                }}
              >
                {isFeed && !activeFilter && !search && tier !== '未查看'
                  ? '设置追踪方向'
                  : activeFilter || search || tier === '未查看'
                    ? '重置条件'
                    : '查看全部文献'}
              </button>
            </div>
          )}
        </div>
      </main>
      {dialog?.kind === 'detail' && focused && (
        <Reader
          key={focused.id}
          paper={focused}
          pending={pending === focused.id}
          initial={dialog.view}
          threshold={prefs.threshold}
          feed={!savedIds.has(focused.id)}
          actions={actions}
          close={close}
          onAuthor={(author) => {
            go(isFeed ? 'feed' : 'library');
            setSearch(author);
          }}
        />
      )}
      {dialog?.kind === 'online' && (
        <Discovery
          initial={search.trim()}
          library={papers}
          feed={feed.items}
          extra={prefs.extra}
          actions={actions}
          close={close}
          pending={!!pending}
        />
      )}
      {dialog?.kind === 'edit' && (
        <Editor
          source={dialog.paper}
          allTags={allTags}
          actions={actions}
          close={close}
          created={() => go('library')}
          papers={papers}
          prefs={prefs}
        />
      )}
      {dialog?.kind === 'purge' && (
        <Modal title="彻底删除这篇文献？" close={close}>
          <div className="dialog-body">
            <h3 className="confirm-name">{dialog.paper.title}</h3>
            <p className="prose">
              个人评分、阅读笔记和标签都会一并删除，无法恢复。之后仍可重新添加这篇论文。
            </p>
          </div>
          <footer className="dialog-footer">
            <button className="outline" disabled={!!pending} onClick={close}>
              取消
            </button>
            <button
              className="primary irreversible"
              disabled={!!pending}
              onClick={() => removePermanently(dialog.paper)}
            >
              <Trash2 size={16} />
              确认彻底删除
            </button>
          </footer>
        </Modal>
      )}
      {dialog?.kind === 'filter' && (
        <FilterPanel
          current={filter}
          allTags={isFeed ? followed : allTags}
          list={base}
          feed={isFeed}
          close={close}
          apply={(value) => {
            setFilter(value);
            close();
            setLimit(30);
          }}
        />
      )}
      {(dialog?.kind === 'settings' || dialog?.kind === 'topics') && (
        <PreferencesPanel
          tab={dialog.kind}
          papers={papers}
          restored={(message) => {
            go('library');
            void init();
            notify(message);
          }}
          prefs={prefs}
          close={close}
          save={async (next) => {
            const saved = await savePrefs(next);
            if (saved) notify('工作区设置已保存');
            return saved;
          }}
        />
      )}
      {notice &&
        createPortal(
          <div role="status" className="toast">
            {notice}
          </div>,
          (dialog && document.querySelector('dialog[open]')) || document.body,
        )}
    </div>
  );
}
