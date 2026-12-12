import { useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import type { JSONContent } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Highlight from '@tiptap/extension-highlight';
import {
  Bold,
  Heading2,
  Highlighter,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Trash2,
  Undo2,
  LoaderCircle,
} from 'lucide-react';
import { Modal } from './desk';

export function plainNote(text: string): JSONContent {
  return {
    type: 'doc',
    content: text
      .split('\n')
      .map((line) => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] })),
  };
}

async function asImage(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw new Error('请使用 PNG、JPEG 或 WebP 图片。');
  if (file.size > 16 * 1024 * 1024) throw new Error('单张图片请控制在 16 MB 以内。');
  const bitmap = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('当前浏览器无法处理图片。');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL('image/webp', 0.92);
    if (!src.startsWith('data:image/')) throw new Error('图片解码失败。');
    return { type: 'image', attrs: { src, alt: '笔记插图' } };
  } finally {
    bitmap.close();
  }
}

type NotebookProps = {
  value?: JSONContent;
  text: string;
  onChange: (doc: JSONContent, text: string) => void;
  onBusy: (busy: boolean) => void;
  busy: boolean;
};

export default function Notebook({ value, text, onChange, onBusy, busy }: NotebookProps) {
  const input = useRef<HTMLInputElement>(null);
  const working = useRef(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{ src: string; pos: number }>();
  const [drag, setDrag] = useState(false);
  async function insert(files: File[], position?: number) {
    if (working.current || !files.length || !editor) return;
    working.current = true;
    setError('');
    onBusy(true);
    try {
      const images = [];
      for (const file of files) images.push(await asImage(file));
      if (editor.isDestroyed) return;
      const chain = editor.chain().focus();
      if (position !== undefined) chain.setTextSelection(position);
      if (!chain.insertContent([...images, { type: 'paragraph' }]).run())
        throw new Error('请在正文段落中插入图片。');
    } catch (reason) {
      setError(
        reason instanceof Error && /[\u4e00-\u9fff]/.test(reason.message)
          ? reason.message
          : '无法读取图片，请尝试另一张截图。',
      );
    } finally {
      working.current = false;
      onBusy(false);
    }
  }
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: false, heading: { levels: [2, 3] } }),
      Image.configure({ allowBase64: true }),
      Highlight,
    ],
    content: value || plainNote(text),
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        'aria-label': '图文笔记正文',
        role: 'textbox',
        'aria-multiline': 'true',
        spellcheck: 'false',
      },
      handleDOMEvents: {
        paste(view, event) {
          const clipboard = event.clipboardData;
          if (!clipboard) return false;
          const files = Array.from(clipboard.files).filter((file) => file.type.startsWith('image/'));
          if (files.length) {
            event.preventDefault();
            void insert(files);
            return true;
          }
          if (
            clipboard.getData('text/html') &&
            !clipboard.getData('text/html').includes('data-pm-slice')
          ) {
            event.preventDefault();
            const plain = clipboard.getData('text/plain');
            if (plain) view.pasteText(plain);
            else setError('请复制图片本身或直接粘贴截图。');
            return true;
          }
          return false;
        },
        drop(view, event) {
          setDrag(false);
          if (!event.dataTransfer?.files.length) return false;
          event.preventDefault();
          const point = view.posAtCoords({ left: event.clientX, top: event.clientY });
          void insert(Array.from(event.dataTransfer.files), point?.pos);
          return true;
        },
      },
      transformPastedHTML: (html) =>
        html.replace(/<img\b[^>]*>/gi, (tag) =>
          /\bsrc="data:image\/(?:webp|jpeg|png);base64,[\w+/]+=*"/i.test(tag) ? tag : '',
        ),
      handleClickOn(_view, _pos, node, nodePos) {
        if (node.type.name !== 'image') return false;
        setPreview({ src: node.attrs.src, pos: nodePos });
        return true;
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getJSON(), editor.getText({ blockSeparator: '\n' })),
  });
  if (!editor) return null;
  const tools = [
    {
      icon: Heading2,
      label: '小标题',
      active: editor.isActive('heading'),
      run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      icon: Bold,
      label: '加粗',
      active: editor.isActive('bold'),
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      icon: Italic,
      label: '斜体',
      active: editor.isActive('italic'),
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      icon: Highlighter,
      label: '高亮',
      active: editor.isActive('highlight'),
      run: () => editor.chain().focus().toggleHighlight().run(),
    },
    {
      icon: List,
      label: '项目列表',
      active: editor.isActive('bulletList'),
      run: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      icon: ListOrdered,
      label: '有序列表',
      active: editor.isActive('orderedList'),
      run: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      icon: Quote,
      label: '引用',
      active: editor.isActive('blockquote'),
      run: () => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      icon: Undo2,
      label: '撤销',
      disabled: !editor.can().undo(),
      run: () => editor.chain().focus().undo().run(),
    },
    {
      icon: Redo2,
      label: '重做',
      disabled: !editor.can().redo(),
      run: () => editor.chain().focus().redo().run(),
    },
  ];
  return (
    <section className="note-panel">
      <div
        className={`notebook ${drag ? 'drag' : ''}`}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes('Files')) {
            event.preventDefault();
            setDrag(true);
          }
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDrag(false);
          if (!editor.view.dom.contains(event.target as Node))
            void insert(Array.from(event.dataTransfer.files));
        }}
      >
        <div className="format-bar" role="toolbar" aria-label="笔记格式">
          {tools.map(({ label, icon: Icon, active, run, disabled }) => (
            <button
              key={label}
              type="button"
              className="icon"
              title={label}
              aria-label={label}
              aria-pressed={active}
              disabled={disabled}
              onMouseDown={(event) => event.preventDefault()}
              onClick={run}
            >
              <Icon size={16} />
            </button>
          ))}
          <input
            hidden
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            onChange={(event) => {
              void insert(Array.from(event.target.files || []));
              event.target.value = '';
            }}
          />
          <button
            type="button"
            className="insert-image"
            disabled={busy}
            title="插入图片"
            onClick={() => input.current?.click()}
          >
            {busy ? <LoaderCircle className="spin" size={17} /> : <ImagePlus size={17} />}图片
          </button>
        </div>
        <div className="note-sheet">
          {editor.isEmpty && (
            <div className="note-placeholder">
              记录关键方法、实验结果和你的想法…
              <br />
              可以直接粘贴截图，或把图片拖到这里。
            </div>
          )}
          <EditorContent editor={editor} />
        </div>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <p className="hint">⌘ / Ctrl + V 粘贴截图，点击图片可放大或删除。⌘ / Ctrl + S 保存。</p>
      {preview && (
        <Modal title="笔记插图" wide close={() => setPreview(undefined)}>
          <div className="zoom scroll-area">
            <img src={preview.src} alt="放大后的笔记插图" />
          </div>
          <footer className="dialog-footer">
            <button
              className="link danger start"
              onClick={() => {
                if (editor.state.doc.nodeAt(preview.pos)?.attrs.src === preview.src)
                  editor.chain().setNodeSelection(preview.pos).deleteSelection().run();
                setPreview(undefined);
              }}
            >
              <Trash2 size={15} />
              删除图片
            </button>
            <button className="outline" onClick={() => setPreview(undefined)}>
              返回笔记
            </button>
          </footer>
        </Modal>
      )}
    </section>
  );
}
