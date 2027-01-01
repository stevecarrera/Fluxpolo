// Pure helpers for the weekly blog generator.
// No Deno APIs and no remote imports, so both edge functions and the Vitest suite can import this file.

export const MIN_WORDS = 650;
export const MAX_WORDS = 2200;
export const MIN_H2_TAGS = 3;
// What the writer is asked for. Stricter than the validation floor on purpose.
export const PROMPT_MIN_WORDS = 900;
export const PROMPT_MAX_WORDS = 1400;
export const STALE_IN_PROGRESS_HOURS = 24;
export const TITLE_MAX_LENGTH = 60;

const EM_DASH = "\u2014";

export interface SeoValidationResult {
  passed: boolean;
  errors: string[];
  wordCount: number;
}

export interface ArticleFields {
  title: string;
  description: string | null;
  content_html: string;
}

export interface StaleTopic {
  id: string;
  slug: string;
  status: string;
  updated_at: string | null;
}

export interface StaleRecoveryPlan {
  requeueIds: string[];
  publishIds: string[];
  keepIds: string[];
}

// ---------- JSON extraction ----------

function stripCodeFences(text: string): string {
  return text
    .trim()
    .replace(/^```[a-zA-Z]*[ \t]*\r?\n?/, "")
    .replace(/\r?\n?```\s*$/, "")
    .trim();
}

/** Index just past the object that opens at `start`, ignoring braces inside quoted strings. -1 when it never closes. */
function findBalancedEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth++;
    else if (char === "}") {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

/** Escapes raw newlines, tabs and other control characters that sit inside quoted strings. */
function escapeControlCharsInStrings(json: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < json.length; i++) {
    const char = json[i];
    if (!inString) {
      if (char === '"') inString = true;
      out += char;
      continue;
    }
    if (escaped) {
      escaped = false;
      out += char;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      out += char;
    } else if (char === '"') {
      inString = false;
      out += char;
    } else if (char === "\n") out += "\\n";
    else if (char === "\r") out += "\\r";
    else if (char === "\t") out += "\\t";
    else if (char.charCodeAt(0) < 0x20) out += "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0");
    else out += char;
  }
  return out;
}

/** Removes commas immediately before an object or array closer, without touching quoted strings. */
function stripTrailingCommas(json: string): string {
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < json.length; i++) {
    const char = json[i];
    if (inString) {
      out += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }

    if (char === '"') {
      inString = true;
      out += char;
      continue;
    }
    if (char === ",") {
      let next = i + 1;
      while (next < json.length && /\s/.test(json[next])) next++;
      if (next < json.length && (json[next] === "}" || json[next] === "]")) continue;
    }
    out += char;
  }

  return out;
}

function parsePlainObject(candidate: string): Record<string, unknown> | null {
  const withoutTrailingCommas = stripTrailingCommas(candidate);
  for (const text of [candidate, withoutTrailingCommas]) {
    for (const normalized of [text, escapeControlCharsInStrings(text)]) {
      try {
        const value: unknown = JSON.parse(normalized);
        if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
        return null;
      } catch {
        // Try the next form.
      }
    }
  }
  return null;
}

/**
 * Finds the JSON object in a model answer.
 * Handles markdown code fences (including fenced blocks inside prose), prose before or after
 * the object, trailing commas, braces and escaped quotes inside strings, and raw newlines or tabs
 * inside string values. Returns null instead of throwing.
 */
export function extractJsonObject(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== "string") return null;
  const text = stripCodeFences(raw);
  if (!text) return null;

  const MAX_CANDIDATES = 25;
  let from = 0;
  for (let tries = 0; tries < MAX_CANDIDATES; tries++) {
    const start = text.indexOf("{", from);
    if (start === -1) return null;
    const end = findBalancedEnd(text, start);
    // Never closed: the answer was cut off. An inner object must not be mistaken for the whole answer.
    if (end === -1) return null;
    const parsed = parsePlainObject(text.slice(start, end));
    if (parsed) return parsed;
    // A balanced group that is not JSON (prose such as "{draft}"): carry on after it.
    from = end;
  }
  return null;
}

// ---------- Content validation ----------

