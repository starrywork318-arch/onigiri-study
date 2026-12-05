import { asList } from "@/lib/list";

// Multi-stage document → topic extraction pipeline (server-only).
//
// Stages: discovery → existing-topic match → completeness audit → validate.
// A vision long-context model (gemini_3_1_pro) reads the file page-by-page, so
// scanned/image PDFs are OCR'd by the model and long lecture decks get fuller
// page-level coverage than a single summarising call. Findings split into:
//   - auto-create: core/subtopic, high confidence, not already in the plan
//   - review (TopicSuggestion): supporting, low-confidence, or audit-sourced
// Existing topics, IDs, frequencies and the Notes/Past-Paper split are never
// touched; matched candidates are skipped (no duplicates).

const VISION_MODEL = "gemini_3_1_pro"; // file_urls + long context + OCR of scans
const MATCH_MODEL = "automatic"; // text-only semantic match, cheaper

const normTitle = (s) => String(s || "").trim().toLowerCase();

const DISCOVERY_SCHEMA = {
  type: "object",
  properties: {
    page_count: { type: "number", description: "total pages in the document" },
    has_text_layer: { type: "boolean", description: "false if scanned images / needs OCR" },
    candidates: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          grand_heading: { type: "string" },
          medical_system: { type: "string" },
          classification: { type: "string", enum: ["core", "subtopic", "supporting"] },
          confidence: { type: "number" },
          evidence: { type: "string" },
          page_numbers: { type: "array", items: { type: "number" } },
        },
        required: ["title", "grand_heading", "classification"],
      },
    },
  },
  required: ["candidates"],
};

const MATCH_SCHEMA = {
  type: "object",
  properties: {
    matches: {
      type: "array",
      items: {
        type: "object",
        properties: {
          candidate_index: { type: "number" },
          existing_topic_id: { type: "string" },
        },
        required: ["candidate_index", "existing_topic_id"],
      },
    },
  },
  required: ["matches"],
};

const GROUP_SCHEMA = {
  type: "object",
  properties: {
    groups: {
      type: "array",
      items: {
        type: "object",
        properties: {
          heading: { type: "string" },
          subtopics: {
            type: "array",
            items: {
              type: "object",
              properties: { title: { type: "string" }, summary: { type: "string" } },
              required: ["title"],
            },
          },
        },
        required: ["heading", "subtopics"],
      },
    },
  },
  required: ["groups"],
};

async function llm(base44, { prompt, schema, file_urls, model }) {
  return base44.asServiceRole.integrations.Core.InvokeLLM({
    prompt,
    file_urls,
    response_json_schema: schema,
    ...(model ? { model } : {}),
  });
}

// The vision model's file attachment caps at ~10 MB. Files over the cap are split
// into page-range PDF chunks (OCR preserved per chunk). Truly huge files are
// refused with a clear failure rather than letting a size error leak in as a topic.
const MAX_EXTRACT_BYTES = 35 * 1024 * 1024; // refuse above this (Worker memory + chunk count)
const CHUNK_TARGET_BYTES = 6 * 1024 * 1024; // aim each PDF chunk ≤ 6 MB
const CHUNK_HARD_BYTES = 9 * 1024 * 1024; // never hand the model a chunk over ~9 MB

const ERR_CANDIDATE_RE = /\b(error|too large|file size|under \d+\s?mb|cannot (read|process|open|load)|unable to (read|process|open|load)|exceeds?\s+(the\s+)?(limit|maximum|size))\b/i;
function looksLikeError(c) {
  return ERR_CANDIDATE_RE.test(String(c?.title || "")) || ERR_CANDIDATE_RE.test(String(c?.evidence || ""));
}

