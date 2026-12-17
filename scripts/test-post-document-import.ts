#!/usr/bin/env tsx
// Document import and rich-text Markdown round-trip.

import assert from "node:assert/strict";
import { AlignmentType, Document, HeadingLevel, LevelFormat, Packer, Paragraph, TextRun } from "docx";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { generateHTML, generateJSON } from "@tiptap/html";
import { editorHtmlToMarkdown, markdownToEditorHtml } from "@/lib/posts/editor-markdown";
import { extractDocxMarkdown } from "@/lib/posts/extract-docx";
import { extractPdfMarkdown } from "@/lib/posts/extract-pdf";
import { importPlainDocument } from "@/lib/posts/import-plain-document";
import { createPostEditorExtensions } from "@/lib/posts/rich-editor-extensions";
import { preparePastedPost } from "@/lib/posts/prepare-pasted-post";
import { unwrapHardWraps } from "@/lib/posts/unwrap-hard-wraps";

const extensions = createPostEditorExtensions("Share a post…");

function hardWrap(text: string, width: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && next.length > width) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines;
}

async function main() {
console.log("post document import\n");

{
  const paragraphs = [
    "The Myth of the Singularity",
    "THE INTELLIGENCE CONTINUUM AND THE DECISION POINT · SPENCER WENDT · DECEMBER 2026",
    "Why there is no singularity—only an intelligence continuum—why every action still ends at a human decision point, and why (n + 1) dissolves the myth of a final equation.",
    "A Word That Tells a Story",
    '"Singularity" has become one of those words society adopts to carry a narrative. Like "climate change," it sounds precise and means whatever the speaker needs it to mean.',
    "Now that they can, the theory says, they will leap past us into knowledge no human has ever touched. Even Sam Altman has started calling it a gentle singularity.",
    "Extrapolation is not a leap. Nothing suggests these systems will cross from the known into an infinite store of undiscovered knowledge and simply make it known.",
    "Nothing Leaps. It Spreads.",
    "That is not how anything has evolved in Earth's 4.5 billion years. When the internet became a public utility in 1994, people called it the end of times.",
  ];
  const pasted = paragraphs.flatMap((paragraph) => hardWrap(paragraph, 72)).join("\n");
  assert.equal(pasted.includes("\n\n"), false, "PDF clipboard fixture has no blank lines");
  const cleaned = unwrapHardWraps(pasted);
  const blocks = cleaned.split(/\n{2,}/).map((block) => block.trim());
  assert.ok(blocks.length > 4, cleaned);
  assert.ok(blocks.some((block) => block === "A Word That Tells a Story"), cleaned);
  assert.ok(blocks.some((block) => block === "Nothing Leaps. It Spreads."), cleaned);
  assert.ok(blocks.some((block) => block.startsWith("Now that they can")), cleaned);
  assert.ok(cleaned.includes("at a human decision point"), cleaned);
  assert.equal(cleaned.includes("equation. A Word"), false, cleaned);
  assert.equal(cleaned.includes("known. Nothing Leaps"), false, cleaned);
  assert.equal(cleaned.includes("Spreads. That is not"), false, cleaned);
  assert.equal(cleaned.includes("mean. Now that"), false, cleaned);
  assert.equal(preparePastedPost({ plain: pasted }).includes("Nothing Leaps. It Spreads."), true);
}

{
  const markdown = ["# Title", "", "Paragraph one stays whole.", "", "Paragraph two stays apart."].join("\n");
  assert.equal(importPlainDocument(markdown), markdown);
  const wrapped = hardWrap(
    "Going to the store later today because the list is long and the aisle wraps halfway through the sentence",
    64,
  );
  const rejoined = importPlainDocument(wrapped.join("\n"));
  assert.equal(rejoined.includes("\n"), false, rejoined);
  assert.ok(rejoined.startsWith("Going to the store later today"));
}

{
  const bytes = await buildSamplePdf();
  const markdown = await extractPdfMarkdown(bytes);
  assert.match(markdown, /^# The Myth of the Singularity/m, markdown);
  assert.match(markdown, /^## A Word That Tells a Story/m, markdown);
  assert.match(markdown, /^## Nothing Leaps\. It Spreads\./m, markdown);
  assert.ok(markdown.includes("human decision point. What comes next is extrapolation."), markdown);
  assert.ok(markdown.includes("**bold**"), markdown);
  assert.ok(markdown.includes("*italic*"), markdown);
  assert.ok(markdown.includes("- Fire kept predators out"), markdown);
  assert.ok(markdown.includes("- Later it lit candles"), markdown);
  assert.ok(markdown.includes("1. First principle"), markdown);
  assert.ok(markdown.includes("2. Second principle"), markdown);
  assert.equal(markdown.includes("human\ndecision"), false, markdown);
  assert.equal(markdown.includes("decision point. This sentence"), false, markdown);
  assert.equal(markdown.includes("words. Nothing Leaps"), false, markdown);
  const blocks = markdown.split(/\n\n+/);
  assert.ok(blocks.length >= 6, markdown);
}

{
  const bytes = await buildSampleDocx();
  const markdown = await extractDocxMarkdown(bytes);
  assert.match(markdown, /^# The Myth of the Singularity/m, markdown);
  assert.match(markdown, /^## A Word That Tells a Story/m, markdown);
  assert.ok(markdown.includes("**bold**"), markdown);
  assert.ok(markdown.includes("*italic*"), markdown);
  assert.ok(markdown.includes("> Extrapolation is not a leap."), markdown);
  assert.ok(markdown.includes("- Fire kept predators out"), markdown);
  assert.ok(markdown.includes("- Later it lit candles"), markdown);
  assert.match(markdown, /1\. First principle/, markdown);
  assert.match(markdown, /2\. Second principle/, markdown);
  assert.equal(markdown.includes("words. Extrapolation"), false, markdown);
}

{
  const source = [
    "# The Myth of the Singularity",
    "",
    "Hello **bold** and *italic* words.",
    "",
    "## A Word That Tells a Story",
    "",
    "> Extrapolation is not a leap.",
    "",
    "- Fire kept predators out",
    "- Later it lit candles",
    "",
    "1. First principle",
    "2. Second principle",
    "",
    "See [example](https://example.com).",
    "",
    "***both***",
  ].join("\n");
  const html = markdownToEditorHtml(source);
  const json = generateJSON(html, extensions);
  const roundTripHtml = generateHTML(json, extensions);
  const back = editorHtmlToMarkdown(roundTripHtml);
  assert.equal(back, source, back);
}

console.log("  PASS  pdf, docx, paste breaks, and editor markdown");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

async function buildSamplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const italic = await doc.embedFont(StandardFonts.TimesRomanItalic);
  let y = 740;
  const draw = (text: string, size: number, face: typeof font, x = 72) => {
    page.drawText(text, { x, y, size, font: face });
  };
  draw("The Myth of the Singularity", 22, bold);
  y -= 36;
  draw("A Word That Tells a Story", 16, bold);
  y -= 30;
  draw("Why there is no singularity, only an intelligence continuum, and every action still ends at a human", 12, font);
  y -= 15;
  draw("decision point. What comes next is extrapolation.", 12, font);
  y -= 30;
  let x = 72;
  const parts: Array<{ text: string; face: typeof font }> = [
    { text: "This sentence has ", face: font },
    { text: "bold", face: bold },
    { text: " and ", face: font },
    { text: "italic", face: italic },
    { text: " words.", face: font },
  ];
  for (const part of parts) {
    page.drawText(part.text, { x, y, size: 12, font: part.face });
    x += part.face.widthOfTextAtSize(part.text, 12);
  }
  y -= 32;
  draw("Nothing Leaps. It Spreads.", 16, bold);
  y -= 30;
  draw("That is not how anything has evolved. It spreads outward.", 12, font);
  y -= 30;
  draw("• Fire kept predators out", 12, font, 84);
  y -= 15;
  draw("• Later it lit candles", 12, font, 84);
  y -= 30;
  draw("1. First principle", 12, font, 84);
  y -= 15;
  draw("2. Second principle", 12, font, 84);
  return doc.save();
}

async function buildSampleDocx(): Promise<Uint8Array> {
  const doc = new Document({
    styles: {
      paragraphStyles: [
        {
          id: "Quote",
          name: "Quote",
          basedOn: "Normal",
          next: "Normal",
          quickStyle: true,
        },
      ],
    },
    numbering: {
      config: [
        {
          reference: "post-numbers",
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: "%1.",
              alignment: AlignmentType.START,
            },
          ],
        },
      ],
    },
    sections: [
      {
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun("The Myth of the Singularity")],
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            children: [new TextRun("A Word That Tells a Story")],
          }),
          new Paragraph({
            children: [
              new TextRun("This sentence has "),
              new TextRun({ text: "bold", bold: true }),
              new TextRun(" and "),
              new TextRun({ text: "italic", italics: true }),
              new TextRun(" words."),
            ],
          }),
          new Paragraph({
            style: "Quote",
            children: [new TextRun("Extrapolation is not a leap.")],
          }),
          new Paragraph({ text: "Fire kept predators out", bullet: { level: 0 } }),
          new Paragraph({ text: "Later it lit candles", bullet: { level: 0 } }),
          new Paragraph({ text: "First principle", numbering: { reference: "post-numbers", level: 0 } }),
          new Paragraph({ text: "Second principle", numbering: { reference: "post-numbers", level: 0 } }),
        ],
      },
    ],
  });
  const buffer = await Packer.toBuffer(doc);
  return new Uint8Array(buffer);
}
