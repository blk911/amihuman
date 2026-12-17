import React, { type ReactNode } from "react";
import { isAllCapsHeader } from "@/lib/posts/text-lines";
import {
  parsePostMarkdown,
  postBodyLooksPlain,
  type PostBlock,
  type PostInline,
} from "@/lib/posts/parse-post-markdown";
import { postLinkProps } from "@/lib/posts/safe-href";

const linkClass =
  "font-medium text-stone-900 underline decoration-stone-300 underline-offset-2 hover:decoration-stone-500";

export function PostBody({ text, trailing }: { text: string; trailing?: ReactNode }) {
  if (postBodyLooksPlain(text)) {
    return (
      <p className="m-0 whitespace-pre-wrap break-words">
        {linkifyPlain(text)}
        {trailing ? <> {trailing}</> : null}
      </p>
    );
  }
  const blocks = parsePostMarkdown(text);
  return (
    <div className="min-w-0">
      <div className="flex flex-col gap-3">{blocks.map((block, index) => renderBlock(block, index, blocks.length))}</div>
      {trailing ? <div className="mt-1">{trailing}</div> : null}
    </div>
  );
}

function renderBlock(block: PostBlock, index: number, blockCount: number): ReactNode {
  const key = index;
  switch (block.type) {
    case "h": {
      const Tag = block.level === 1 ? "h3" : block.level === 2 ? "h4" : "h5";
      const size = block.level === 1 ? "text-[17px]" : block.level === 2 ? "text-[15px]" : "text-sm";
      return (
        <Tag key={key} className={`m-0 font-semibold tracking-tight text-stone-900 ${size}`}>
          {renderInlines(block.children)}
        </Tag>
      );
    }
    case "quote":
      return (
        <blockquote key={key} className="m-0 border-l-2 border-stone-300 pl-3 text-stone-600">
          <div className="flex flex-col gap-2">{block.children.map((child, childIndex) => renderBlock(child, childIndex, block.children.length))}</div>
        </blockquote>
      );
    case "ul":
      return (
        <ul key={key} className="m-0 list-disc space-y-1 pl-5">
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex} className={item.depth > 0 ? "ml-4" : undefined}>
              {renderInlines(item.children)}
            </li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol key={key} className="m-0 list-decimal space-y-1 pl-5">
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex} className={item.depth > 0 ? "ml-4" : undefined}>
              {renderInlines(item.children)}
            </li>
          ))}
        </ol>
      );
    case "pre":
      return (
        <pre key={key} className="m-0 overflow-x-auto whitespace-pre-wrap rounded-lg bg-stone-50 px-3 py-2 font-mono text-[13px] text-stone-800">
          {block.text}
        </pre>
      );
    case "hr":
      return <hr key={key} className="m-0 border-0 border-t border-stone-200" />;
    case "p": {
      const plain = inlineText(block.children);
      const subhead = blockCount > 1 && !plain.includes("\n") && isAllCapsHeader(plain);
      return (
        <p key={key} className={`m-0 break-words ${subhead ? "font-semibold tracking-wide text-stone-800" : ""}`}>
          {renderInlines(block.children)}
        </p>
      );
    }
    default:
      return null;
  }
}

function renderInlines(nodes: PostInline[]): ReactNode[] {
  return nodes.map((node, index) => {
    const key = index;
    switch (node.type) {
      case "text":
        return <span key={key}>{node.text}</span>;
      case "br":
        return <br key={key} />;
      case "strong":
        return (
          <strong key={key} className="font-semibold text-stone-900">
            {renderInlines(node.children)}
          </strong>
        );
      case "em":
        return (
          <em key={key} className="italic">
            {renderInlines(node.children)}
          </em>
        );
      case "code":
        return (
          <code key={key} className="rounded bg-stone-100 px-1 py-px font-mono text-[0.92em] text-stone-800">
            {node.text}
          </code>
        );
      case "link": {
        const props = postLinkProps(node.href);
        if (!props) return <span key={key}>{renderInlines(node.children)}</span>;
        return (
          <a key={key} {...props} className={linkClass}>
            {renderInlines(node.children)}
          </a>
        );
      }
      default:
        return null;
    }
  });
}

function inlineText(nodes: PostInline[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text" || node.type === "code") return node.text;
      if (node.type === "br") return "\n";
      if (node.type === "strong" || node.type === "em" || node.type === "link") return inlineText(node.children);
      return "";
    })
    .join("");
}

function linkifyPlain(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re = /https?:\/\/[^\s<>]+/gi;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const start = match.index;
    if (start > last) nodes.push(text.slice(last, start));
    let href = match[0];
    while (/[.,);:!?]$/.test(href)) href = href.slice(0, -1);
    const props = postLinkProps(href);
    if (props && href) {
      nodes.push(
        <a key={start} {...props} className={linkClass}>
          {href}
        </a>,
      );
      const trailing = match[0].slice(href.length);
      if (trailing) nodes.push(trailing);
    } else {
      nodes.push(match[0]);
    }
    last = start + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  if (!nodes.length) nodes.push(text);
  return nodes;
}
