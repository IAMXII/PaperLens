import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  Circle,
  Copy,
  Ellipsis,
  FilePenLine,
  Languages,
  LoaderCircle,
  Pencil,
  Plus,
  Quote,
  RefreshCw,
  RotateCcw,
  Star,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cite, imagesOf, hasNote, scoreOf, statuses, topics, type Paper } from '@/lib/library';

export function errorText(error: unknown) {
  if (error instanceof DOMException)
    return error.name === 'QuotaExceededError'
      ? '浏览器空间不足，未能保存。请先备份并释放空间。'
      : '无法写入浏览器存储，请检查网站数据权限。';
  return error instanceof Error && /[\u4e00-\u9fff]/.test(error.message)
    ? error.message
    : '连接失败，请检查网络后重试。';
}

export function GitHub({ size = 16 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} fill="currentColor" viewBox="0 0 24 24">
      <path d="M12 .4a11.9 11.9 0 0 0-3.76 23.2c.6.1.82-.26.82-.58v-2.17c-3.34.73-4.05-1.4-4.05-1.4-.54-1.37-1.33-1.74-1.33-1.74-1.09-.75.08-.73.08-.73 1.21.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5.99.1-.78.42-1.3.76-1.6-2.67-.31-5.47-1.34-5.47-5.96 0-1.32.47-2.39 1.24-3.23-.12-.3-.53-1.53.12-3.19 0 0 1-.32 3.3 1.23a11.3 11.3 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.65 1.66.24 2.89.12 3.19a4.67 4.67 0 0 1 1.24 3.23c0 4.63-2.81 5.65-5.49 5.95.44.38.82 1.1.82 2.24v3.16c0 .32.21.69.82.58A11.9 11.9 0 0 0 12 .4Z" />
    </svg>
  );
}

