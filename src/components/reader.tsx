import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Languages,
  LoaderCircle,
  Pencil,
  Plus,
  Quote,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';
import {
  arxivPattern,
  levels,
  paperUrl,
  pdfUrl,
  quality,
  scoreOf,
  statuses,
  type Paper,
} from '@/lib/library';
import { lookup, translate } from '@/lib/research';
import { hasNote, imagesOf } from '@/lib/library';
import { copyCitation, errorText, GitHub, Modal, Tags, type CardActions } from './desk';

const Notebook = lazy(() => import('./Notebook'));
const translated = new Map<string, string>();
export function Translator({
  text,
  known,
  caption = '英文原文',
  custom = false,
}: {
  text: string;
  known?: string;
  caption?: string;
  custom?: boolean;
}) {
  const [input, setInput] = useState(text);
  const [result, setResult] = useState(known || translated.get(text) || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function run() {
    if (!input.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const output = translated.get(input) || (await translate(input));
      translated.set(input, output);
      setResult(output);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="translator">
      <h4>{caption}</h4>
      {custom ? (
        <textarea
          rows={6}
          value={input}
          maxLength={4200}
          disabled={busy}
          placeholder="粘贴需要翻译的英文段落（不超过 4,200 字符）"
          onChange={(event) => {
            setInput(event.target.value);
            setResult('');
            setError('');
          }}
        />
      ) : (
        <p className="prose">{input}</p>
      )}
      {!known && (
        <p className="hint">在线翻译会将此处英文发送给 MyMemory。请勿提交未公开的研究内容。</p>
      )}
      {(custom || !result || error) && (
        <button className="primary small" disabled={busy || !input.trim()} onClick={run}>
          <Languages size={16} />
          {error ? '重试' : '翻译成中文'}
        </button>
      )}
      {busy && (
        <p className="inline loading">
          <LoaderCircle className="spin" size={16} />
          正在翻译…
        </p>
      )}
      {error && (
        <p className="error">
          {error}{' '}
          <a
            rel="noreferrer"
            target="_blank"
            href={`https://translate.google.com/?sl=en&tl=zh-CN&text=${encodeURIComponent(input)}&op=translate`}
          >
            打开外部翻译
          </a>
        </p>
      )}
      {result && (
        <div className="translation">
          <h4>
            <Languages size={16} />
            中文译文
          </h4>
          <p className="prose">{result}</p>
        </div>
      )}
    </div>
  );
}

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="outline small" rel="noreferrer" target="_blank" href={href}>
      {children}
    </a>
  );
}

