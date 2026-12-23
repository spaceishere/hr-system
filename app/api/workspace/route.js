import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { database, documents } from "../../../lib/store";
import { searchDocuments } from "../../../lib/documents";
import { draftPolicy, summarize } from "../../../lib/assistant";

export const runtime = "nodejs";
const browserStorage = process.env.VERCEL === "1" || process.env.HR_BROWSER_STORAGE === "1";
const limit = (browserStorage ? 4 : 20) * 1024 * 1024;
const formats = new Set([".pdf", ".docx", ".xlsx", ".xls", ".txt"]);

async function extract(file, extension) {
  if (extension === ".txt") return new TextDecoder("utf-8", { fatal: true }).decode(file);
  if (extension === ".docx") {
    const { default: mammoth } = await import("mammoth");
    return (await mammoth.extractRawText({ buffer: file })).value;
  }
  if (extension === ".pdf") {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: new Uint8Array(file) });
    try { return (await parser.getText()).text; }
    finally { await parser.destroy(); }
  }
  const { default: xlsx } = await import("xlsx");
  const workbook = xlsx.read(file, { type: "buffer", sheetRows: 10000 });
  return workbook.SheetNames.map(name =>
    [name, ...xlsx.utils.sheet_to_json(workbook.Sheets[name], { header: 1, blankrows: false, raw: false })
      .map(row => row.filter(value => value !== undefined).join(" · "))].join("\n")
  ).join("\n\n");
}

function error(message, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function GET() {
  return browserStorage ? NextResponse.json([], { headers: { "X-Workspace-Storage": "browser" } }) : NextResponse.json(documents());
}

export async function POST(request) {
  try {
    if (request.headers.get("content-type")?.includes("application/json")) {
      const body = await request.json();
      if (browserStorage && body.action !== "export") return error("Энэ үйлдэл браузерийн хадгалалт ашиглана.", 405);
      if (body.action === "search") {
        if (typeof body.question !== "string" || !body.question.trim() || body.question.length > 2000) return error("Асуултаа оруулна уу.");
        const groups = searchDocuments(body.question, documents());
        try {
          return NextResponse.json({ groups, summary: await summarize(body.question, groups) });
        } catch (exception) {
          console.error(exception);
          return NextResponse.json({ groups, aiUnavailable: true });
        }
      }
      if (body.action === "draft") {
        if (typeof body.title !== "string" || !body.title.trim() || body.title.length > 250 ||
            typeof body.content !== "string" || body.content.length > 8000) return error("Гарчиг болон 8000 хүртэл тэмдэгттэй тайлбар оруулна уу.");
        try {
          const content = await draftPolicy(body.title, body.content);
          if (content) return NextResponse.json({ content });
          return error("AI ноорог үүсгэхийн тулд локал Ollama загварыг тохируулна уу.", 503);
        } catch (exception) {
          console.error(exception);
          return error("Локал AI загвартай холбогдож чадсангүй.", 503);
        }
      }
      if (body.action === "export") {
        if (typeof body.title !== "string" || typeof body.content !== "string" || !body.content.trim() || body.content.length > 250000) return error("Экспортлох агуулгаа оруулна уу.");
        const { Document, Packer, Paragraph, HeadingLevel } = await import("docx");
        const doc = new Document({ sections: [{ children: [
          new Paragraph({ text: body.title, heading: HeadingLevel.TITLE }),
          ...body.content.split(/\r?\n/u).map(text => new Paragraph(text))
        ] }] });
        return new Response(await Packer.toBuffer(doc), {
          headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }
        });
      }
      if (body.action !== "save") return error("Үйлдэл танигдсангүй.");
      const { id, title, content } = body;
      if (typeof title !== "string" || !title.trim() || title.length > 250 ||
          typeof content !== "string" || !content.trim() || content.length > 250000) return error("Гарчиг болон агуулгаа шалгана уу.");
      const connection = database();
      if (id) {
        const result = connection.prepare("UPDATE documents SET title = ?, content = ? WHERE id = ?").run(title.trim(), content.trim(), id);
        if (!result.changes) return error("Баримт олдсонгүй.", 404);
        return NextResponse.json({ id });
      }
      const newId = randomUUID();
      connection.prepare("INSERT INTO documents VALUES (?, ?, ?, ?, ?, ?, ?, NULL)")
        .run(newId, title.trim(), "draft", "", 0, new Date().toISOString(), content.trim());
      return NextResponse.json({ id: newId }, { status: 201 });
    }
    if (Number(request.headers.get("content-length")) > limit + 65536) return error((browserStorage ? "Файл 4 МБ-аас хэтрэхгүй байна." : "Файл 20 МБ-аас хэтрэхгүй байна."), 413);
    const form = await request.formData();
    const file = form.get("file");
    const kind = form.get("kind");
    if (!(file instanceof File) || !["policy", "law"].includes(kind)) return error("Файл болон ангилал сонгоно уу.");
    const extension = path.extname(file.name).toLowerCase();
    if (!formats.has(extension)) return error("PDF, DOCX, XLSX, XLS эсвэл TXT файл сонгоно уу.");
    if (!file.size || file.size > limit) return error("Файл хоосон эсвэл хэмжээний хязгаараас хэтэрсэн байна.", 413);
    const buffer = Buffer.from(await file.arrayBuffer());
    let content;
    try { content = (await extract(buffer, extension)).trim(); }
    catch (exception) {
      console.error(exception);
      return error("Файлын агуулгыг уншиж чадсангүй. Файлын төрлийг шалгана уу.", 422);
    }
    if (!content) return error("Файлаас текст олдсонгүй. Скан PDF бол эхлээд текст таниулна уу.", 422);
    if (content.length > 250000) return error("Баримтын текст 250,000 тэмдэгтээс хэтэрсэн байна.", 422);
    const id = randomUUID();
    const title = path.basename(file.name, extension).slice(0, 250);
    const created = new Date().toISOString();
    if (browserStorage) {
      return NextResponse.json({ id, title, kind, name: file.name, size: file.size, created, content }, { status: 201 });
    }
    database().prepare("INSERT INTO documents VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, title, kind, file.name, file.size, created, content, buffer);
    return NextResponse.json({ id }, { status: 201 });
  } catch (exception) {
    console.error(exception);
    return error("Үйлдлийг дуусгаж чадсангүй.", 500);
  }
}

export function DELETE(request) {
  if (browserStorage) return error("Энэ үйлдэл браузерийн хадгалалт ашиглана.", 405);
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return error("Баримтын дугаар шаардлагатай.");
  const result = database().prepare("DELETE FROM documents WHERE id = ?").run(id);
  if (!result.changes) return error("Баримт олдсонгүй.", 404);
  return NextResponse.json({ id });
}
