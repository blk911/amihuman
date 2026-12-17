#!/usr/bin/env tsx
// Paste cleanup, Markdown rendering safety, and post-body preview.

import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PostBody } from "@/components/posts/PostBody";
import { repairTruncatedMarkdown, postBodyWordPreview } from "@/lib/posts/body-preview";
import { htmlToMarkdown } from "@/lib/posts/html-to-markdown";
import { applyPostFormat } from "@/lib/posts/markdown-editing";
import { parsePostMarkdown, postBodyLooksPlain, type PostInline } from "@/lib/posts/parse-post-markdown";
import { preparePastedPost } from "@/lib/posts/prepare-pasted-post";
import { postLinkProps } from "@/lib/posts/safe-href";
import { unwrapHardWraps } from "@/lib/posts/unwrap-hard-wraps";

const treatise =
  "Why there is no singularity—only an intelligence continuum—why every action still ends at a human\ndecision point, and why (n + 1) dissolves the myth of a final equation.";

const treatiseJoined =
  "Why there is no singularity—only an intelligence continuum—why every action still ends at a human decision point, and why (n + 1) dissolves the myth of a final equation.";

function inlineLinks(nodes: PostInline[]): string[] {
  const hrefs: string[] = [];
  for (const node of nodes) {
    if (node.type === "link") {
      hrefs.push(node.href);
      hrefs.push(...inlineLinks(node.children));
    } else if (node.type === "strong" || node.type === "em") {
      hrefs.push(...inlineLinks(node.children));
    }
  }
  return hrefs;
}

function blockText(source: string): string {
  return parsePostMarkdown(source)
    .map((block) => {
      if (block.type === "p" || block.type === "h") return flatten(block.children);
      if (block.type === "ul" || block.type === "ol") return block.items.map((item) => flatten(item.children)).join("|");
      if (block.type === "quote") return "quote";
      return block.type;
    })
    .join("\n");
}

function flatten(nodes: PostInline[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text") return node.text;
      if (node.type === "br") return "\n";
      if (node.type === "code") return node.text;
      if (node.type === "strong") return `*${flatten(node.children)}*`;
      if (node.type === "em") return `/${flatten(node.children)}/`;
      if (node.type === "link") return flatten(node.children);
      return "";
    })
    .join("");
}

console.log("post paste and body markdown\n");

{
  const joined = unwrapHardWraps(treatise);
  assert.equal(joined, treatiseJoined, "treatise hard wrap rejoins mid-sentence");
}

{
  const source = [
    "THE CONTINUUM",
    "",
    "The Intelligence Continuum",
    "",
    "Why there is no singularity—only an intelligence continuum—why every action still ends at a human",
    "decision point, and why (n + 1) dissolves the myth of a final equation.",
    "",
    "- First point that wraps",
    "  onto the next line",
    "- Second point",
    "",
    "1. Numbered",
    "2. Also numbered",
    "",
    "Going to the store",
    "Back later",
  ].join("\n");
  const cleaned = unwrapHardWraps(source);
  assert.match(cleaned, /^THE CONTINUUM\n\nThe Intelligence Continuum\n\n/);
  assert.ok(cleaned.includes(treatiseJoined));
  assert.ok(cleaned.includes("- First point that wraps onto the next line\n- Second point"));
  assert.ok(cleaned.includes("1. Numbered\n2. Also numbered"));
  assert.ok(cleaned.includes("Going to the store\n\nBack later"));
  assert.equal(unwrapHardWraps("intelli-\ngence"), "intelligence");
}

{
  const plain = "Just a short status\nwith a line break";
  const preview = postBodyWordPreview(plain);
  assert.equal(preview.truncated, false);
  assert.equal(preview.text, plain);
  assert.equal(postBodyLooksPlain(plain), true);
}

