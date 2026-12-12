<div align="center">
  <img src="public/favicon.svg" width="58" alt="" />
  <h1>PaperLens</h1>
  <p>面向 3D 视觉和自动驾驶的开源文献库</p>
  <p>Search new papers, organize a reading list and keep illustrated notes in your browser.</p>
  <p><a href="https://iamxii.github.io/PaperLens/"><strong>打开在线版 · Try PaperLens</strong></a>　·　<a href="#quick-start">Quick start</a>　·　<a href="LICENSE">MIT</a></p>
  <p>如果 PaperLens 对你有帮助，欢迎给这个项目点个 ⭐ Star。</p>
</div>

![PaperLens 的山脊点云插画](src/ridge.webp)

PaperLens 把论文检索、交叉分类、评阅和图文笔记放在同一个工作区里。打开网页就能使用，无需账号、后端或模型 API Key。界面使用简体中文。

## 第一次使用

1. 在顶部输入 `LoopMap`。输入时会筛选本地文献，按回车或点 **联网搜**，即可检索标题和摘要。找到 [Structure-from-Motion by Looping a Feedforward Transformer](https://arxiv.org/abs/2612.10865) 后，点 **加入文献库**。也可以从 **添加文献** 导入 arXiv 编号、论文链接、DOI 或手动录入。
2. 侧栏多选 **自动驾驶** 和 **3DGS**，默认显示同时满足两个条件的论文。点 **满足任一** 可切换到并集。内置方向还包括 3D 重建、3D 生成、世界模型、前馈模型和 NVS，支持自定义标签和关键词。
3. 点论文旁的星形评分，打开 **评分与分区**。可以直接指定高质量或普通论文，也可以按评分自动分区。默认阈值为 8.5 分，个人评分优先于示例导读分。缺少评分时显示「待评分」。独立的 0–5 级认知程度记录从了解问题到可以复现、拓展的进度。
4. 点 **笔记**，在正文里粘贴截图、拖入文件，或使用图片按钮。支持小标题、加粗、高亮、列表、引用、撤销和重做。图片可点击放大或删除。用 `⌘/Ctrl + S` 或 **保存笔记** 保存。纯图片笔记也会收录在侧栏「阅读笔记」。
5. **前沿追踪** 汇总新论文，并标记未读动态。页面打开且可见时约每四小时检查一次，也可手动更新。**设置与导出 → 方向与追踪** 可以关闭自动检查。自定义关键词在本地匹配获取到的候选论文，覆盖范围取决于上游索引。

示例书目有 30 篇论文。想从空书架开始，可在 **设置与导出** 将未改动的示例一次性移入回收站。删除论文后可以从回收站恢复，彻底删除前请先备份。

## 数据与备份

- 文献、评分、笔记和图片使用当前浏览器的 IndexedDB。视图偏好使用 localStorage。不同设备、浏览器或站点之间不会自动同步。请在清除浏览器数据、更换设备或迁移站点前导出备份。
- **设置与导出 → 导出 JSON** 会保存文献、回收站、笔记图片、评分和追踪设置。图片接受 PNG、JPEG、WebP，每张最多 16 MB，浏览器在本机重编码，最长边限制为 2400 像素。备份是明文文件，请妥善保管。
- 在另一台设备打开 **导入备份**，查看合并预览再确认。导入会保留本机已修改的同名、同编号或同 DOI 记录，仅自动替换编号相同的原始示例。是否恢复工作区设置可单独勾选。支持旧版含 `papers` 和 `prefs` 的 JSON 及纯文字笔记。BibTeX 用于写作引用，无法恢复笔记。
- 导读、参考分和插画用于示例。插画由 AI 生成，未使用论文原图。导读分是主观选读建议。示例指标为 2026 年 12 月 12 至 13 日的快照。论文原文、外部项目及第三方代码各自适用原许可。

## 联网功能

应用不调用大语言模型，不消耗 OpenAI Token。各公共数据源可能有请求限额、索引延迟或网络限制。显示「—」表示未取得指标，刷新失败会保留旧值。

| 操作 | 访问的数据源与请求内容 |
| --- | --- |
| 联网搜与编号导入 | [DataCite](https://api.datacite.org/) 检索 arXiv 元数据，[Hugging Face Papers](https://huggingface.co/papers) 查询论文编号和仓库，[Crossref](https://www.crossref.org/) 查询 DOI |
| 前沿追踪 | 向 DataCite 请求内置方向的新作，读取 Hugging Face 每日论文。自定义关键词在本地过滤 |
| 详情 → 更新指标 | [OpenAlex](https://openalex.org/) 按论文编号、DOI 或标题匹配被引数，GitHub API 根据仓库名更新 Star 和许可。仓库关联需要自行核实 |
| 中英翻译 | 内置双语导读可直接查看。按 **翻译成中文** 后将当前英文发送给 [MyMemory](https://mymemory.translated.net/)。请勿发送保密文本 |

应用不会把阅读笔记和图片上传到 GitHub。共享设备上的其他使用者可能访问同一浏览器配置中的数据。处理敏感资料时，建议使用独立浏览器配置和独立站点域名。

## Quick start

Use the [hosted app](https://iamxii.github.io/PaperLens/) or run a copy locally. The interface is in Simplified Chinese. Type to filter the library, press Enter for online search, and use **笔记** for illustrated notes. No server or API key is required. Export a JSON backup before clearing site data. Your library stays in the current browser and does not sync between devices.

Use Node.js 24 and npm.

```sh
git clone https://github.com/IAMXII/PaperLens.git
cd PaperLens
npm ci
npm run dev
```

`npm run check` runs TypeScript. `npm run build` checks the code and builds the static app in `dist/`. Run `npm run preview` to inspect that build. Serve the files over HTTPS or localhost.

To publish a fork, enable Actions, choose **Settings → Pages → GitHub Actions**, then run **Publish PaperLens** under Actions. The workflow publishes only `dist/` on pushes to `main`. Vite uses relative asset URLs so a project subpath works.

The main modules are `src/lib/library.ts` for classification and scoring, `src/lib/store.ts` for storage and backup validation, `src/lib/research.ts` for public data providers, and `src/components/Notebook.tsx` for the rich text editor. Please keep real libraries, screenshots with private text, and credentials out of contributions.

Licensed under [MIT](LICENSE).
