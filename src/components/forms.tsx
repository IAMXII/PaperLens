import { useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  Upload,
  FileText,
  LoaderCircle,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  cite,
  classify,
  repoPattern,
  statuses,
  topics,
  yearOf,
  type Paper,
  type Preferences,
} from '@/lib/library';
import { identifierOf, importPaper, metrics } from '@/lib/research';
import {
  archiveExamples,
  isExample,
  mergePlan,
  parseBackup,
  restoreBackup,
  type Backup,
} from '@/lib/store';
import { errorText, Modal, saveText, Tags, tone, type CardActions } from './desk';

export function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function Editor({
  source,
  close,
  created,
  actions,
  allTags,
  papers,
  prefs,
}: {
  source?: Paper;
  close: () => void;
  created: () => void;
  actions: CardActions;
  allTags: string[];
  papers: Paper[];
  prefs: Preferences;
}) {
  const [method, setMethod] = useState<'manual' | 'id'>(source ? 'manual' : 'id');
  const [id, setId] = useState('');
  const [item, setItem] = useState<Paper>(
    source || {
      id: crypto.randomUUID(),
      title: '',
      summary: '',
      venue: '',
      authors: [],
      published: '',
      tags: [],
    },
  );
  const [authors, setAuthors] = useState(item.authors.join('; '));
  const [repo, setRepo] = useState(item.repo || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState('');
  const [imported, setImported] = useState(false);
  function edit(patch: Partial<Paper>) {
    setItem({ ...item, ...patch });
  }
  async function load() {
    const identifier = identifierOf(id);
    if (!identifier) {
      setError('请输入有效的 arXiv 编号、DOI 或对应的论文链接。');
      return;
    }
    const existing = papers.find(
      (paper) => paper.id === identifier || paper.doi?.toLowerCase() === identifier,
    );
    if (existing) {
      actions.show(existing);
      actions.notify(existing.deleted ? '该论文已在回收站，可直接恢复' : '该论文已在文献库中');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const paper = await importPaper(identifier);
      const duplicate = papers.find(
        (row) => row.title.trim().toLowerCase() === paper.title.trim().toLowerCase(),
      );
      if (duplicate) {
        actions.show(duplicate);
        actions.notify(duplicate.deleted ? '该论文已在回收站，可直接恢复' : '已找到同名论文');
        return;
      }
      setImported(true);
      setItem({ ...paper, tags: classify(paper.title, paper.summary, prefs.extra) });
      setAuthors(paper.authors.join('; '));
      setRepo(paper.repo || '');
      setMethod('manual');
      const info = await metrics(paper).catch(() => ({}));
      setItem((current) => (current.id === paper.id ? { ...current, ...info } : current));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    setError('');
    if (!item.title.trim()) {
      setError('请填写论文标题。');
      return;
    }
    if (
      !source &&
      papers.some((paper) => paper.title.trim().toLowerCase() === item.title.trim().toLowerCase())
    ) {
      setError('库中或回收站中已有同名论文。');
      return;
    }
    const path = repo
      .trim()
      .replace(/^https?:\/\/(www\.)?github.com\//i, '')
      .replace(/\/$/, '')
      .replace(/\.git$/, '');
    if (path && !repoPattern.test(path)) {
      setError('请填写 GitHub 仓库主页，格式为 owner/repository。');
      return;
    }
    const paper: Paper = {
      ...item,
      authors: authors
        .split(/[;；\n,，]/)
        .map((name) => name.trim())
        .filter(Boolean),
      repo: path || undefined,
      link: item.link || undefined,
      project: item.project || undefined,
      tags: Array.from(new Set([...item.tags, custom.trim()].filter(Boolean))),
    };
    if (!source) paper.added = Date.now();
    if (paper.repo !== item.repo) {
      delete paper.stars;
      delete paper.starsAt;
      delete paper.starsSource;
      delete paper.license;
    }
    if (paper.title !== source?.title && source) {
      delete paper.titleZh;
      delete paper.suggested;
      delete paper.guide;
      delete paper.alex;
      delete paper.citations;
      delete paper.citationsAt;
    }
    if (source && (paper.title !== source.title || paper.summary !== source.summary)) {
      delete paper.summaryZh;
      delete paper.titleZh;
    }
    setBusy(true);
    if (paper.repo && paper.stars == null && (!imported || paper.repo !== item.repo)) {
      const stats = await metrics({ id: '', title: '', repo: paper.repo }).catch(() => ({}));
      Object.assign(paper, stats);
    }
    const saved = await actions.update(paper, source ? '已保存修改' : '已添加到文献库');
    setBusy(false);
    if (saved) {
      if (source) close();
      else created();
    } else setError('未能保存，请检查字段或本机存储空间。');
  }
  return (
    <Modal close={close} title={source ? '编辑文献' : '添加文献'} wide>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void (method === 'id' ? load() : submit());
        }}
      >
        <div className="dialog-body scroll-area fields">
          {!source && (
            <div className="choices">
              <button
                type="button"
                disabled={busy}
                className={method === 'id' ? 'chosen' : ''}
                onClick={() => {
                  setMethod('id');
                  setError('');
                }}
              >
                arXiv / DOI 导入
              </button>
              <button
                type="button"
                disabled={busy}
                className={method === 'manual' ? 'chosen' : ''}
                onClick={() => {
                  setMethod('manual');
                  setError('');
                }}
              >
                {imported ? '确认信息' : '手动录入'}
              </button>
            </div>
          )}
          {method === 'id' ? (
            <>
              <label>
                arXiv 编号、DOI 或论文链接
                <input
                  autoFocus
                  placeholder="例如 2612.10865 或 10.1145/3592433"
                  value={id}
                  onChange={(event) => setId(event.target.value)}
                />
              </label>
              <p className="hint">
                自动读取标题和作者，匹配摘要、研究方向、引用及可用的代码仓库。确认后才会保存。
              </p>
            </>
          ) : (
            <>
              <label>
                论文标题 *
                <input
                  required
                  maxLength={900}
                  value={item.title}
                  onChange={(event) => edit({ title: event.target.value })}
                  placeholder="输入完整论文标题"
                />
              </label>
              <label>
                作者
                <input
                  value={authors}
                  onChange={(event) => setAuthors(event.target.value)}
                  placeholder="多位作者用分号分隔"
                />
              </label>
              <div className="split">
                <label>
                  发表来源
                  <input
                    value={item.venue}
                    maxLength={130}
                    onChange={(event) => edit({ venue: event.target.value })}
                    placeholder="例如 CVPR 2026"
                  />
                </label>
                <label>
                  发布日期
                  <input
                    type="date"
                    value={item.published}
                    onChange={(event) => edit({ published: event.target.value })}
                  />
                </label>
              </div>
              <div>
                <h4>研究方向 · 可多选</h4>
                <Tags
                  tags={Array.from(new Set([...allTags, ...item.tags]))}
                  selected={item.tags}
                  onTag={(tag) => edit({ tags: toggle(item.tags, tag) })}
                />
                <div className="add-line">
                  <input
                    maxLength={36}
                    aria-label="自定义标签"
                    placeholder="添加自定义标签"
                    value={custom}
                    onChange={(event) => setCustom(event.target.value)}
                  />
                  <button
                    type="button"
                    className="outline"
                    disabled={!custom.trim()}
                    onClick={() => {
                      edit({ tags: Array.from(new Set([...item.tags, custom.trim()])) });
                      setCustom('');
                    }}
                  >
                    <Plus size={16} />
                    标签
                  </button>
                </div>
              </div>
              {!item.id.includes('.') && (
                <label>
                  论文或 PDF 链接
                  <input
                    type="url"
                    value={item.link || ''}
                    onChange={(event) => edit({ link: event.target.value })}
                    placeholder="https://…"
                  />
                </label>
              )}
              <div className="split">
                <label>
                  GitHub 仓库
                  <input
                    value={repo}
                    onChange={(event) => setRepo(event.target.value)}
                    placeholder="owner/repository"
                  />
                </label>
                <label>
                  项目主页
                  <input
                    type="url"
                    value={item.project || ''}
                    onChange={(event) => edit({ project: event.target.value })}
                    placeholder="https://…"
                  />
                </label>
              </div>
              <label>
                摘要或概览
                <textarea
                  rows={4}
                  maxLength={12000}
                  value={item.summary}
                  onChange={(event) => edit({ summary: event.target.value })}
                  placeholder="输入英文摘要，保存后可以翻译"
                />
              </label>
            </>
          )}
          {error && <p className="error">{error}</p>}
        </div>
        <footer className="dialog-footer">
          <button type="button" className="outline" onClick={close}>
            取消
          </button>
          <button type="submit" disabled={busy} className="primary">
            {busy ? (
              <LoaderCircle size={16} className="spin" />
            ) : method === 'id' ? (
              <Search size={16} />
            ) : (
              <Check size={16} />
            )}
            {busy && imported && method === 'manual'
              ? '正在处理…'
              : method === 'id'
                ? '读取论文'
                : source
                  ? '保存修改'
                  : '加入文献库'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

export const clearFilters = {
  tags: [] as string[],
  any: false,
  year: '',
  status: '',
  code: false,
  unrated: false,
};
export type Filters = typeof clearFilters;
export function FilterPanel({
  current,
  allTags,
  list,
  apply,
  close,
  feed,
}: {
  current: Filters;
  allTags: string[];
  list: Paper[];
  apply: (value: Filters) => void;
  close: () => void;
  feed: boolean;
}) {
  const [filter, change] = useState(current);
  const patch = (value: Partial<Filters>) => change({ ...filter, ...value });
  const years = Array.from(new Set(list.map(yearOf).filter(Boolean)))
    .sort()
    .reverse();
  return (
    <Modal title="筛选文献" close={close}>
      <div className="dialog-body fields scroll-area">
        <div>
          <h4>研究方向</h4>
          <div className="choices">
            <button className={!filter.any ? 'chosen' : ''} onClick={() => patch({ any: false })}>
              同时满足（交集）
            </button>
            <button className={filter.any ? 'chosen' : ''} onClick={() => patch({ any: true })}>
              满足任一（并集）
            </button>
          </div>
          <Tags
            tags={allTags}
            selected={filter.tags}
            onTag={(tag) => patch({ tags: toggle(filter.tags, tag) })}
          />
        </div>
        <label>
          发表年份
          <div className="select-wrap">
            <select value={filter.year} onChange={(event) => patch({ year: event.target.value })}>
              <option value="">不限年份</option>
              {years.map((year) => (
                <option key={year}>{year}</option>
              ))}
            </select>
            <ChevronDown size={16} />
          </div>
        </label>
        {!feed && (
          <div>
            <h4>阅读状态</h4>
            <div className="choices">
              {['', ...statuses].map((value) => (
                <button
                  key={value}
                  className={value === filter.status ? 'chosen' : ''}
                  onClick={() => patch({ status: value })}
                >
                  {value || '不限'}
                </button>
              ))}
            </div>
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={filter.code} onChange={() => patch({ code: !filter.code })} />
          仅看有关联 GitHub 仓库的论文
        </label>
        {!feed && (
          <label className="check">
            <input
              type="checkbox"
              checked={filter.unrated}
              onChange={() => patch({ unrated: !filter.unrated })}
            />
            仅看我还没评分的论文
          </label>
        )}
      </div>
      <footer className="dialog-footer">
        <button className="link start" onClick={() => change(clearFilters)}>
          重置
        </button>
        <button className="outline" onClick={close}>
          取消
        </button>
        <button className="primary" onClick={() => apply(filter)}>
          应用筛选
        </button>
      </footer>
    </Modal>
  );
}

export function PreferencesPanel({
  prefs,
  papers,
  close,
  save,
  tab,
  restored,
}: {
  restored: (message: string) => void;
  prefs: Preferences;
  papers: Paper[];
  close: () => void;
  save: (value: Preferences) => Promise<boolean>;
  tab: 'settings' | 'topics';
}) {
  const [current, setTab] = useState(tab);
  const [draft, set] = useState(prefs);
  const [name, setName] = useState('');
  const [words, setWords] = useState('');
  const [error, setError] = useState('');
  const [backup, setBackup] = useState<Backup>();
  const [settings, setSettings] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const active = papers.filter((item) => !item.deleted);
  const examples = papers.filter(isExample).length;
  async function moveExamples() {
    if (!window.confirm('将未改动的示例文献移入回收站？已添加的论文及修改过的示例都会保留。')) return;
    setRestoring(true);
    try {
      restored(`已移动 ${await archiveExamples()} 篇示例，可在回收站恢复`);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setRestoring(false);
    }
  }
  const count = backup ? mergePlan(papers, backup.papers).length : 0;
  async function loadBackup(file: File) {
    setError('');
    setBackup(undefined);
    setRestoring(true);
    setSettings(false);
    try {
      setBackup(await parseBackup(file));
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setRestoring(false);
    }
  }
  async function restore() {
    if (!backup || restoring) return;
    setRestoring(true);
    try {
      restored(`已合并 ${await restoreBackup(backup, prefs, settings)} 篇文献`);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setRestoring(false);
    }
  }
  const directions = [...topics, ...draft.extra.map((item) => item.name)];
  function add() {
    if (!name.trim() || directions.includes(name.trim())) {
      setError('请填写不重复的方向名称。');
      return;
    }
    set({ ...draft, extra: [...draft.extra, { name: name.trim(), words: words.trim() }] });
    setName('');
    setWords('');
    setError('');
  }
  async function submit() {
    if (name.trim() || words.trim()) {
      setError('请先点击“添加方向”，或清空未提交的内容。');
      return;
    }
    if (await save(draft)) close();
    else setError('设置未保存，请重试。');
  }
  return (
    <Modal title="工作区设置" close={close} wide>
      <div className="dialog-body fields scroll-area">
        <div className="tabs settings-tabs">
          <button className={current === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>
            通用与导出
          </button>
          <button className={current === 'topics' ? 'active' : ''} onClick={() => setTab('topics')}>
            方向与追踪
          </button>
        </div>
        {current === 'settings' ? (
          <>
            <div>
              <h4>
                高质量分区阈值<span className="purple">{draft.threshold.toFixed(1)} / 10</span>
              </h4>
              <input
                type="range"
                aria-label="高质量阈值"
                min={1}
                max={10}
                step={0.1}
                value={draft.threshold}
                onChange={(event) => set({ ...draft, threshold: Number(event.target.value) })}
              />
              <p className="hint">
                手动分区优先，其次是个人质量分。初始论文未自行评分时使用导读参考分，其他未评分论文进入「待评分」。认知程度只记录你的理解进度，不影响分区。
              </p>
            </div>
            <div>
              <h4>文献库备份</h4>
              <p className="hint">
                文献保存在当前浏览器。清除网站数据或换设备前请导出 JSON，含全部 {papers.length}{' '}
                篇文献、回收站、笔记图片和设置。BibTeX 只导出库中 {active.length} 篇引用。
              </p>
              <div className="reader-links">
                <button
                  className="outline small"
                  onClick={() => saveText(JSON.stringify({ papers, prefs }, null, 2), 'PaperLens.json')}
                >
                  <Download size={16} />
                  导出 JSON
                </button>
                <button
                  className="outline small"
                  onClick={() => saveText(active.map(cite).join('\n\n'), 'PaperLens.bib')}
                >
                  <FileText size={16} />
                  导出 BibTeX
                </button>
                <label className="soft small upload">
                  <Upload size={16} />
                  导入备份
                  <input
                    type="file"
                    hidden
                    accept="application/json,.json"
                    disabled={restoring}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void loadBackup(file);
                      event.target.value = '';
                    }}
                  />
                </label>
              </div>
              {backup && (
                <div className="backup-plan">
                  <h4>合并预览</h4>
                  <p className="hint">
                    将写入 {count} 篇文献，跳过 {backup.papers.length - count}{' '}
                    篇重复记录。只会替换从未修改过的示例文献，已有的个人笔记会保留。
                  </p>
                  <label className="check">
                    <input type="checkbox" checked={settings} onChange={() => setSettings(!settings)} />
                    使用备份中的设置替换当前设置
                  </label>
                  <button
                    className="primary small"
                    disabled={restoring || (!count && !settings)}
                    onClick={restore}
                  >
                    确认合并
                  </button>
                </div>
              )}
            </div>
            {examples > 0 && (
              <div>
                <h4>示例书目</h4>
                <p className="hint">
                  可以把 {examples} 篇未改动的示例移入回收站，已写笔记或修改过的文献会保留。
                </p>
                <button className="link" disabled={restoring} onClick={moveExamples}>
                  将未改动的示例移入回收站
                </button>
              </div>
            )}
            <div>
              <h4>数据来源</h4>
              <p className="hint">
                初始书目与指标采集于 2026-12-12 至 13 日。封面为主题插画。引用来自 OpenAlex，Star 来自
                GitHub 或 Hugging Face 记录。未匹配显示「—」，不等于 0。仓库公开不代表许可不受限制。
              </p>
            </div>
          </>
        ) : (
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={draft.auto}
                onChange={() => set({ ...draft, auto: !draft.auto })}
              />
              网站打开时自动检查新作（每 4 小时）
            </label>
            <div>
              <h4>已追踪 {directions.filter((name) => !draft.muted.includes(name)).length} 个方向</h4>
              <p className="hint">勾选的方向会出现在前沿追踪中，取消不影响已有文献。</p>
              <div className="direction-list">
                {directions.map((topic) => (
                  <div key={topic}>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={!draft.muted.includes(topic)}
                        onChange={() => set({ ...draft, muted: toggle(draft.muted, topic) })}
                      />
                      <i className={`dot ${tone(topic)}`} />
                      {topic}
                    </label>
                    {!topics.includes(topic) && (
                      <button
                        aria-label={`删除${topic}`}
                        className="icon"
                        onClick={() =>
                          set({
                            ...draft,
                            extra: draft.extra.filter((item) => item.name !== topic),
                            muted: draft.muted.filter((item) => item !== topic),
                          })
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h4>新增研究方向</h4>
              <div className="split">
                <input
                  aria-label="方向名称"
                  placeholder="方向名称，如动态重建"
                  maxLength={36}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
                <input
                  aria-label="追踪关键词"
                  placeholder="英文关键词，逗号分隔"
                  maxLength={150}
                  value={words}
                  onChange={(event) => setWords(event.target.value)}
                />
              </div>
              <p className="hint">
                关键词用于匹配新作候选的标题与摘要，不填写则匹配名称。移除方向会保留原有论文标签。
              </p>
              <button className="soft small" onClick={add}>
                <Plus size={16} />
                添加方向
              </button>
            </div>
          </>
        )}
        {error && <p className="error">{error}</p>}
      </div>
      <footer className="dialog-footer">
        <button className="outline" onClick={close}>
          取消
        </button>
        <button className="primary" onClick={submit}>
          保存设置
        </button>
      </footer>
    </Modal>
  );
}
