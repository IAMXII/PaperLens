import { openDB, type DBSchema } from 'idb';
import { z } from 'zod';
import type { JSONContent } from '@tiptap/core';
import {
  defaults,
  doiPattern,
  repoPattern,
  samePaper,
  statuses,
  topics,
  type Feed,
  type Paper,
  type Preferences,
} from './library';
import { track } from './research';
import sample from './sample.json';

interface Library extends DBSchema {
  papers: { key: string; value: Paper };
  settings: { key: string; value: Preferences };
  feeds: { key: string; value: Feed };
}

export const storageKey =
  'paperlens:' + location.pathname.replace(/(index\.html)?$/, '').replace(/\/$/, '');
const open = () =>
  openDB<Library>(storageKey, 1, {
    upgrade(database) {
      const papers = database.createObjectStore('papers', { keyPath: 'id' });
      sample.papers.forEach((paper, index) =>
        papers.add({ ...paper, added: sample.papers.length - index, version: 1 }),
      );
      database.createObjectStore('settings').put({ ...defaults, version: 1 }, 'prefs');
      database
        .createObjectStore('feeds')
        .put({ items: sample.news, time: 0, sources: ['精选快照'] }, 'latest');
    },
  });
let pending: ReturnType<typeof open> | undefined;
async function connect() {
  try {
    pending ??= open();
    return await pending;
  } catch {
    pending = undefined;
    throw new Error('本机文献库无法打开，请允许浏览器保存网站数据后重试。');
  }
}