export function htmlToText(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

export function countWords(html: string): number {
  const text = htmlToText(html);
  return text ? text.split(" ").filter((word) => word.length > 0).length : 0;
}

export function countH1Tags(html: string): number {
  return (html.match(/<h1[\s>]/gi) || []).length;
}

export function countH2Tags(html: string): number {
  return (html.match(/<h2[\s>]/gi) || []).length;
}

const DEFINITION_PATTERNS = [
  /water polo[^.]*\bis\b[^.]*\./i,
  /in water polo[^.]*\./i,
  /refers to/i,
  /\bmeans\b/i,
  /defined as/i,
  /occurs when/i,
  /\bis an? /i,
  /\bis the\b/i,
  / are /i,
  /\bdescribes\b/i,
];

/** True when one of the first two paragraphs reads like a plain definition of the topic. */
export function hasEarlyDefinition(html: string): boolean {
  const paragraphs = html.match(/<p[\s>][\s\S]*?<\/p>/gi) || [];
  const opening = htmlToText(paragraphs.slice(0, 2).join(" "));
  if (!opening) return false;
  return DEFINITION_PATTERNS.some((pattern) => pattern.test(opening));
}

export function validateSeoContent(html: string): SeoValidationResult {
  const content = typeof html === "string" ? html : "";
  const errors: string[] = [];

  const wordCount = countWords(content);
  if (wordCount < MIN_WORDS || wordCount > MAX_WORDS) {
    errors.push(`Word count ${wordCount} outside ${MIN_WORDS}-${MAX_WORDS} range`);
  }

  const h1Count = countH1Tags(content);
  if (h1Count !== 1) {
    errors.push(`Expected exactly 1 H1 tag, found ${h1Count}`);
  }

  const h2Count = countH2Tags(content);
  if (h2Count < MIN_H2_TAGS) {
    errors.push(`Expected at least ${MIN_H2_TAGS} H2 tags, found ${h2Count}`);
  }

  if (!hasEarlyDefinition(content)) {
    errors.push("No definition sentence found in first 2 paragraphs");
  }

  return { passed: errors.length === 0, errors, wordCount };
}

/** Validation problems worded for the writer, with the word targets it was given. */
export function describeValidationForRetry(result: SeoValidationResult): string {
  const problems = result.errors.map((error) => {
    if (!error.startsWith("Word count")) return error;
    return result.wordCount < MIN_WORDS
      ? `word count ${result.wordCount}, need at least ${PROMPT_MIN_WORDS}`
      : `word count ${result.wordCount}, need at most ${PROMPT_MAX_WORDS}`;
  });
  return problems.join("; ");
}

/** The sentence added to the next request after a failed attempt. */
export function buildRetryNote(problem: string): string {
  return `Your last answer failed because: ${problem}. Fix this and send the complete article again.`;
}

// Water polo phrases that use the word without saying anything about price.
const GAME_TERMS = /\bfree[\s-](?:throws?|pass(?:es)?|ball|hand|arm|player|man|woman|water|space|up)\b/gi;

/** True when a sentence that names FluxPolo also calls something free (water polo terms such as "free throw" do not count). */
export function describesFluxPoloAsFree(html: string): boolean {
  const text = htmlToText(html).replace(GAME_TERMS, " ");
  return text.split(/(?<=[.!?])\s+/).some((sentence) => /fluxpolo/i.test(sentence) && /\bfree\b/i.test(sentence));
}

// ---------- Text clean-up ----------

/** Replaces em-dashes (the character and its HTML entities) with a comma. */
export function stripEmDashes(text: string): string {
  if (typeof text !== "string" || !text) return text;
  const dash = new RegExp(`\\s*(?:${EM_DASH}|&mdash;|&#8212;|&#x2014;)\\s*`, "gi");
  return text
    .replace(dash, ", ")
    .replace(/,\s*,\s*/g, ", ")
    .replace(/([,;:.!?(]), /g, "$1 ")
    .replace(/(^|>), /g, "$1")
    .replace(/, (?=[.!?)]|<|$)/g, "")
    .replace(/[ \t]{2,}/g, " ");
}

/** Shortens text to at most `max` characters without cutting a word in half. */
export function truncateAtWord(text: string, max: number = TITLE_MAX_LENGTH): string {
  const clean = (text ?? "").trim().replace(/\s+/g, " ");
  if (clean.length <= max) return clean;
  let cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  if (clean[max] !== " " && lastSpace > 0) cut = cut.slice(0, lastSpace);
  return cut.replace(/[\s,;:|&-]+$/, "");
}

/** Title, description and content with em-dashes removed and the title and description kept to length. */
export function cleanArticleFields(fields: { title: string; description?: unknown; content_html: string }): ArticleFields {
  const description = typeof fields.description === "string" ? stripEmDashes(fields.description).trim() : "";
  return {
    title: truncateAtWord(stripEmDashes(fields.title), TITLE_MAX_LENGTH),
    description: description ? description.slice(0, 155) : null,
    content_html: stripEmDashes(fields.content_html),
  };
}

// ---------- Stale topics ----------

/** True for a topic that has sat in "in_progress" longer than the limit (24 hours by default). */
export function isStaleInProgress(
  topic: { status: string; updated_at: string | null | undefined },
  now: Date = new Date(),
  maxAgeHours: number = STALE_IN_PROGRESS_HOURS,
): boolean {
  if (topic.status !== "in_progress" || !topic.updated_at) return false;
  const updated = new Date(topic.updated_at).getTime();
  if (Number.isNaN(updated)) return false;
  return now.getTime() - updated > maxAgeHours * 60 * 60 * 1000;
}

/**
 * Decides what to do with stuck topics.
 * A published post for the slug means the topic is really published. A draft waiting for review is
 * left alone, because requeueing it would never run (the generator skips slugs that already have a post).
 * Everything else goes back to "queued".
 */
export function planStaleRecovery(
  topics: StaleTopic[],
  postStatusBySlug: Record<string, string>,
  now: Date = new Date(),
): StaleRecoveryPlan {
  const plan: StaleRecoveryPlan = { requeueIds: [], publishIds: [], keepIds: [] };
  for (const topic of topics) {
    if (!isStaleInProgress(topic, now)) continue;
    const postStatus = postStatusBySlug[topic.slug];
    if (postStatus === "published") plan.publishIds.push(topic.id);
    else if (postStatus) plan.keepIds.push(topic.id);
    else plan.requeueIds.push(topic.id);
  }
  return plan;
}