{
  const words = Array.from({ length: 120 }, (_, index) => `w${index}`);
  const body = words.join(" ");
  const preview = postBodyWordPreview(body, 100);
  assert.equal(preview.truncated, true);
  assert.equal(preview.text, words.slice(0, 100).join(" "));
  assert.equal(repairTruncatedMarkdown(preview.text), preview.text);
}

{
  const head = Array.from({ length: 98 }, () => "word").join(" ");
  const body = `${head} **alpha beta gamma** tail`;
  const preview = postBodyWordPreview(body, 100);
  assert.equal(preview.truncated, true);
  assert.ok(preview.text.endsWith("**"), preview.text);
  assert.ok(!preview.text.includes("gamma"));
  const parsed = parsePostMarkdown(preview.text);
  const strong = parsed.flatMap((block) => (block.type === "p" ? block.children : [])).some((node) => node.type === "strong");
  assert.equal(strong, true);
}

{
  const head = Array.from({ length: 99 }, () => "word").join(" ");
  const body = `${head} [hello world](https://example.com/path)`;
  const preview = postBodyWordPreview(body, 100);
  assert.equal(preview.truncated, true);
  assert.ok(!preview.text.includes("[hello"), preview.text);
  assert.ok(!preview.text.includes("https://"), preview.text);
}

{
  const docs = `
    <b style="font-weight:normal;" id="docs-internal-guid-123">
      <p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;">
        <span style="font-size:11pt;font-family:Arial;color:#000000;background-color:transparent;font-weight:400;font-style:normal;">Hello </span>
        <span style="font-size:11pt;font-family:Arial;color:#ff0000;background-color:#ffff00;font-weight:700;">bold</span>
        <span style="font-family:Georgia;font-style:italic;color:#1155cc;"> italic</span>
      </p>
      <h1 style="font-family:Arial;color:#20124d"><span>Title</span></h1>
      <ul><li>One</li><li>Two</li></ul>
      <blockquote><p>A quote</p></blockquote>
      <p><a href="https://example.com">Example</a></p>
    </b>`;
  const markdown = htmlToMarkdown(docs);
  assert.ok(markdown.startsWith("Hello **bold** *italic*"), markdown);
  assert.ok(markdown.includes("# Title"));
  assert.ok(markdown.includes("- One\n- Two"));
  assert.ok(markdown.includes("> A quote"));
  assert.ok(markdown.includes("[Example](https://example.com)"));
  assert.equal(markdown.includes("font-family"), false);
  assert.equal(markdown.includes("#ff0000"), false);
  assert.equal(markdown.includes("Arial"), false);
}

{
  const word = `
    <html><head><style>p { font-family: Calibri; color: #1f4e79; }</style></head>
    <body>
      <!--StartFragment-->
      <p class=MsoNormal>Hello <b>world</b> and <i>more</i>.</p>
      <h2 style="font-family:Calibri;color:#1F4E79">A Heading</h2>
      <p class=MsoListParagraph style="mso-list:l0 level1 lfo1"><span style="font-family:Symbol">·<span>&nbsp;</span></span>Alpha</p>
      <p class=MsoListParagraph style="mso-list:l0 level1 lfo1"><span>· </span>Beta</p>
      <p><a href="javascript:alert(1)" onclick="alert(1)">click</a></p>
      <script>alert(1)</script>
      <!--EndFragment-->
    </body></html>`;
  const markdown = htmlToMarkdown(word);
  assert.match(markdown, /Hello \*\*world\*\* and \*more\*\./);
  assert.ok(markdown.includes("## A Heading"), markdown);
  assert.ok(markdown.includes("- Alpha"), markdown);
  assert.ok(markdown.includes("- Beta"), markdown);
  assert.equal(markdown.includes("javascript:"), false);
  assert.equal(markdown.includes("alert"), false);
  assert.equal(markdown.includes("<"), false);
  assert.ok(markdown.includes("click"));
}