export function Reader({
  paper,
  initial,
  actions,
  close,
  threshold,
  feed,
  onAuthor,
  pending,
}: {
  paper: Paper;
  initial: 'overview' | 'review' | 'translate' | 'notes';
  actions: CardActions;
  close: () => void;
  threshold: number;
  feed: boolean;
  onAuthor: (name: string) => void;
  pending: boolean;
}) {
  const [view, setView] = useState(initial);
  const [score, setScore] = useState(paper.score);
  const [status, setStatus] = useState(paper.status || '未读');
  const [level, setLevel] = useState(paper.understanding || 0);
  const [note, setNote] = useState(paper.note || '');
  const [noteDoc, setNoteDoc] = useState(paper.noteDoc);
  const [tier, setTier] = useState(paper.tier);
  const [processing, setProcessing] = useState(false);
  const [all, setAll] = useState(false);
  const [abstract, setAbstract] = useState('');
  const [mode, setMode] = useState<'synopsis' | 'abstract' | 'custom'>('synopsis');
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState('');
  const paperLink = paperUrl(paper);
  const pdf = pdfUrl(paper);
  const arxiv = arxivPattern.test(paper.id);
  const reading = !!paper.guide;
  const [changed, setChanged] = useState(false);
  const dirty =
    changed ||
    tier !== paper.tier ||
    score !== paper.score ||
    level !== (paper.understanding || 0) ||
    note !== (paper.note || '') ||
    status !== (paper.status || '未读');
  const canClose = () =>
    !processing && (!dirty || window.confirm('评阅或笔记尚未保存，确定放弃修改吗？'));
  useEffect(() => {
    if (feed || paper.deleted) return;
    function shortcuts(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!processing && !pending && dirty) void save();
      }
    }
    function leave(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('keydown', shortcuts);
    if (dirty || processing) window.addEventListener('beforeunload', leave);
    return () => {
      window.removeEventListener('keydown', shortcuts);
      window.removeEventListener('beforeunload', leave);
    };
  });
  async function save() {
    setError('');
    const saved = await actions.update(
      { ...paper, note, noteDoc, tier, status, score, understanding: level },
      '评阅与笔记已保存',
    );
    if (saved) {
      if (view === 'notes') setChanged(false);
      else close();
    } else setError('未能保存，草稿仍在。请检查本机存储空间。');
  }
  async function fullAbstract() {
    setMode('abstract');
    setError('');
    if (abstract || finding) return;
    setFinding(true);
    try {
      const content = await lookup(paper.id);
      if (!content.summary) throw new Error('原文没有提供摘要，可通过论文链接查看。');
      setAbstract(content.summary);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setFinding(false);
    }
  }
  return (
    <Modal
      title="文献详情"
      close={() => {
        if (canClose()) close();
      }}
      drawer
    >
      <div className={view === 'notes' ? 'reader scroll-area writing' : 'reader scroll-area'}>
        <div className="meta-line">
          <span>{paper.venue}</span>
          {paper.published && <span>{paper.published}</span>}
          {arxiv && (
            <a target="_blank" rel="noreferrer" href={paperLink}>
              arXiv:{paper.id}
            </a>
          )}
        </div>
        <h2>{paper.title}</h2>
        {paper.titleZh && <p className="cn-title">{paper.titleZh}</p>}
        <div className="authors">
          {(all ? paper.authors : paper.authors.slice(0, 7)).map((author, index) => (
            <button
              title={`检索 ${author} 的文献`}
              key={`${index}-${author}`}
              onClick={() => {
                if (canClose()) onAuthor(author);
              }}
            >
              {author}
            </button>
          ))}
          {paper.authors.length > 7 && (
            <button className="link" onClick={() => setAll(!all)}>
              {all ? '收起' : `全部 ${paper.authors.length} 位作者`}
              <ChevronDown size={14} />
            </button>
          )}
        </div>
        <Tags tags={paper.tags} />
        <div className="reader-links">
          {pdf && (
            <Out href={pdf}>
              <FileText size={16} />
              {arxiv ? '阅读 PDF' : '查看原文'}
            </Out>
          )}
          {paper.repo && (
            <Out href={`https://github.com/${paper.repo}`}>
              <GitHub />
              GitHub
            </Out>
          )}
          {paper.project && (
            <Out href={paper.project}>
              <Globe size={16} />
              项目主页
            </Out>
          )}
          <button className="outline small" onClick={() => copyCitation(paper, actions.notify)}>
            <Copy size={15} />
            BibTeX
          </button>
        </div>
        <div className="tabs reader-tabs">
          <button className={view === 'overview' ? 'active' : ''} onClick={() => setView('overview')}>
            论文概览
          </button>
          <button className={view === 'translate' ? 'active' : ''} onClick={() => setView('translate')}>
            中英翻译
          </button>
          {!feed && !paper.deleted && (
            <>
              <button className={view === 'review' ? 'active' : ''} onClick={() => setView('review')}>
                评分与分区
              </button>
              <button className={view === 'notes' ? 'active' : ''} onClick={() => setView('notes')}>
                阅读笔记
              </button>
            </>
          )}
        </div>
        {view === 'overview' && (
          <div className="reader-content">
            <div className="figures">
              <div>
                <small>
                  <Quote size={14} />
                  引用量
                </small>
                <strong>{paper.citations?.toLocaleString('en-US') ?? '—'}</strong>
                {paper.alex ? (
                  <a href={`https://openalex.org/${paper.alex}`} target="_blank" rel="noreferrer">
                    OpenAlex <ExternalLink size={12} />
                  </a>
                ) : (
                  <small>暂无匹配记录</small>
                )}
              </div>
              <div>
                <small>
                  <GitHub size={14} />
                  GitHub Star
                </small>
                <strong>{paper.stars?.toLocaleString('en-US') ?? '—'}</strong>
                <small>{paper.starsSource ?? (paper.repo ? '待更新' : '未关联仓库')}</small>
              </div>
              <div>
                <small>
                  <Star size={14} />
                  {paper.score != null ? '我的评分' : '导读参考分'}
                </small>
                <strong>{scoreOf(paper)?.toFixed(1) ?? '—'}</strong>
                <small>{quality(paper, threshold)}</small>
              </div>
            </div>
            <div className="metrics-source">
              <span>
                引用：{paper.citationsAt || '暂无'}　Star：{paper.starsAt || '暂无'}
              </span>
              {!feed && !paper.deleted && (
                <button className="link" disabled={pending} onClick={() => actions.refresh(paper)}>
                  <RefreshCw size={14} className={pending ? 'spin' : ''} />
                  更新指标
                </button>
              )}
            </div>
            {paper.repo && (
              <p className="repo-line">
                <GitHub />
                <a href={`https://github.com/${paper.repo}`} target="_blank" rel="noreferrer">
                  {paper.repo}
                </a>
                <span>
                  {!paper.license || paper.license === 'NOASSERTION' ? '许可请查阅仓库' : paper.license}
                </span>
              </p>
            )}
            {paper.summary && (
              <section>
                <h4>
                  {reading ? '论文速览' : '内容概览'}
                  <button className="link" onClick={() => setView('translate')}>
                    <Languages size={16} />
                    双语对照
                  </button>
                </h4>
                <p className="prose">{paper.summaryZh || paper.summary}</p>
              </section>
            )}
            {paper.guide && (
              <section>
                <h4>导读评价</h4>
                <p className="prose">{paper.guide}</p>
                <p className="hint">导读分是入门选读建议，不代表同行评审。可在「评分与分区」调整。</p>
              </section>
            )}
            {hasNote(paper) && (
              <section>
                <h4>
                  我的笔记 · {levels[paper.understanding || 0]}
                  {!paper.deleted && (
                    <button className="link" onClick={() => setView('notes')}>
                      查看笔记
                    </button>
                  )}
                </h4>
                <div className="note-excerpt">
                  <p className="prose">{paper.note}</p>
                  {imagesOf(paper.noteDoc)
                    .slice(0, 3)
                    .map((src, index) => (
                      <img key={index} src={src} alt="笔记插图" />
                    ))}
                </div>
              </section>
            )}
            {paper.doi && (
              <a
                className="credit"
                rel="noreferrer"
                target="_blank"
                href={`https://doi.org/${paper.doi}`}
              >
                DOI: {paper.doi}
                <ExternalLink size={13} />
              </a>
            )}
          </div>
        )}
        {view === 'translate' && (
          <div className="reader-content">
            <div className="choices">
              <button
                className={mode === 'synopsis' ? 'chosen' : ''}
                onClick={() => setMode('synopsis')}
              >
                {reading ? '标题与导读' : '标题与概览'}
              </button>
              {arxiv && (
                <button className={mode === 'abstract' ? 'chosen' : ''} onClick={fullAbstract}>
                  原文摘要
                </button>
              )}
              <button className={mode === 'custom' ? 'chosen' : ''} onClick={() => setMode('custom')}>
                粘贴段落
              </button>
            </div>
            {mode === 'synopsis' && (
              <Translator
                key="overview"
                text={[paper.title, paper.summary].filter(Boolean).join('\n\n')}
                known={
                  paper.titleZh
                    ? [paper.titleZh, paper.summaryZh].filter(Boolean).join('\n\n')
                    : undefined
                }
              />
            )}
            {mode === 'custom' && <Translator key="own" text="" custom />}
            {mode === 'abstract' &&
              (finding ? (
                <p className="loading inline">
                  <LoaderCircle size={17} className="spin" />
                  正在读取摘要…
                </p>
              ) : abstract ? (
                <Translator key="full" caption="英文摘要" text={abstract} />
              ) : (
                <p className="error">{error}</p>
              ))}
          </div>
        )}
        {view === 'review' && (
          <div className="reader-content review">
            <section>
              <h4>阅读状态</h4>
              <div className="choices">
                {statuses.map((option) => (
                  <button
                    key={option}
                    className={status === option ? 'chosen' : ''}
                    onClick={() => setStatus(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h4>
                质量评分 <span className="purple">{score?.toFixed(1) ?? '未评分'} / 10</span>
              </h4>
              <input
                aria-label="质量评分"
                type="range"
                min="0"
                max="10"
                step="0.1"
                value={score ?? paper.suggested ?? 0}
                onChange={(event) => setScore(Number(event.target.value))}
              />
              <div className="metrics-source">
                <span>
                  {paper.suggested != null ? `导读参考 ${paper.suggested.toFixed(1)} · ` : ''}≥{' '}
                  {threshold} 分为高质量
                </span>
                <button className="link" onClick={() => setScore(undefined)}>
                  清除个人评分
                </button>
              </div>
            </section>
            <section>
              <h4>
                质量分区 <span className="purple">{quality({ ...paper, score, tier }, threshold)}</span>
              </h4>
              <div className="choices">
                {([undefined, '高质量', '普通论文'] as const).map((value) => (
                  <button
                    key={value || 'auto'}
                    aria-pressed={tier === value}
                    className={tier === value ? 'chosen' : ''}
                    onClick={() => setTier(value)}
                  >
                    {value || '按评分'}
                  </button>
                ))}
              </div>
              <p className="hint">
                {tier
                  ? '手动分区优先。选择「按评分」后恢复自动分类。'
                  : '按个人评分分区，未评分时使用导读分。可在设置里调整阈值。'}
              </p>
            </section>
            <section>
              <h4>
                认知程度{' '}
                <span className="purple">
                  {level}/5 · {levels[level]}
                </span>
              </h4>
              <div className="levels">
                {levels.map((name, index) => (
                  <button
                    key={name}
                    className={index === level ? 'chosen' : ''}
                    onClick={() => setLevel(index)}
                  >
                    <strong>{index}</strong>
                    {name}
                  </button>
                ))}
              </div>
            </section>
            <button className="soft" onClick={() => setView('notes')}>
              <Pencil size={16} />
              撰写图文笔记
            </button>
          </div>
        )}
        {view === 'notes' && (
          <Suspense
            fallback={
              <p className="loading inline">
                <LoaderCircle className="spin" size={16} />
                正在打开笔记…
              </p>
            }
          >
            <Notebook
              text={note}
              value={noteDoc}
              onChange={(doc, plain) => {
                setChanged(true);
                setNoteDoc(doc);
                setNote(plain);
              }}
              onBusy={setProcessing}
              busy={processing}
            />
          </Suspense>
        )}
        {error && view !== 'translate' && <p className="error">{error}</p>}
      </div>
      <footer className="dialog-footer">
        {feed ? (
          <button className="primary" disabled={pending} onClick={() => actions.collect(paper)}>
            <Plus size={17} />
            加入文献库
          </button>
        ) : paper.deleted ? (
          <>
            <button
              className="link danger start"
              disabled={pending}
              onClick={() => actions.purge(paper)}
            >
              <Trash2 size={16} />
              彻底删除
            </button>
            <button
              className="primary"
              disabled={pending}
              onClick={async () => {
                if (await actions.update({ ...paper, deleted: false }, '已恢复')) close();
              }}
            >
              恢复文献
            </button>
          </>
        ) : (
          <>
            <button
              className="link danger start"
              aria-label="移入回收站"
              title="移入回收站"
              disabled={pending}
              onClick={() => {
                if (canClose()) actions.trash(paper);
              }}
            >
              <Trash2 size={16} />
              删除
            </button>
            <button
              className="outline"
              onClick={() => {
                if (canClose()) actions.edit(paper);
              }}
            >
              <Pencil size={16} />
              编辑文献
            </button>
            {view === 'notes' && (
              <span className="save-state">
                {processing ? '处理中…' : dirty ? '未保存' : '已保存到本机'}
              </span>
            )}
            {view === 'review' || view === 'notes' || dirty ? (
              <button className="primary" onClick={save} disabled={pending || processing}>
                <Check size={17} />
                {view === 'notes' ? '保存笔记' : '保存评阅'}
              </button>
            ) : (
              <button className="primary" onClick={() => setView('review')}>
                <BookOpen size={16} />
                评分与分区
              </button>
            )}
          </>
        )}
      </footer>
    </Modal>
  );
}
