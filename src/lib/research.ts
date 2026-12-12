import {
  arxivPattern,
  classify,
  doiPattern,
  repoPattern,
  type Feed,
  type Paper,
  type Preferences,
} from './library';

import sample from './sample.json';
const today = () => new Date().toISOString().slice(0, 10);
const compact = (text: string) => text.replace(/\s+/g, ' ').trim();
const webLink = (url?: string) => (url && /^https?:\/\//i.test(url) ? url : undefined);
const normalized = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

async function remote(url: string, timeout = 8200) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeout),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

function decode(text: string) {
  const named: Record<string, string> = { amp: '&', quot: '"', apos: "'", gt: '>', lt: '<', nbsp: ' ' };
  return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (token, key: string) => {
    if (!key.startsWith('#')) return named[key] ?? token;
    const point = Number(key.slice(1).replace(/^x/i, '0x'));
    return Number.isInteger(point) && point <= 0x10ffff ? String.fromCodePoint(point) : token;
  });
}

type DataCiteEntry = {
  id: string;
  attributes: {
    titles: { title: string }[];
    creators: { name: string; givenName?: string; familyName?: string }[];
    dates: { date: string; dateType: string }[];
    descriptions?: { description: string; descriptionType: string }[];
    publicationYear: number;
  };
};

function fromDataCite(record: DataCiteEntry): Paper | undefined {
  const id = record.id.replace(/^10\.48550\/arxiv\./i, '');
  if (!arxivPattern.test(id)) return;
  const info = record.attributes;
  const title = compact(info.titles[0]?.title || '');
  const published =
    info.dates.find((entry) => entry.dateType === 'Submitted')?.date.slice(0, 10) ||
    String(info.publicationYear);
  const authors = info.creators
    .map((author) =>
      author.givenName && author.familyName
        ? `${author.givenName} ${author.familyName}`
        : author.name?.split(', ').reverse().join(' '),
    )
    .filter(Boolean);
  if (!title || !authors.length) return;
  const abstract =
    info.descriptions?.find((entry) => entry.descriptionType === 'Abstract') || info.descriptions?.[0];
  const summary = compact(abstract?.description || '');
  const repo = summary
    .match(/https?:\/\/github\.com\/([\w-]+\/[\w.-]+)/i)?.[1]
    ?.replace(/\.$|\.git$/, '');
  return {
    id,
    title,
    published,
    authors,
    summary,
    repo,
    doi: record.id,
    venue: `arXiv ${published.slice(0, 4)}`,
    tags: classify(title, summary),
  };
}

const dataCite = 'https://api.datacite.org/dois';

async function queryArxiv(query: string, latest = false) {
  const params = new URLSearchParams({ query, prefix: '10.48550', 'page[size]': latest ? '70' : '24' });
  if (latest) params.set('sort', '-created');
  const result: { data: DataCiteEntry[] } = await (await remote(`${dataCite}?${params}`)).json();
  return result.data.map(fromDataCite).filter((item): item is Paper => Boolean(item));
}