{
  const pdfHtml = `<div><p>Why there is no singularity—only an intelligence continuum—why every action still ends at a human</p><p>decision point, and why (n + 1) dissolves the myth of a final equation.</p></div>`;
  assert.equal(preparePastedPost({ html: pdfHtml, plain: treatise }), treatiseJoined);
}

{
  const pasted = preparePastedPost({ plain: treatise });
  assert.equal(pasted, treatiseJoined);
  const blocks = parsePostMarkdown("[click](javascript:alert(1))\n\nSee https://example.com/docs.\n\n[ok](https://example.com)");
  const hrefs = blocks.flatMap((block) => (block.type === "p" ? inlineLinks(block.children) : []));
  assert.deepEqual(hrefs, ["https://example.com/docs", "https://example.com"]);
  assert.equal(postLinkProps("javascript:alert(1)"), null);
  assert.equal(postLinkProps("data:text/html,hi"), null);
  assert.equal(postLinkProps("https://example.com")?.rel, "noopener noreferrer");
  assert.equal(blockText("snake_case and 2 * 3 stay plain"), "snake_case and 2 * 3 stay plain");
  assert.equal(postBodyLooksPlain("snake_case and 2 * 3"), true);
  assert.equal(postBodyLooksPlain("#hashtag stays text\nsecond line"), true);
}

{
  assert.equal(htmlToMarkdown("<p><b><i>both</i></b></p>"), "***both***");
  assert.equal(
    htmlToMarkdown("<p>He stopped.</p><p>e.e. cummings was the reason.</p>"),
    "He stopped.\n\ne.e. cummings was the reason.",
  );
  const rendered = renderToStaticMarkup(
    createElement(PostBody, {
      text: [
        "# Title",
        "",
        "Hello **world** and *more*.",
        "",
        "***both***",
        "",
        "> A quote",
        "",
        "- One",
        "- Two",
        "",
        "1) Numbered",
        "",
        "[ok](https://example.com)",
        "",
        "[x](javascript:alert(1))",
        "",
        "See https://example.com/docs.",
      ].join("\n"),
    }),
  );
  assert.match(rendered, /<h3/);
  assert.match(rendered, /<strong/);
  assert.match(rendered, /<em/);
  assert.match(rendered, /<blockquote/);
  assert.match(rendered, /<ul/);
  assert.match(rendered, /<ol/);
  assert.match(rendered, /href="https:\/\/example.com"/);
  assert.match(rendered, /target="_blank"/);
  assert.match(rendered, /rel="noopener noreferrer"/);
  assert.equal(rendered.includes("javascript:"), false);
  assert.equal(rendered.includes("<script"), false);
  assert.equal(rendered.includes("**"), false);

  const plain = renderToStaticMarkup(createElement(PostBody, { text: "Hello\nworld" }));
  assert.match(plain, /whitespace-pre-wrap/);
  assert.ok(plain.includes("Hello"));
  assert.ok(plain.includes("world"));
  assert.equal(plain.includes("<strong"), false);
  assert.equal(plain.includes("<h3"), false);

  const linked = renderToStaticMarkup(createElement(PostBody, { text: "See https://example.com/docs." }));
  assert.match(linked, /href="https:\/\/example.com\/docs"/);
  assert.ok(linked.includes(">."));
}

{
  const bold = applyPostFormat("hello world", 6, 11, "bold");
  assert.equal(bold.insert, "**world**");
  const italicOnBold = applyPostFormat("**world**", 2, 7, "italic");
  assert.equal(italicOnBold.insert, "*world*");
  assert.equal(italicOnBold.replaceStart, 2);
  const heading = applyPostFormat("Title", 0, 0, "heading");
  assert.equal(heading.insert, "## Title");
  const quote = applyPostFormat("A line", 0, 1, "quote");
  assert.equal(quote.insert, "> A line");
  const list = applyPostFormat("Item", 0, 4, "list");
  assert.equal(list.insert, "- Item");
}

console.log("  PASS  post paste, preview, and markdown safety");