export function Modal({
  title,
  close,
  children,
  drawer = false,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  drawer?: boolean;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={drawer ? 'drawer' : wide ? 'wide' : ''}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === ref.current) close();
      }}
    >
      <div className="dialog-inner">
        <header className="dialog-head">
          <h2 id={id}>{title}</h2>
          <button className="icon" aria-label="关闭" onClick={close}>
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function Popup({
  trigger,
  label,
  children,
  button = 'icon',
  side = 'right',
}: {
  trigger: ReactNode;
  label: string;
  children: ReactNode;
  button?: string;
  side?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <div ref={ref} className="popup" onClick={(event) => event.stopPropagation()}>
      <button
        className={`${button} ${open ? 'open' : ''}`}
        title={label}
        aria-label={label}
        aria-expanded={open}
        onClick={() => {
          const bounds = ref.current!.getBoundingClientRect();
          setAbove(bounds.bottom > innerHeight - 260 && bounds.top > 260);
          setOpen(!open);
        }}
      >
        {trigger}
      </button>
      {open && (
        <div className={`pop-menu ${side} ${above ? 'above' : ''}`} onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

export function MenuItem({
  icon: Icon,
  label,
  onClick,
  checked,
  danger = false,
}: {
  icon?: LucideIcon;
  label: string;
  onClick: () => void;
  checked?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      className={`menu-item ${checked ? 'selected' : ''} ${danger ? 'danger' : ''}`}
      onClick={onClick}
    >
      {Icon && <Icon size={16} />}
      {label}
      {checked && <Check className="end" size={16} />}
    </button>
  );
}

export function tone(tag: string) {
  const index = topics.indexOf(tag);
  return `tone-${index === -1 ? 7 : index}`;
}

export function Tags({
  tags,
  onTag,
  selected,
}: {
  tags: string[];
  onTag?: (tag: string) => void;
  selected?: string[];
}) {
  return (
    <div className="tags">
      {tags.map((tag) =>
        onTag ? (
          <button
            type="button"
            aria-pressed={selected?.includes(tag)}
            key={tag}
            className={`tag ${tone(tag)}`}
            onClick={(event) => {
              event.stopPropagation();
              onTag(tag);
            }}
          >
            {selected?.includes(tag) && <Check size={13} />}
            {tag}
          </button>
        ) : (
          <span className={`tag ${tone(tag)}`} key={tag}>
            {tag}
          </span>
        ),
      )}
    </div>
  );
}

export function compactNumber(value?: number) {
  if (value == null) return '—';
  return value >= 10000
    ? `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`
    : value.toLocaleString('en-US');
}

export function saveText(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyCitation(paper: Paper, notify: (message: string) => void) {
  try {
    await navigator.clipboard.writeText(cite(paper));
    notify('已复制 BibTeX 引用');
  } catch {
    saveText(cite(paper), `${paper.id}.bib`);
    notify('已导出 BibTeX 文件');
  }
}

export function Status({
  value,
  choose,
}: {
  value: (typeof statuses)[number];
  choose: (status: (typeof statuses)[number]) => void;
}) {
  return (
    <Popup
      label="阅读状态"
      button={`status status-${statuses.indexOf(value)}`}
      trigger={
        <>
          <i />
          {value}
          <ChevronDown size={14} />
        </>
      }
    >
      {statuses.map((status, index) => (
        <MenuItem
          key={status}
          icon={[Circle, BookOpen, Check][index]}
          label={status}
          checked={status === value}
          onClick={() => choose(status)}
        />
      ))}
    </Popup>
  );
}

function Cover({ paper }: { paper: Paper }) {
  if (paper.cover != null)
    return <div aria-hidden="true" title="主题插画" className={`cover atlas atlas-${paper.cover}`} />;
  const offset = Array.from(paper.id).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 10;
  return (
    <div aria-hidden="true" className={`cover procedural ${tone(paper.tags[0])}`}>
      <svg viewBox="0 0 200 130" preserveAspectRatio="xMidYMid slice">
        {Array.from({ length: 36 }, (_, index) => (
          <ellipse
            key={index}
            cx="100"
            cy="65"
            rx={68 + Math.sin(index / 9) * 12}
            ry={16 + index * 0.7}
            transform={`rotate(${index * (offset * 0.3 + 1.8) + offset * 16} 100 65)`}
          />
        ))}
      </svg>
    </div>
  );
}

export type CardActions = {
  show: (paper: Paper, view?: 'overview' | 'review' | 'translate' | 'notes') => void;
  update: (paper: Paper, message?: string) => Promise<Paper | undefined>;
  edit: (paper: Paper) => void;
  filter: (tag: string) => void;
  notify: (message: string) => void;
  refresh: (paper: Paper) => Promise<void>;
  collect: (paper: Paper) => Promise<void>;
  trash: (paper: Paper) => void;
  purge: (paper: Paper) => void;
};

export function PaperCard({
  paper,
  actions,
  feed = false,
  notes = false,
  loading = false,
}: {
  paper: Paper;
  actions: CardActions;
  feed?: boolean;
  notes?: boolean;
  loading?: boolean;
}) {
  const { show, update, filter, edit, notify, refresh, collect } = actions;
  const score = scoreOf(paper);
  const authors = paper.authors.slice(0, 3).join(', ');
  const status = paper.status || '未读';
  const open = () => show(paper, notes ? 'notes' : 'overview');
  return (
    <article className="paper" onClick={open}>
      <Cover paper={paper} />
      <div className="paper-main">
        <h3>
          <button
            onClick={(event) => {
              event.stopPropagation();
              open();
            }}
          >
            {paper.title}
          </button>
        </h3>
        <div className="byline">
          <span title={paper.authors.join(', ')}>
            {authors || '未记录作者'}
            {paper.authors.length > 3 ? ' et al.' : ''}
          </span>
          <b>{feed ? paper.published : paper.venue || paper.published?.slice(0, 4) || '未标注来源'}</b>
        </div>
        <Tags tags={paper.tags} onTag={filter} />
        {notes && (
          <div className="note-excerpt">
            {paper.note?.trim() && <p className="note-preview">{paper.note}</p>}
            {imagesOf(paper.noteDoc)
              .slice(0, 3)
              .map((src, index) => (
                <img key={index} loading="lazy" src={src} alt="笔记插图" />
              ))}
          </div>
        )}
        <div className="metrics" onClick={(event) => event.stopPropagation()}>
          <button
            title={
              paper.citations == null
                ? '引用量未收录'
                : `OpenAlex · ${paper.citations.toLocaleString('en-US')} 次引用 · ${paper.citationsAt}`
            }
            onClick={() => show(paper)}
          >
            <Quote className="quotes" size={15} />
            {compactNumber(paper.citations)}
          </button>
          {paper.repo ? (
            <a
              href={`https://github.com/${paper.repo}`}
              target="_blank"
              rel="noreferrer"
              title={`${paper.repo} · ${paper.stars?.toLocaleString('en-US') ?? '—'} Stars`}
            >
              <GitHub size={16} />
              {compactNumber(paper.stars)}
            </a>
          ) : (
            <span title="尚未关联代码仓库">
              <GitHub size={16} />
              暂未收录
            </span>
          )}
          {!feed && (
            <>
              <i />
              <button
                className="score"
                title={paper.score != null ? '我的质量评分（满分 10）' : '导读参考分，可在评阅中修改'}
                onClick={() => show(paper, 'review')}
              >
                <Star size={16} fill={score != null ? 'currentColor' : 'none'} />
                {score?.toFixed(1) ?? '评分'}
              </button>
            </>
          )}
          {!!paper.understanding && (
            <button className="understood" onClick={() => show(paper, 'review')}>
              认知 {paper.understanding}/5
            </button>
          )}
          {!feed && !paper.deleted && (
            <button className={hasNote(paper) ? 'noted' : ''} onClick={() => show(paper, 'notes')}>
              <FilePenLine size={15} />
              笔记
            </button>
          )}
          <i />
          <button className="translate" onClick={() => show(paper, 'translate')}>
            <Languages size={16} />
            翻译
          </button>
        </div>
      </div>
      <div className="row-actions" onClick={(event) => event.stopPropagation()}>
        {feed ? (
          <button className="soft small" disabled={loading} onClick={() => collect(paper)}>
            {loading ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />}加入文献库
          </button>
        ) : paper.deleted ? (
          <div className="trash-tools">
            <button
              className="soft small"
              disabled={loading}
              onClick={() => update({ ...paper, deleted: false }, '已恢复到文献库')}
            >
              <RotateCcw size={15} />
              恢复
            </button>
            <button
              className="icon danger"
              aria-label="彻底删除"
              title="彻底删除"
              disabled={loading}
              onClick={() => actions.purge(paper)}
            >
              <Trash2 size={17} />
            </button>
          </div>
        ) : (
          <>
            <div className="row-tools">
              <button
                className={`icon bookmark ${paper.favorite ? 'on' : ''}`}
                aria-label={paper.favorite ? '取消收藏' : '收藏'}
                title={paper.favorite ? '取消收藏' : '收藏'}
                onClick={() =>
                  update(
                    { ...paper, favorite: !paper.favorite },
                    paper.favorite ? '已取消收藏' : '已加入我的收藏',
                  )
                }
              >
                <Bookmark size={19} fill={paper.favorite ? 'currentColor' : 'none'} />
              </button>
              <Popup trigger={<Ellipsis size={20} />} label="更多操作">
                <MenuItem icon={FilePenLine} label="阅读笔记" onClick={() => show(paper, 'notes')} />
                <MenuItem icon={Star} label="评分与分区" onClick={() => show(paper, 'review')} />
                <MenuItem icon={Pencil} label="编辑文献" onClick={() => edit(paper)} />
                <MenuItem icon={Copy} label="复制 BibTeX" onClick={() => copyCitation(paper, notify)} />
                <MenuItem icon={RefreshCw} label="更新引用与 Star" onClick={() => refresh(paper)} />
                <hr />
                <MenuItem
                  icon={Trash2}
                  label="移入回收站"
                  danger
                  onClick={() => actions.trash(paper)}
                />
              </Popup>
            </div>
            <Status value={status} choose={(value) => update({ ...paper, status: value })} />
          </>
        )}
      </div>
    </article>
  );
}
