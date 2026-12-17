"use client";

import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { Bold, Heading, Italic, List, TextQuote } from "lucide-react";
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import styles from "@/components/posts/rich-post-editor.module.css";
import { editorHtmlToMarkdown, markdownToEditorHtml } from "@/lib/posts/editor-markdown";
import { htmlHasSemanticFormatting } from "@/lib/posts/html-to-markdown";
import { preparePastedPost } from "@/lib/posts/prepare-pasted-post";
import { createPostEditorExtensions } from "@/lib/posts/rich-editor-extensions";

type Props = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  ariaLabel: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
  wrapperClassName?: string;
  onPasteFiles?: (files: FileList) => void;
};

export type MarkdownComposerHandle = {
  insertMarkdown: (markdown: string) => void;
  focus: () => void;
};

export const MarkdownComposerField = forwardRef<MarkdownComposerHandle, Props>(function MarkdownComposerField(
  { value, onChange, placeholder, ariaLabel, id, className, style, wrapperClassName, onPasteFiles },
  ref,
) {
  const onChangeRef = useRef(onChange);
  const onPasteFilesRef = useRef(onPasteFiles);
  const valueRef = useRef(value);
  const editorRef = useRef<Editor | null>(null);
  onChangeRef.current = onChange;
  onPasteFilesRef.current = onPasteFiles;
  valueRef.current = value;

  const extensions = useMemo(() => createPostEditorExtensions(placeholder), [placeholder]);
  const [, setRevision] = useState(0);

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions,
      content: markdownToEditorHtml(value),
      editorProps: {
        attributes: {
          "aria-label": ariaLabel,
          role: "textbox",
          "aria-multiline": "true",
          ...(id ? { id } : {}),
        },
        handlePaste: (_view, event) => handleEditorPaste(event, editorRef, onPasteFilesRef),
        handleDrop: (_view, event) => {
          const files = event.dataTransfer?.files;
          if (!files || files.length === 0 || !onPasteFilesRef.current) return false;
          event.preventDefault();
          event.stopPropagation();
          onPasteFilesRef.current(files);
          return true;
        },
      },
      onUpdate: ({ editor: current }) => {
        const next = editorHtmlToMarkdown(current.getHTML());
        if (next === valueRef.current) return;
        valueRef.current = next;
        onChangeRef.current(next);
      },
    },
    [extensions, ariaLabel, id],
  );

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    const sync = () => setRevision((revision) => revision + 1);
    editor.on("selectionUpdate", sync);
    editor.on("transaction", sync);
    return () => {
      editor.off("selectionUpdate", sync);
      editor.off("transaction", sync);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    const current = editorHtmlToMarkdown(editor.getHTML());
    if (current === value) return;
    valueRef.current = value;
    editor.commands.setContent(markdownToEditorHtml(value), false);
  }, [editor, value]);

  useImperativeHandle(
    ref,
    () => ({
      insertMarkdown(markdown: string) {
        const current = editorRef.current;
        const html = markdownToEditorHtml(markdown);
        if (!current) {
          const existing = valueRef.current.trim();
          const next = existing ? `${existing}\n\n${markdown.trim()}` : markdown.trim();
          valueRef.current = next;
          onChangeRef.current(next);
          return;
        }
        const empty = editorHtmlToMarkdown(current.getHTML()).trim() === "";
        if (empty) current.chain().focus().setContent(html, true).run();
        else current.chain().focus().insertContent(html).run();
      },
      focus() {
        editorRef.current?.commands.focus();
      },
    }),
    [],
  );

  const pressed = {
    bold: editor?.isActive("bold") ?? false,
    italic: editor?.isActive("italic") ?? false,
    heading: editor?.isActive("heading") ?? false,
    quote: editor?.isActive("blockquote") ?? false,
    list: (editor?.isActive("bulletList") || editor?.isActive("orderedList")) ?? false,
  };

  return (
    <div className={wrapperClassName}>
      <div className="mb-1.5 flex items-center gap-0.5" role="toolbar" aria-label="Formatting">
        <FormatButton label="Bold" pressed={pressed.bold} disabled={!editor} onClick={() => editor?.chain().focus().toggleBold().run()}>
          <Bold className="h-3.5 w-3.5" aria-hidden />
        </FormatButton>
        <FormatButton label="Italic" pressed={pressed.italic} disabled={!editor} onClick={() => editor?.chain().focus().toggleItalic().run()}>
          <Italic className="h-3.5 w-3.5" aria-hidden />
        </FormatButton>
        <FormatButton
          label="Heading"
          pressed={pressed.heading}
          disabled={!editor}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading className="h-3.5 w-3.5" aria-hidden />
        </FormatButton>
        <FormatButton
          label="Quote"
          pressed={pressed.quote}
          disabled={!editor}
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
        >
          <TextQuote className="h-3.5 w-3.5" aria-hidden />
        </FormatButton>
        <FormatButton
          label="List"
          pressed={pressed.list}
          disabled={!editor}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        >
          <List className="h-3.5 w-3.5" aria-hidden />
        </FormatButton>
      </div>
      <div className={`${styles.field} ${className ?? ""}`} style={style}>
        {editor ? <EditorContent editor={editor} /> : null}
      </div>
    </div>
  );
});

function handleEditorPaste(
  event: ClipboardEvent,
  editorRef: React.MutableRefObject<Editor | null>,
  onPasteFilesRef: React.MutableRefObject<((files: FileList) => void) | undefined>,
): boolean {
  const files = event.clipboardData?.files;
  if (files && files.length > 0 && onPasteFilesRef.current) {
    onPasteFilesRef.current(files);
    return true;
  }
  const html = event.clipboardData?.getData("text/html") ?? "";
  const plain = event.clipboardData?.getData("text/plain") ?? "";
  if (!html && !plain) return false;
  const markdown = preparePastedPost({ html, plain });
  const normalized = plain.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!htmlHasSemanticFormatting(html) && markdown === normalized) return false;
  const current = editorRef.current;
  if (!current) return false;
  current.chain().focus().insertContent(markdownToEditorHtml(markdown)).run();
  return true;
}

function FormatButton({
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  pressed: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-md border-0 p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-300 disabled:opacity-40 ${
        pressed ? "bg-stone-200 text-stone-900" : "bg-transparent text-stone-500 hover:bg-stone-200/80 hover:text-stone-800"
      }`}
    >
      {children}
    </button>
  );
}
