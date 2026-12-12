import type { JSONContent } from '@tiptap/core';

export const topics = ['3D 重建', '3D 生成', '世界模型', '前馈模型', '3DGS', 'NVS', '自动驾驶'];
export const statuses = ['未读', '在读', '已读'] as const;
export const levels = ['未评估', '了解问题', '理解思路', '掌握方法', '可以复现', '能拓展创新'];
export const arxivPattern = /^\d{4}\.\d{4,5}$/;
export const doiPattern = /^10\.\d{4,9}\/[-._;()/:a-z0-9]+$/i;
export const repoPattern = /^[\w-]+\/[\w.-]+$/;

export interface Paper {
  id: string;
  title: string;
  authors: string[];
  venue: string;
  published: string;
  tags: string[];
  summary: string;
  link?: string;
  doi?: string;
  repo?: string;
  project?: string;
  license?: string;
  stars?: number;
  citations?: number;
  alex?: string;
  starsAt?: string;
  citationsAt?: string;
  starsSource?: string;
  cover?: number;
  titleZh?: string;
  summaryZh?: string;
  guide?: string;
  suggested?: number;
  score?: number;
  tier?: '高质量' | '普通论文';
  understanding?: number;
  status?: (typeof statuses)[number];
  note?: string;
  noteDoc?: JSONContent;
  favorite?: boolean;
  deleted?: boolean;
  added?: number;
  version?: number;
}

export type Preferences = {
  extra: { name: string; words: string }[];
  muted: string[];
  threshold: number;
  auto: boolean;
  opened: string[];
  version?: number;
};

export type Feed = { items: Paper[]; time: number; sources: string[] };
export const defaults: Preferences = { extra: [], muted: [], threshold: 8.5, auto: true, opened: [] };
export const emptyFeed: Feed = { items: [], time: 0, sources: [] };

const patterns = [
  /(?:3d|4d|dynamic|scene|geometric|multi.view|surface|object|spatial|sparse.view|volumetric|dense|human|streaming|gaussian|scalable) reconstruction|reconstruct(?:ing|s)? (?:a |the )?(?:3d|4d|dynamic|scenes)|visual geometry|structure.from.motion|point ?map regression|multi.view stereo|depth estimation/i,
  /(?:3d|4d|scene|world|multi.view)(?: \w+){0,2} (?:generation|generat(?:ive|ing)|diffusion|creation)|generat(?:ing|ive|e) (?:\w+ ){0,2}(?:3d|4d|scenes)|(?:image|text|video).to.(?:3d|4d)|3d.generative|3d.content.creation|3d synthesis/i,
  /world[ -]?(?:foundation )?model|world simulator|generative interactive environments|world action model|predictive world|latent dynamics model|interactive world generation/i,
  /feed[ -]?forward|single forward pass|one forward pass|forward.pass reconstruction/i,
  /gaussian splat|\b[234]d[- ]?gs\b|\b[34]d gaussian|gaussian (?:primitive|scene|reconstruction)|gaussian.splatting/i,
  /novel[ -]view|free.viewpoint|view synthesis|\bnvs\b|radiance field|\bnerf\b|view extrapolation/i,
  /autonomous (?:driving|vehicles?|cars?)|self[- ]driving|driving (?:world|scene|policy|simulator|agent)|end.to.end driving|driverless|intelligent vehicles|nuScenes|Waymo Open|urban driving|自动驾驶/i,
];

export function classify(title: string, summary: string, extra: Preferences['extra'] = []) {
  const text = `${title} ${summary}`;
  const tags = topics.filter((_, index) => patterns[index].test(text));
  if (
    tags.length === 1 &&
    tags[0] === topics[3] &&
    !/3d|4d|gaussian|reconstruct|view|geometr|depth|point cloud|rendering|spatial|pose estimation/i.test(
      text,
    )
  )
    tags.pop();
  for (const topic of extra) {
    if (
      (topic.words || topic.name)
        .toLowerCase()
        .split(/[,，;；]/)
        .some((word) => word.trim() && text.toLowerCase().includes(word.trim()))
    )
      tags.push(topic.name);
  }
  return Array.from(new Set(tags));
}

export function paperUrl(paper: Paper) {
  return arxivPattern.test(paper.id) ? `https://arxiv.org/abs/${paper.id}` : paper.link;
}

export function pdfUrl(paper: Paper) {
  return arxivPattern.test(paper.id) ? `https://arxiv.org/pdf/${paper.id}` : paper.link;
}

export function scoreOf(paper: Paper) {
  return paper.score ?? paper.suggested;
}

export function quality(paper: Paper, threshold: number) {
  if (paper.tier) return paper.tier;
  const score = scoreOf(paper);
  return score == null ? '待评分' : score >= threshold ? '高质量' : '普通论文';
}

export function imagesOf(doc?: JSONContent): string[] {
  if (!doc) return [];
  if (doc.type === 'image') return [doc.attrs?.src];
  return doc.content?.flatMap(imagesOf) || [];
}

export function hasNote(paper: Paper) {
  return Boolean(paper.note?.trim() || imagesOf(paper.noteDoc).length);
}

export function samePaper(first: Paper, second: Paper) {
  return (
    first.id === second.id ||
    Boolean(first.doi && first.doi.toLowerCase() === second.doi?.toLowerCase()) ||
    first.title.trim().toLowerCase() === second.title.trim().toLowerCase()
  );
}

export function yearOf(paper: Paper) {
  return paper.venue.match(/\b(?:19|20)\d\d\b/)?.[0] || paper.published.slice(0, 4);
}

export function byId(papers: Paper[], item: Paper) {
  return papers.some((paper) => paper.id === item.id)
    ? papers.map((paper) => (paper.id === item.id ? item : paper))
    : [item, ...papers];
}

export function cite(paper: Paper) {
  const safe = (text: string) => text.replace(/[{}\\]/g, '').replace(/[&%$#_]/g, '\\$&');
  const key =
    (paper.authors[0]?.split(' ').at(-1) || 'paper').replace(/\W/g, '').toLowerCase() +
    yearOf(paper) +
    paper.id.replace(/\W/g, '');
  const fields: Record<string, string> = {
    title: `{${safe(paper.title)}}`,
    author: paper.authors.map(safe).join(' and '),
    year: yearOf(paper),
    howpublished: safe(paper.venue),
  };
  if (arxivPattern.test(paper.id)) Object.assign(fields, { archivePrefix: 'arXiv', eprint: paper.id });
  if (paper.doi) fields.doi = paper.doi;
  if (paperUrl(paper)) fields.url = paperUrl(paper)!;
  return `@misc{${key},\n${Object.entries(fields)
    .filter(([, value]) => value)
    .map(([field, value]) => `  ${field} = {${value}}`)
    .join(',\n')}\n}`;
}
