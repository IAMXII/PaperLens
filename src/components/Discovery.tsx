import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Globe, LoaderCircle, Plus, Search } from 'lucide-react';
import { discover } from '@/lib/research';
import { paperUrl, samePaper, type Paper, type Preferences } from '@/lib/library';
import { errorText, Modal, Tags, type CardActions } from './desk';

type Props = {
  initial: string;
  library: Paper[];
  feed: Paper[];
  extra: Preferences['extra'];
  actions: CardActions;
  close: () => void;
  pending: boolean;
};

export function Discovery({ initial, library, feed, extra, actions, close, pending }: Props) {
  const [term, setTerm] = useState(initial);
  const [searched, setSearched] = useState('');
  const [result, setResult] = useState<Awaited<ReturnType<typeof discover>>>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  async function search(query: string) {
    const value = query.trim();
    if (!value) return;
    const sequence = ++request.current;
    setTerm(value);
    setBusy(true);
    setError('');
    setSearched(value);
    setResult(undefined);
    try {
      const found = await discover(value, feed, extra);
      if (sequence === request.current) setResult(found);
    } catch (reason) {
      if (sequence === request.current) setError(errorText(reason));
    } finally {
      if (sequence === request.current) setBusy(false);
    }
  }
  useEffect(() => {
    if (initial) void search(initial);
  }, []);
  return (
    <Modal title="联网搜索论文" close={close} wide>
      <div className="dialog-body scroll-area discovery">
        <form
          className="query-line"
          onSubmit={(event) => {
            event.preventDefault();
            void search(term);
          }}
        >
          <input
            autoFocus
            aria-label="联网搜索关键词"
            type="search"
            maxLength={300}
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="方法名、英文关键词、作者、arXiv 或 DOI"
          />
          <button className="primary" disabled={!term.trim() || busy}>
            <Search size={16} />
            搜索
          </button>
        </form>
        {!searched && (
          <div className="examples">
            <p className="hint">可搜标题和摘要中的方法名，试试下面的关键词。</p>
            {['LoopMap', 'Gaussian Splatting', 'autonomous driving', 'world model'].map((word) => (
              <button className="soft small" key={word} onClick={() => search(word)}>
                {word}
              </button>
            ))}
          </div>
        )}
        {busy && (
          <div className="empty">
            <LoaderCircle className="spin" />
            正在检索「{searched}」…
          </div>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {result && (
          <>
            <p role="status" className="discovery-count">
              <Globe size={15} />
              {result.online ? '检索结果与本地快照' : '索引暂不可用，以下为本地快照'} ·{' '}
              {result.items.length} 篇
            </p>
            {!result.items.length && (
              <p className="hint">没有匹配结果，可以缩短关键词，或粘贴 arXiv 编号和 DOI。</p>
            )}
            {result.items.map((item) => {
              const saved = library.find((row) => samePaper(row, item));
              return (
                <article key={item.id} className="hit">
                  <h3>
                    <a href={paperUrl(item)} rel="noreferrer" target="_blank">
                      {item.title}
                      <ArrowUpRight size={15} />
                    </a>
                  </h3>
                  {item.titleZh && <p className="hit-cn">{item.titleZh}</p>}
                  <p className="hint">
                    {item.published} · {item.authors.slice(0, 4).join(', ')}
                    {item.authors.length > 4 ? ' et al.' : ''}
                  </p>
                  {!!item.summary && (
                    <details>
                      <summary>查看{item.guide ? '导读' : '摘要'}</summary>
                      <p className="prose">{item.summaryZh || item.summary}</p>
                    </details>
                  )}
                  <div className="hit-actions">
                    <Tags tags={item.tags} />
                    {saved ? (
                      <button className="outline small" onClick={() => actions.show(saved)}>
                        <Check size={15} />
                        {saved.deleted ? '在回收站' : '已入库 · 查看'}
                      </button>
                    ) : (
                      <button
                        className="soft small"
                        disabled={pending}
                        onClick={() => actions.collect(item)}
                      >
                        <Plus size={15} />
                        加入文献库
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </>
        )}
        <p className="hint">
          关键词提交给 DataCite 检索 arXiv。编号查询也会访问 Hugging Face 或
          Crossref。请勿输入未公开内容。
        </p>
      </div>
    </Modal>
  );
}
