"use client";

import React, { useLayoutEffect, useRef, type ClipboardEvent, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Bold, Heading, Italic, List, TextQuote } from "lucide-react";
import { applyPostFormat, type PostFormatAction } from "@/lib/posts/markdown-editing";
import { preparePastedPost } from "@/lib/posts/prepare-pasted-post";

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
};

export function MarkdownComposerField({
  value,
  onChange,
  placeholder,
  rows = 8,
  ariaLabel,
  id,
  className,
  style,
  wrapperClassName,
}: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<{ start: number; end: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const pending = pendingSelection.current;
    if (!el || !pending) return;
    pendingSelection.current = null;
    el.setSelectionRange(pending.start, pending.end);
  }, [value]);

  function runFormat(action: PostFormatAction) {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const edit = applyPostFormat(el.value, start, end, action);
    pendingSelection.current = { start: edit.selectionStart, end: edit.selectionEnd };
    replaceUndoably(el, edit.replaceStart, edit.replaceEnd, edit.insert, onChange);
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const html = event.clipboardData.getData("text/html");
    const plain = event.clipboardData.getData("text/plain");
    if (!html && !plain) return;
    const next = preparePastedPost({ html, plain });
    const normalizedPlain = plain.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    if (next === normalizedPlain) return;
    event.preventDefault();
    const el = event.currentTarget;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    pendingSelection.current = { start: start + next.length, end: start + next.length };
    replaceUndoably(el, start, end, next, onChange);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
    const key = event.key.toLowerCase();
    if (key === "b") {
      event.preventDefault();
      runFormat("bold");
    } else if (key === "i") {
      event.preventDefault();
      runFormat("italic");
    }
  }

  return (
    <div className={wrapperClassName}>
      <div className="mb-1.5 flex items-center gap-0.5" role="toolbar" aria-label="Formatting">
        <FormatButton label="Bold" onClick={() => runFormat("bold")}>
          <Bold className="h-3.5 w-3.5" aria-hidden />
        </FormatButton>
        <FormatButton label="Italic" onClick={() => runFormat("italic")}>
          <Italic className="h-3.5 w-3.5" aria-hidden />
        </FormatButton>
        <FormatButton label="Heading" onClick={() => runFormat("heading")}>
          <Heading className="h-3.5 w-3.5" aria-hidden />
        </FormatButton>
        <FormatButton label="Quote" onClick={() => runFormat("quote")}>
          <TextQuote className="h-3.5 w-3.5" aria-hidden />
        </FormatButton>
        <FormatButton label="List" onClick={() => runFormat("list")}>
          <List className="h-3.5 w-3.5" aria-hidden />
        </FormatButton>
      </div>
      <textarea
        ref={ref}
        id={id}
        value={value}
        rows={rows}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={className}
        style={style}
        onChange={(event) => onChange(event.target.value)}
        onPaste={onPaste}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}

function FormatButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md border-0 bg-transparent p-0 text-stone-500 hover:bg-stone-200/80 hover:text-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-300"
    >
      {children}
    </button>
  );
}

function replaceUndoably(
  el: HTMLTextAreaElement,
  start: number,
  end: number,
  text: string,
  onChange: (value: string) => void,
) {
  const previous = el.value;
  const next = previous.slice(0, start) + text + previous.slice(end);
  const cursor = start + text.length;
  el.focus();
  el.setSelectionRange(start, end);
  const inserted = document.execCommand("insertText", false, text);
  if (!inserted || el.value !== next) {
    const descriptor = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value");
    descriptor?.set?.call(el, next);
    el.setSelectionRange(cursor, cursor);
    const tracked = el as HTMLTextAreaElement & { _valueTracker?: { setValue: (value: string) => void } };
    tracked._valueTracker?.setValue(previous);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (el.value !== next) {
    onChange(next);
    return;
  }
  onChange(el.value);
}