async function fetchFileBytes(base44, file_uri) {
  const { signed_url } = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({ file_uri, expires_in: 300 });
  const res = await fetch(signed_url);
  if (!res.ok) throw new Error(`fetch ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

// Emit one page-range as a chunk, or recursively halve it until each part is under
// the hard cap. A single page that still exceeds the cap (an oversized scanned
// page) is skipped with a log entry rather than handed to the model.
async function flushRange(base44, src, s, e, baseName, log) {
  const { PDFDocument } = await import("pdf-lib");
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, Array.from({ length: e - s }, (_, i) => s + i));
  pages.forEach((p) => out.addPage(p));
  const saved = await out.save();
  if (saved.byteLength > CHUNK_HARD_BYTES) {
    if (e - s <= 1) { log?.({ stage: "chunk-skip", pages: s + 1, bytes: saved.byteLength }); return []; }
    const mid = s + Math.floor((e - s) / 2);
    const a = await flushRange(base44, src, s, mid, baseName, log);
    const b = await flushRange(base44, src, mid, e, baseName, log);
    return [...a, ...b];
  }
  const file = new File([saved], `${baseName}-p${s + 1}-${e}.pdf`, { type: "application/pdf" });
  const { file_uri } = await base44.asServiceRole.integrations.Core.UploadPrivateFile({ file });
  return [{ file_uri, startPage: s + 1, endPage: e }];
}

async function splitPdfIntoChunks(base44, file_uri, baseName, log) {
  const { PDFDocument } = await import("pdf-lib");
  const bytes = await fetchFileBytes(base44, file_uri);
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const bytesPerPage = bytes.byteLength / Math.max(1, total);
  const pagesPerChunk = Math.max(1, Math.floor(CHUNK_TARGET_BYTES / Math.max(1, bytesPerPage)));
  const chunks = [];
  for (let s = 0; s < total; s += pagesPerChunk) {
    const e = Math.min(total, s + pagesPerChunk);
    const part = await flushRange(base44, src, s, e, baseName, log);
    chunks.push(...part);
  }
  return chunks;
}

async function findOrCreateHeading(base44, examId, title, cache) {
  const key = normTitle(title);
  if (!key) return null;
  if (cache?.has(key)) return cache.get(key);
  let heading = cache?.values && [...cache.values()].find((h) => normTitle(h.title) === key);
  if (!heading) {
    const existing = asList(await base44.entities.Topic.filter({ exam_id: examId, is_heading: true }));
    heading = existing.find((h) => normTitle(h.title) === key);
  }
  if (!heading) {
    heading = await base44.entities.Topic.create({
      exam_id: examId,
      title: String(title).trim().slice(0, 180),
      is_heading: true,
      familiarity: "unknown",
      verification_method: "none",
      frequency: 0,
      source: "manual",
    });
  }
  cache?.set(key, heading);
  return heading;
}

// One legacy one-shot call, kept as a fallback so a failed vision pass never
// leaves the user worse off than before. Creates topics directly (old behaviour).
async function legacyFallback(base44, { exam, material, subByTitle, headingCache }) {
  const prompt = `You help a university student turn lecture notes into an exam study plan.\nCourse: ${[exam.course_code, exam.name].filter(Boolean).join(" · ")}.\nSource file: ${material.file_name}.\nRead the attached notes and organise every distinct examinable point into two levels.\nRules:\n- First choose 4-12 grand headings (a body system, module or paper area).\n- Under each heading list 2-8 subtopics, each a short title (max 9 words).\n- Every subtopic must sit under a heading.\n- "summary": 2-3 sentences naming the specific facts, terms and mechanisms worth testing.\n- Only include content actually present in the notes.`;
  const result = await llm(base44, { prompt, schema: GROUP_SCHEMA, file_urls: [material.file_uri], model: VISION_MODEL });
  const groups = Array.isArray(result?.groups) ? result.groups : [];
  const fresh = [];
  for (const group of groups) {
    const heading = await findOrCreateHeading(base44, exam.id, String(group.heading || "").slice(0, 180), headingCache);
    for (const item of group?.subtopics || []) {
      const title = String(item?.title || "").trim();
      if (!title || subByTitle.has(normTitle(title))) continue;
      fresh.push({
        exam_id: exam.id,
        title: title.slice(0, 180),
        summary: String(item.summary || "").slice(0, 1200),
        key_terms: [],
        frequency: 0,
        source: "notes",
        familiarity: "unknown",
        verification_method: "none",
        parent_id: heading?.id || null,
        source_material_id: material.id,
        source_file_name: material.file_name,
      });
      subByTitle.add(normTitle(title));
    }
  }
  if (fresh.length) await base44.entities.Topic.bulkCreate(fresh);
  return fresh.length;
}

// Main pipeline. `existingTopics` = all Topic rows for the exam (headings + subtopics).
// Returns { added, auditPending, matchedCount, pageCount, scanned, log }.
export async function runExtractionPipeline(base44, { exam, material, existingTopics }) {
  const log = [];
  const push = (e) => log.push({ t: new Date().toISOString(), ...e });
  push({ stage: "start", material: material.id, exam: exam.id });

  const existingSubs = existingTopics.filter((t) => !t.is_heading);
  const existingTitleSet = new Set(existingSubs.map((t) => normTitle(t.title)));
  const headingCache = new Map(existingTopics.filter((t) => t.is_heading).map((h) => [normTitle(h.title), h]));
  const subByTitle = new Set(existingTitleSet);

  // ---- Pre-check: oversized files. The vision attachment caps ~10 MB, so files
  // over the cap are split into page-range PDF chunks (OCR preserved per chunk).
  // Truly huge files are refused with a clear failure instead of an error-as-topic.
  const sizeBytes = Number(material.size) || 0;
  const isPdf = (material.file_type || "").includes("pdf") || (material.file_name || "").toLowerCase().endsWith(".pdf");
  let chunks = null;
  if (sizeBytes > MAX_EXTRACT_BYTES) {
    push({ stage: "too-large", bytes: sizeBytes });
    return { added: 0, auditPending: 0, matchedCount: 0, pageCount: 0, scanned: false, log, tooLarge: true };
  }
  if (sizeBytes > CHUNK_HARD_BYTES && isPdf) {
    try {
      chunks = await splitPdfIntoChunks(base44, material.file_uri, (material.file_name || "source").replace(/\.pdf$/i, ""), push);
      push({ stage: "chunked", chunks: chunks.length });
    } catch (e) {
      push({ stage: "chunked", ok: false, reason: String(e?.message || e).slice(0, 160) });
      chunks = null; // fall back to a single-file attempt
    }
  }

  // ---- Stage A: discovery (page-by-page, with page count + OCR detection) ----
  const discPrompt = `You help a medical student turn lecture notes into an exam study plan.
Course: ${[exam.course_code, exam.name].filter(Boolean).join(" · ")}.
Source file: ${material.file_name}.
Read the attached document page by page. Identify every medically meaningful, EXAMINABLE topic — not just obvious headings. Look inside paragraphs, tables, clinical cases, captions and explanatory text: diseases, clinical presentations/syndromes, subtypes and classifications, complications and sequelae, investigations and diagnostic criteria, differential diagnoses, treatment and management, surgical procedures, and important anatomy/physiology.
For each candidate return:
- "title": short examinable title (max 9 words)
- "grand_heading": a body system / module (e.g. "Cardiovascular system")
- "medical_system": the system
- "classification": "core" (explicitly taught), "subtopic" (a distinct component of a core topic), or "supporting" (incidental mention not worth its own study topic)
- "confidence": 0-1 how examinable and distinct it is
- "evidence": one line quoting/paraphrasing where in the document it appears
- "page_numbers": pages it appears on
Also return "page_count" (total pages) and "has_text_layer" (false if the PDF is scanned images needing OCR).
Rules: do NOT create a topic for every passing mention — use "supporting" or omit. Merge overlapping material into one topic. Every candidate needs a grand_heading.`;
  let candidates = [];
  let pageCount = 0;
  let scanned = false;
  const discFiles = chunks?.length ? chunks.map((c) => c.file_uri) : [material.file_uri];
  for (let di = 0; di < discFiles.length; di++) {
    const fu = discFiles[di];
    const pageNote = chunks?.length
      ? ` (pages ${chunks[di].startPage}-${chunks[di].endPage} of a larger document; report page_numbers within this range)`
      : "";
    try {
      const res = await llm(base44, { prompt: discPrompt + pageNote, schema: DISCOVERY_SCHEMA, file_urls: [fu], model: VISION_MODEL });
      let cs = (Array.isArray(res?.candidates) ? res.candidates : []).map((c) => ({ ...c, source_stage: "discovery" }));
      if (chunks?.length) {
        const off = chunks[di].startPage - 1;
        cs = cs.map((c) => ({ ...c, page_numbers: (Array.isArray(c.page_numbers) ? c.page_numbers : []).map((p) => Number(p) + off) }));
      }
      cs = cs.filter((c) => !looksLikeError(c));
      candidates.push(...cs);
      if (chunks?.length) { if (res?.has_text_layer === false) scanned = true; }
      else { pageCount = Number(res?.page_count) || 0; scanned = res?.has_text_layer === false; }
      push({ stage: "discovery", chunk: di, count: cs.length, pageCount, scanned });
    } catch (e) {
      push({ stage: "discovery", chunk: di, ok: false, reason: String(e?.message || e).slice(0, 120) });
    }
  }
  if (chunks?.length) pageCount = chunks.reduce((a, c) => a + (c.endPage - c.startPage + 1), 0);

  // ---- Stage D: completeness audit (independent second pass; long/scanned docs) ----
  const doAudit = pageCount > 15 || scanned;
  if (doAudit) {
    const auditFiles = chunks?.length ? chunks.map((c) => c.file_uri) : [material.file_uri];
    for (let ai = 0; ai < auditFiles.length; ai++) {
      const fu = auditFiles[ai];
      const pageNote = chunks?.length
        ? ` (this is pages ${chunks[ai].startPage}-${chunks[ai].endPage} of a larger document)`
        : "";
      try {
        const auditPrompt = `You are an independent reviewer auditing a medical study-notes document for completeness.
Source file: ${material.file_name}.
Read the document independently of any prior extraction. A first pass likely missed some topics. List ONLY important, examinable topics a careful student would need but that are easy to miss: complications, subtypes, investigations, diagnostic criteria, management steps, differential diagnoses, and topics buried in tables or later pages.
Use the same candidate schema. Mark each classification "core" or "subtopic" (not "supporting"). Include page_numbers and evidence. If nothing important is missing, return an empty candidates array.`;
        const res = await llm(base44, { prompt: auditPrompt + pageNote, schema: DISCOVERY_SCHEMA, file_urls: [fu], model: VISION_MODEL });
        let extra = (Array.isArray(res?.candidates) ? res.candidates : []).map((c) => ({ ...c, source_stage: "audit" }));
        if (chunks?.length) {
          const off = chunks[ai].startPage - 1;
          extra = extra.map((c) => ({ ...c, page_numbers: (Array.isArray(c.page_numbers) ? c.page_numbers : []).map((p) => Number(p) + off) }));
        }
        extra = extra.filter((c) => !looksLikeError(c));
        candidates = [...candidates, ...extra];
        push({ stage: "audit", chunk: ai, count: extra.length });
      } catch (e) {
        push({ stage: "audit", chunk: ai, ok: false, reason: String(e?.message || e).slice(0, 120) });
      }
    }
  }

  // ---- Stage E1: dedupe candidates by normalized title (keep highest confidence) ----
  const byTitle = new Map();
  for (const c of candidates) {
    const k = normTitle(c.title);
    if (!k || looksLikeError(c)) continue;
    const prev = byTitle.get(k);
    if (!prev || (Number(c.confidence) || 0) > (Number(prev.confidence) || 0)) byTitle.set(k, c);
  }
  const deduped = [...byTitle.values()];

  // ---- Stage C: existing-topic semantic matching ----
  const matches = new Map(); // candidate title key -> existing topic id
  let matchedCount = 0;
  if (deduped.length && existingSubs.length) {
    try {
      const matchPrompt = `A student already has these study topics (id · title · summary):
${existingSubs.map((t) => `- ${t.id} · ${t.title}${t.summary ? ` · ${t.summary.slice(0, 160)}` : ""}`).join("\n")}

Here are candidate topics extracted from a new file:
${deduped.map((c, i) => `${i + 1}. ${c.title}${c.evidence ? ` — ${c.evidence.slice(0, 100)}` : ""}`).join("\n")}

Return "matches": for each candidate already covered by an existing topic BY MEANING (so "MI management" matches "Myocardial infarction treatment"), { "candidate_index": <1-based number>, "existing_topic_id": <id> }. Empty array if none match.`;
      const res = await llm(base44, { prompt: matchPrompt, schema: MATCH_SCHEMA, model: MATCH_MODEL });
      for (const m of Array.isArray(res?.matches) ? res.matches : []) {
        const idx = Number(m.candidate_index) - 1;
        const c = deduped[idx];
        if (c && m.existing_topic_id) {
          matches.set(normTitle(c.title), String(m.existing_topic_id));
          matchedCount += 1;
        }
      }
      push({ stage: "match", matched: matchedCount });
    } catch (e) {
      push({ stage: "match", ok: false, reason: String(e?.message || e).slice(0, 120) });
    }
  }

  // ---- Stage E2: split into auto-create vs review ----
  const toCreate = [];
  const toSuggest = [];
  for (const c of deduped) {
    const key = normTitle(c.title);
    if (matches.has(key)) continue; // already covered by meaning — no duplicate
    if (existingTitleSet.has(key)) continue; // exact existing — no duplicate
    const conf = Number(c.confidence) || 0;
    const isAudit = c.source_stage === "audit";
    const isCore = c.classification === "core" || c.classification === "subtopic";
    if (!isAudit && isCore && conf >= 0.6) toCreate.push(c);
    else toSuggest.push(c);
  }

  // ---- Auto-create core/subtopic high-confidence findings ----
  let added = 0;
  const fresh = [];
  for (const c of toCreate) {
    const heading = await findOrCreateHeading(base44, exam.id, c.grand_heading, headingCache);
    fresh.push({
      exam_id: exam.id,
      title: String(c.title).slice(0, 180),
      summary: String(c.evidence || "").slice(0, 1200),
      key_terms: [],
      frequency: 0,
      source: "notes",
      familiarity: "unknown",
      verification_method: "none",
      parent_id: heading?.id || null,
      source_material_id: material.id,
      source_file_name: material.file_name,
    });
    existingTitleSet.add(normTitle(c.title));
    added += 1;
  }
  if (fresh.length) await base44.entities.Topic.bulkCreate(fresh);

  // ---- Route supporting / low-confidence / audit findings to review ----
  const [pendingResults, rejectedResults] = await Promise.all([
    base44.entities.TopicSuggestion.filter({ exam_id: exam.id, status: "pending" }),
    base44.entities.TopicSuggestion.filter({ exam_id: exam.id, status: "rejected" }),
  ]);
  const pendingSugs = asList(pendingResults);
  const rejectedSugs = asList(rejectedResults);
  const alreadyPending = new Set(pendingSugs.map((s) => normTitle(s.topic_title)));
  const rejectedTitles = new Set(rejectedSugs.map((s) => normTitle(s.topic_title)));
  let auditPending = 0;
  for (const c of toSuggest) {
    const key = normTitle(c.title);
    if (alreadyPending.has(key) || rejectedTitles.has(key)) continue;
    const heading = headingCache.get(normTitle(String(c.grand_heading || "")));
    await base44.entities.TopicSuggestion.create({
      exam_id: exam.id,
      material_id: material.id,
      topic_title: String(c.title).slice(0, 180),
      suggested_heading: String(c.grand_heading || "New topics").slice(0, 180),
      heading_id: heading?.id || null,
      reason: String(c.evidence || "Possible topic — review and add if relevant.").slice(0, 300),
      source_section: `${material.file_name}${Array.isArray(c.page_numbers) && c.page_numbers.length ? ` · p.${c.page_numbers.join(",")}` : ""}`,
      status: "pending",
      page_numbers: Array.isArray(c.page_numbers) ? c.page_numbers.map(Number) : [],
      classification: c.classification || "supporting",
      confidence: Number(c.confidence) || 0,
      evidence: String(c.evidence || "").slice(0, 500),
      medical_system: String(c.medical_system || "").slice(0, 80),
      source_stage: c.source_stage || "discovery",
    });
    alreadyPending.add(key);
    auditPending += 1;
  }

  // ---- Fallback: vision pass yielded nothing — use the legacy one-shot path ----
  if (added === 0 && auditPending === 0 && matchedCount === 0 && !chunks) {
    try {
      added = await legacyFallback(base44, { exam, material, subByTitle, headingCache });
      push({ stage: "fallback", added });
    } catch (e) {
      push({ stage: "fallback", ok: false, reason: String(e?.message || e).slice(0, 120) });
    }
  }

  push({ stage: "done", added, auditPending, matchedCount, pageCount, scanned });
  return { added, auditPending, matchedCount, pageCount, scanned, log };
}