const marks = z.array(
  z.object({ type: z.enum(['bold', 'italic', 'underline', 'strike', 'code', 'highlight']) }),
);
const string = z.string();
const number = z.number().finite().nonnegative();
const link = string
  .url()
  .regex(/^https?:\/\//i)
  .optional();
const score = number.max(10).optional();
const documentNode = z.object({
  type: z.enum([
    'doc',
    'paragraph',
    'text',
    'heading',
    'bulletList',
    'orderedList',
    'listItem',
    'blockquote',
    'codeBlock',
    'image',
    'hardBreak',
    'horizontalRule',
  ]),
  attrs: z.record(z.unknown()).optional(),
  text: string.optional(),
  marks: marks.optional(),
  content: z.array(z.unknown()).optional(),
});

function cleanNode(value: unknown, depth = 0, parent = ''): JSONContent {
  const invalid = () => new Error('笔记格式无效。请使用 PaperLens 导出的 JSON 文件。');
  if (depth > 64) throw invalid();
  const { type, attrs, text, marks, content } = documentNode.parse(value);
  if ((depth === 0) !== (type === 'doc')) throw invalid();
  const inline = ['paragraph', 'heading', 'codeBlock'].includes(parent);
  if (
    inline !== (type === 'text' || type === 'hardBreak') ||
    ['bulletList', 'orderedList'].includes(parent) !== (type === 'listItem')
  )
    throw invalid();
  if (type === 'text') {
    if (!text) throw invalid();
    return { type, text, marks };
  }
  if (type === 'image') {
    const src = attrs?.src;
    if (
      typeof src !== 'string' ||
      !/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i.test(src)
    )
      throw invalid();
    return { type, attrs: { src, alt: typeof attrs?.alt === 'string' ? attrs.alt : '笔记插图' } };
  }
  if (type === 'hardBreak' || type === 'horizontalRule') return { type };
  if (!inline && !['heading', 'paragraph', 'codeBlock'].includes(type) && !content?.length)
    throw invalid();
  const node: JSONContent = {
    type,
    content: content?.map((child) => cleanNode(child, depth + 1, type)),
  };
  if (type === 'heading') node.attrs = { level: attrs?.level === 3 ? 3 : 2 };
  if (type === 'orderedList')
    node.attrs = { start: typeof attrs?.start === 'number' ? attrs.start : 1 };
  return node;
}

const paperSchema = z.object({
  id: string.regex(/^[\w.-]{1,128}$/),
  title: string.trim().min(1),
  authors: z.array(string),
  venue: string,
  published: string,
  tags: z.array(string).transform((tags) => [...new Set(tags)]),
  summary: string,
  link,
  project: link,
  doi: string.regex(doiPattern).optional(),
  repo: string.regex(repoPattern).optional(),
  license: string.optional(),
  stars: number.optional(),
  citations: number.optional(),
  alex: string.regex(/^W\d+$/).optional(),
  starsAt: string.optional(),
  citationsAt: string.optional(),
  starsSource: string.optional(),
  cover: number.int().max(7).optional(),
  titleZh: string.optional(),
  summaryZh: string.optional(),
  guide: string.optional(),
  suggested: score,
  score,
  tier: z.enum(['高质量', '普通论文']).optional(),
  understanding: number.int().max(5).optional(),
  status: z.enum(statuses).optional(),
  note: string.optional(),
  noteDoc: z
    .unknown()
    .transform((value) => cleanNode(value))
    .optional(),
  favorite: z.boolean().optional(),
  deleted: z.boolean().optional(),
  added: number.optional(),
  version: number.int().optional(),
});
const prefsSchema = z.object({
  extra: z
    .array(z.object({ name: string.trim().min(1).max(36), words: string.max(150) }))
    .transform((list) =>
      list.filter(
        (item, index) =>
          !topics.includes(item.name) && list.findIndex((row) => row.name === item.name) === index,
      ),
    ),
  muted: z.array(string),
  threshold: number.min(1).max(10),
  auto: z.boolean(),
  opened: z.array(string),
  version: number.int().optional(),
});

export async function readIndex() {
  const database = await connect();
  const transaction = database.transaction(['papers', 'settings', 'feeds']);
  const [papers, prefs, feed] = await Promise.all([
    transaction.objectStore('papers').getAll(),
    transaction.objectStore('settings').get('prefs'),
    transaction.objectStore('feeds').get('latest'),
  ]);
  return { papers, prefs: prefs!, feed: feed! };
}

function checkVersion(current?: { version?: number }, next?: { version?: number }) {
  if (current?.version !== next?.version)
    throw new Error('其他标签页已修改这条记录。请保留当前草稿并刷新页面。');
}

export async function saveSettings(value: Preferences) {
  const next = prefsSchema.parse(value);
  const transaction = (await connect()).transaction('settings', 'readwrite');
  checkVersion(await transaction.store.get('prefs'), next);
  const saved = { ...next, version: (next.version || 0) + 1 };
  await transaction.store.put(saved, 'prefs');
  await transaction.done;
  return saved;
}

export async function storePaper(value: Paper) {
  const result = paperSchema.safeParse(value);
  if (!result.success) throw new Error('请检查文献字段，链接应以 http:// 或 https:// 开头。');
  const paper = result.data;
  const transaction = (await connect()).transaction('papers', 'readwrite');
  const current = await transaction.store.get(paper.id);
  checkVersion(current, paper);
  if (!current || current.title !== paper.title) {
    const items = await transaction.store.getAll();
    if (items.some((item) => item.id !== paper.id && samePaper(item, paper)))
      throw new Error('文献库或回收站中已有该论文。');
  }
  const saved = { ...paper, version: (paper.version || 0) + 1 };
  await transaction.store.put(saved);
  await transaction.done;
  return saved;
}

export async function purge(paper: Paper) {
  const transaction = (await connect()).transaction('papers', 'readwrite');
  const current = await transaction.store.get(paper.id);
  checkVersion(current, paper);
  if (!current?.deleted) throw new Error('请先将文献移至回收站。');
  await transaction.store.delete(paper.id);
  await transaction.done;
}

export async function refreshNews() {
  const database = await connect();
  const preferences = await database.get('settings', 'prefs');
  const previous = await database.get('feeds', 'latest');
  const feed = await track(previous!, preferences!.extra);
  await database.put('feeds', feed, 'latest');
  return feed;
}

const backup = z.object({ papers: z.array(paperSchema), prefs: prefsSchema });
export type Backup = z.infer<typeof backup>;

export async function parseBackup(file: File) {
  try {
    const data = backup.parse(JSON.parse(await file.text()));
    if (new Set(data.papers.map((item) => item.id)).size !== data.papers.length) throw new Error();
    return data;
  } catch {
    throw new Error('备份文件格式异常，未修改本机文献库。请使用 PaperLens 导出的完整 JSON。');
  }
}

export function mergePlan(local: Paper[], incoming: Paper[]) {
  const accepted: Paper[] = [];
  for (const item of incoming) {
    const previous = local.find((row) => samePaper(row, item));
    if (previous && (previous.id !== item.id || !isExample(previous))) continue;
    if (accepted.some((row) => samePaper(row, item))) continue;
    accepted.push({
      ...item,
      cover: item.cover ?? previous?.cover,
      version: (previous?.version || 1) + 1,
    });
  }
  return accepted;
}

export function isExample(item: Paper) {
  return (
    item.version === 1 &&
    !item.deleted &&
    (item.added ?? Infinity) <= sample.papers.length &&
    sample.papers.some((seed) => seed.id === item.id)
  );
}

export async function archiveExamples() {
  const transaction = (await connect()).transaction('papers', 'readwrite');
  const examples = (await transaction.store.getAll()).filter(isExample);
  await Promise.all(
    examples.map((item) => transaction.store.put({ ...item, deleted: true, version: 2 })),
  );
  await transaction.done;
  return examples.length;
}

export async function restoreBackup(backup: Backup, prefs: Preferences, restorePrefs: boolean) {
  const transaction = (await connect()).transaction(['papers', 'settings'], 'readwrite');
  const settings = transaction.objectStore('settings');
  const papers = transaction.objectStore('papers');
  const previous = await settings.get('prefs');
  if (restorePrefs) checkVersion(previous, prefs);
  const accepted = mergePlan(await papers.getAll(), backup.papers);
  await Promise.all([
    ...accepted.map((item) => papers.put(item)),
    ...(restorePrefs
      ? [settings.put({ ...backup.prefs, version: (previous!.version || 1) + 1 }, 'prefs')]
      : []),
  ]);
  await transaction.done;
  return accepted.length;
}