export function identifierOf(input: string) {
  const raw = input.trim().replace(/^(?:(?:https?:\/\/)?(?:dx\.)?doi\.org\/|doi:\s*)/i, '');
  const match = raw.match(
    /^(?:(?:https?:\/\/)?(?:www\.)?arxiv\.org\/(?:abs|pdf|html)\/|arxiv:\s*|10\.48550\/arxiv\.|(?:https?:\/\/)?huggingface\.co\/papers\/)?(\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?(?:[?#].*)?$/i,
  );
  return match?.[1] || (doiPattern.test(raw) && raw.length <= 240 ? raw.toLowerCase() : '');
}

type HubPaper = {
  id: string;
  title: string;
  summary: string;
  authors: { name: string }[];
  publishedAt: string;
  githubRepo?: string;
  githubStars?: number;
  projectPage?: string;
};

function fromHub(item: HubPaper): Paper {
  const repo = item.githubRepo
    ?.match(/^https?:\/\/github\.com\/([\w-]+\/[\w.-]+)/i)?.[1]
    ?.replace(/\.git$/, '');
  const published = item.publishedAt.slice(0, 10);
  const stars = repo && typeof item.githubStars === 'number' ? item.githubStars : undefined;
  return {
    id: item.id,
    title: compact(item.title),
    summary: compact(item.summary ?? ''),
    authors: item.authors.map((author) => author.name).filter(Boolean),
    published,
    venue: `arXiv ${published.slice(0, 4)}`,
    tags: [],
    project: webLink(item.projectPage),
    repo,
    stars,
    starsAt: stars != null ? today() : undefined,
    starsSource: stars != null ? 'Hugging Face' : undefined,
  };
}

async function daily(): Promise<Paper[]> {
  const items: { paper: HubPaper }[] = await (
    await remote('https://huggingface.co/api/daily_papers?limit=100', 8500)
  ).json();
  return items.flatMap(({ paper }) =>
    paper?.authors && paper.title && paper.publishedAt && arxivPattern.test(paper.id)
      ? [fromHub(paper)]
      : [],
  );
}

function latestArxiv() {
  const terms = [
    'world model',
    'world models',
    '3D generation',
    'feed-forward',
    'feedforward',
    'novel view',
    'Gaussian Splatting',
    '3D reconstruction',
    '4D reconstruction',
    '3DGS',
    '3D scene generation',
    'autonomous driving',
    'driving scene',
    'view synthesis',
    'self-driving',
  ];
  return queryArxiv('titles.title:(' + terms.map((term) => `"${term}"`).join(' OR ') + ')', true);
}

function mergeMetadata(previous: Paper | undefined, paper: Paper, extra: Preferences['extra']) {
  const base = previous?.guide ? previous : paper;
  const tags = [
    ...new Set([...(previous?.tags || []), ...classify(paper.title, paper.summary, extra)]),
  ];
  const merged = {
    ...previous,
    ...base,
    tags,
    repo: paper.repo || previous?.repo,
    project: paper.project || previous?.project,
  };
  if (paper.stars != null)
    Object.assign(merged, {
      stars: paper.stars,
      starsAt: paper.starsAt,
      starsSource: paper.starsSource,
    });
  return merged;
}

export async function track(previous: Feed, extra: Preferences['extra']): Promise<Feed> {
  const [arxiv, hub] = await Promise.all([latestArxiv().catch(() => []), daily().catch(() => [])]);
  const sources = [arxiv.length ? 'arXiv · DataCite' : '', hub.length ? 'Hugging Face' : ''].filter(
    Boolean,
  );
  if (!sources.length) throw new Error('新作源暂不可用，保留上次的追踪结果。');
  const index = new Map(previous.items.map((item) => [item.id, item]));
  for (const paper of [...arxiv, ...hub]) {
    const tags = classify(paper.title, paper.summary, extra);
    if (
      !tags.length ||
      !paper.authors.length ||
      paper.authors.length > 500 ||
      paper.summary.length > 9000
    )
      continue;
    index.set(paper.id, mergeMetadata(index.get(paper.id), paper, extra));
  }
  const items = Array.from(index.values())
    .sort(
      (first, second) =>
        second.published.localeCompare(first.published) || second.id.localeCompare(first.id),
    )
    .slice(0, 110);
  return { items, sources, time: Date.now() };
}

export async function lookup(id: string): Promise<Paper> {
  if (!arxivPattern.test(id)) throw new Error('无效的 arXiv 编号。');
  const [hub, data] = await Promise.all([
    remote(`https://huggingface.co/api/papers/${id}`, 5500)
      .then((response) => response.json() as Promise<HubPaper>)
      .catch(() => null),
    remote(`${dataCite}/10.48550/arxiv.${id}`)
      .then((response) => response.json() as Promise<{ data: DataCiteEntry }>)
      .catch(() => null),
  ]);
  const record = data && fromDataCite(data.data);
  const paper =
    hub?.id === id && hub.title && hub.authors?.length && hub.publishedAt ? fromHub(hub) : record;
  if (!paper) throw new Error('暂未找到该论文，请核对编号或稍后重试。');
  paper.repo ??= record?.repo;
  paper.doi = record?.doi || `10.48550/arxiv.${id}`;
  paper.tags = classify(paper.title, paper.summary);
  return paper;
}

export function importPaper(identifier: string) {
  return doiPattern.test(identifier) ? lookupDOI(identifier) : lookup(identifier);
}

export async function discover(query: string, feed: Paper[], extra: Preferences['extra']) {
  const identifier = identifierOf(query);
  const words = query.toLowerCase().trim().split(/\s+/);
  const known = new Map([...feed, ...sample.news, ...sample.papers].map((paper) => [paper.id, paper]));
  const found = new Map<string, Paper>();
  for (const paper of known.values()) {
    const text = [
      paper.title,
      paper.titleZh,
      paper.repo,
      paper.summary,
      paper.summaryZh,
      ...paper.authors,
      ...paper.tags,
    ]
      .join(' ')
      .toLowerCase();
    if (
      paper.id === identifier ||
      (identifier && identifier === paper.doi?.toLowerCase()) ||
      words.every((word) => text.includes(word))
    )
      found.set(paper.id, paper);
  }
  const terms = query
    .replace(/["\\+!():^*?~{}[\]\/|&]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let online = false;
  try {
    const results = identifier
      ? [await importPaper(identifier)]
      : terms.length
        ? await queryArxiv(terms.map((word) => `"${word}"`).join(' AND '))
        : [];
    for (const item of results) {
      const previous =
        known.get(item.id) ||
        [...known.values()].find(
          (entry) => entry.doi && entry.doi.toLowerCase() === item.doi?.toLowerCase(),
        );
      const combined = mergeMetadata(previous, item, extra);
      found.set(combined.id, combined);
    }
    online = true;
  } catch {
    if (!found.size) throw new Error('暂时无法连接论文索引，未找到本地匹配。请稍后重试或手动录入。');
  }
  return { items: [...found.values()], online };
}

type CrossrefRecord = {
  title?: string[];
  author?: { given?: string; family?: string; name?: string }[];
  abstract?: string;
  'container-title'?: string[];
  'short-container-title'?: string[];
  published?: { 'date-parts': number[][] };
};

export async function lookupDOI(doi: string): Promise<Paper> {
  if (!doiPattern.test(doi)) throw new Error('无效的 DOI。');
  const result = await remote(`https://api.crossref.org/works/${doi}`)
    .then((response) => response.json() as Promise<{ message: CrossrefRecord }>)
    .catch(() => null);
  const record = result?.message;
  const strip = (text: string) => compact(decode(text.replace(/<[^>]+>/g, ' ')));
  const title = strip(record?.title?.[0] || '');
  if (!record || !title) throw new Error('Crossref 暂未找到这条 DOI，可使用 arXiv 编号或手动录入。');
  const summary = strip(record.abstract || '').replace(/^Abstract\s*/i, '');
  const date = record.published?.['date-parts']?.[0] || [];
  const published =
    date.length === 3 ? date.map((value) => String(value).padStart(2, '0')).join('-') : '';
  const authors = (record.author || [])
    .map((author) => author.name || [author.given, author.family].filter(Boolean).join(' '))
    .filter(Boolean);
  const venue = record['short-container-title']?.[0] || record['container-title']?.[0] || '';
  return {
    id: crypto.randomUUID(),
    title,
    authors,
    published,
    summary,
    doi,
    link: `https://doi.org/${doi}`,
    venue: [venue.slice(0, 120), date[0]].filter(Boolean).join(' '),
    tags: classify(title, summary),
  };
}

type Work = { id: string; title: string; cited_by_count: number };
export type Reference = Pick<Paper, 'id' | 'title' | 'alex' | 'repo' | 'doi'>;

async function citations(paper: Reference): Promise<Partial<Paper>> {
  const base = 'https://api.openalex.org/works';
  const select = 'select=id,title,cited_by_count';
  let work: Work | undefined;
  if (paper.alex || paper.doi || arxivPattern.test(paper.id)) {
    const key = paper.alex || `https://doi.org/${paper.doi || '10.48550/arxiv.' + paper.id}`;
    work = await remote(`${base}/${key}?${select}`)
      .then((response) => response.json() as Promise<Work>)
      .catch(() => undefined);
  }
  if (!work && normalized(paper.title).length > 8) {
    const query = encodeURIComponent(paper.title.replace(/[^a-zA-Z0-9 ]/g, ' '));
    const data: { results?: Work[] } = await (
      await remote(`${base}?filter=title.search:${query}&per_page=5&${select}`)
    ).json();
    work = data.results?.find((item) => normalized(item.title || '') === normalized(paper.title));
  }
  if (!work?.id || typeof work.cited_by_count !== 'number') return {};
  return { alex: work.id.split('/').at(-1), citations: work.cited_by_count, citationsAt: today() };
}

async function github(repo?: string): Promise<Partial<Paper>> {
  if (!repo || !repoPattern.test(repo)) return {};
  const data: { stargazers_count?: number; license?: { spdx_id?: string } } = await (
    await remote(`https://api.github.com/repos/${repo}`)
  ).json();
  if (typeof data.stargazers_count !== 'number') return {};
  return {
    stars: data.stargazers_count,
    starsAt: today(),
    starsSource: 'GitHub',
    license: data.license?.spdx_id || 'NOASSERTION',
  };
}

async function repositoryInfo(paper: Reference): Promise<Partial<Paper>> {
  if (paper.repo || !arxivPattern.test(paper.id)) return github(paper.repo);
  const response = await remote(`https://huggingface.co/api/papers/${paper.id}`, 5500);
  const info: HubPaper = await response.json();
  if (info.id !== paper.id || !info.githubRepo) return {};
  const { repo, stars, starsAt, starsSource, project } = fromHub(info);
  if (!repo) return {};
  const current = await github(repo).catch(() => ({}));
  return { repo, stars, starsAt, starsSource, ...(project ? { project } : {}), ...current };
}

export async function metrics(paper: Reference) {
  const [work, repo] = await Promise.all([
    citations(paper).catch(() => ({})),
    repositoryInfo(paper).catch(() => ({})),
  ]);
  return { ...work, ...repo };
}

function segments(text: string) {
  const chunks: string[] = [];
  const encoder = new TextEncoder();
  let current = '',
    length = 0;
  for (const unit of text.match(/\S+\s*/g) ?? []) {
    const size = encoder.encode(unit).length;
    if (size > 490) throw new Error('有一段文字过长，请在合适的地方换行或分段。');
    if (length + size > 490 || (length > 300 && /[.!?]\s*$/.test(current))) {
      chunks.push(current.trim());
      current = '';
      length = 0;
    }
    current += unit;
    length += size;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export async function translate(text: string) {
  const results: string[] = [];
  try {
    for (const part of segments(text)) {
      const params = new URLSearchParams({ q: part, langpair: 'en|zh-CN' });
      const data: {
        responseStatus?: number;
        responseData?: { translatedText: string };
        quotaFinished?: boolean;
      } = await (await remote(`https://api.mymemory.translated.net/get?${params}`, 16000)).json();
      const value = data.responseData?.translatedText;
      if (
        Number(data.responseStatus) !== 200 ||
        data.quotaFinished ||
        !value ||
        /MYMEMORY WARNING/i.test(value)
      )
        throw new Error();
      results.push(decode(value));
    }
    return results.join('');
  } catch {
    throw new Error('翻译服务暂不可用或额度已用尽，可用下方的外部翻译，或稍后重试。');
  }
}
