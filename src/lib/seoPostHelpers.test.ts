import { describe, expect, it } from "vitest";
import {
  buildRetryNote,
  cleanArticleFields,
  countH1Tags,
  countH2Tags,
  countWords,
  describeValidationForRetry,
  describesFluxPoloAsFree,
  extractJsonObject,
  hasEarlyDefinition,
  isStaleInProgress,
  planStaleRecovery,
  stripEmDashes,
  truncateAtWord,
  validateSeoContent,
} from "../../supabase/functions/_shared/seoPostHelpers";

const EM_DASH = "\u2014";
const DEFINITION = "<p>In water polo, a counterattack is a fast break after a turnover.</p>";
const NO_DEFINITION = "<p>Coaches love watching fast swimmers.</p><p>Great teams train hard every morning.</p>";

/** An article with one H1, the given number of H2s and exactly `words` words. */
function article(words: number, { h1 = 1, h2 = 3, opening = DEFINITION } = {}): string {
  const fixed = "<h1>Counterattack Basics</h1>".repeat(h1) + opening + "<h2>Section heading</h2>".repeat(h2);
  const filler = Math.max(0, words - countWords(fixed));
  return `${fixed}<p>${Array(filler).fill("swim").join(" ")}</p>`;
}

describe("extractJsonObject", () => {
  const expected = { title: "T", description: "D", content_html: "<h1>T</h1>" };

  it("parses clean JSON", () => {
    expect(extractJsonObject(JSON.stringify(expected))).toEqual(expected);
  });
  it("parses fenced JSON, with or without the json label", () => {
    expect(extractJsonObject("```json\n" + JSON.stringify(expected) + "\n```")).toEqual(expected);
    expect(extractJsonObject("```\n" + JSON.stringify(expected, null, 2) + "\n```\n")).toEqual(expected);
  });
  it("parses a fenced JSON block surrounded by prose", () => {
    const raw = "Here is the article.\n```json\n" + JSON.stringify(expected, null, 2) + "\n```\nYou can publish it now.";
    expect(extractJsonObject(raw)).toEqual(expected);
  });
  it("accepts trailing commas before object and array closers", () => {
    const raw = '{"title":"T","description":"D","content_html":"<h1>T</h1>","tags":["one","two",],}';
    expect(extractJsonObject(raw)).toEqual({ ...expected, tags: ["one", "two"] });
  });
  it("does not strip comma-like text inside strings", () => {
    const value = { title: "Keep ,} and ,]", content_html: "<p>Leave ,] alone</p>" };
    expect(extractJsonObject(JSON.stringify(value))).toEqual(value);
  });
  it("ignores prose before and after the object", () => {
    const raw = `Here is your article:\n${JSON.stringify(expected)}\nLet me know if you want changes {or not}.`;
    expect(extractJsonObject(raw)).toEqual(expected);
    expect(extractJsonObject("Sure!\n```json\n" + JSON.stringify(expected) + "\n```\nHope that helps.")).toEqual(expected);
  });
  it("skips a brace in the prose that does not start the object", () => {
    expect(extractJsonObject(`Note {draft}: ${JSON.stringify(expected)}`)).toEqual(expected);
  });
  it("is not fooled by braces inside strings", () => {
    const value = { title: "Use {curly} braces }", content_html: "<p>a } b { c</p>" };
    expect(extractJsonObject(`${JSON.stringify(value)} trailing }`)).toEqual(value);
  });
  it("handles escaped quotes inside strings", () => {
    const value = { title: 'The "hole set" explained', content_html: '<a href="/">FluxPolo</a> said "go" } {' };
    expect(extractJsonObject(`Answer: ${JSON.stringify(value)} done`)).toEqual(value);
    expect(extractJsonObject('{"title":"ends with a backslash \\\\","content_html":"x"}')).toEqual({
      title: "ends with a backslash \\",
      content_html: "x",
    });
  });
  it("accepts raw newlines and tabs inside a string value", () => {
    const raw = '{"title": "T", "content_html": "<h1>T</h1>\n<p>One\ttwo</p>\r\n<p>Three</p>"}';
    expect(extractJsonObject(raw)).toEqual({ title: "T", content_html: "<h1>T</h1>\n<p>One\ttwo</p>\r\n<p>Three</p>" });
  });
  it("returns null for garbage", () => {
    expect(extractJsonObject("I could not write the article, sorry.")).toBeNull();
    expect(extractJsonObject("{not json at all}")).toBeNull();
    expect(extractJsonObject("[1, 2, 3]")).toBeNull();
    expect(extractJsonObject("")).toBeNull();
    expect(extractJsonObject(undefined)).toBeNull();
    expect(extractJsonObject(null)).toBeNull();
  });
  it("returns null for a truncated object", () => {
    expect(extractJsonObject('{"title": "T", "content_html": "<h1>T</h1><p>The answer stops he')).toBeNull();
    expect(extractJsonObject('```json\n{"title": "T", "meta": {"a": 1}')).toBeNull();
  });
});

describe("validateSeoContent", () => {
  it("accepts 700 and 2100 words with 3 H2s", () => {
    for (const words of [700, 2100]) {
      const result = validateSeoContent(article(words));
      expect(result).toEqual({ passed: true, errors: [], wordCount: words });
    }
  });
  it("accepts the limits themselves", () => {
    expect(validateSeoContent(article(650)).passed).toBe(true);
    expect(validateSeoContent(article(2200)).passed).toBe(true);
  });
  it("rejects 600 and 2300 words", () => {
    for (const words of [600, 2300]) {
      const result = validateSeoContent(article(words));
      expect(result.passed).toBe(false);
      expect(result.wordCount).toBe(words);
      expect(result.errors).toEqual([`Word count ${words} outside 650-2200 range`]);
    }
  });
  it("rejects 2 H2s", () => {
    expect(validateSeoContent(article(1000, { h2: 2 })).errors).toEqual(["Expected at least 3 H2 tags, found 2"]);
  });
  it("rejects zero or two H1s", () => {
    expect(validateSeoContent(article(1000, { h1: 0 })).errors).toEqual(["Expected exactly 1 H1 tag, found 0"]);
    expect(validateSeoContent(article(1000, { h1: 2 })).errors).toEqual(["Expected exactly 1 H1 tag, found 2"]);
  });
  it("rejects a missing definition", () => {
    const result = validateSeoContent(article(1000, { opening: NO_DEFINITION }));
    expect(result.passed).toBe(false);
    expect(result.errors).toEqual(["No definition sentence found in first 2 paragraphs"]);
  });
  it("reports every problem at once and survives empty input", () => {
    expect(validateSeoContent("").errors).toHaveLength(4);
    expect(validateSeoContent(undefined as unknown as string).passed).toBe(false);
  });
});

describe("counting and the definition check", () => {
  it("counts words without the tags", () => {
    expect(countWords("<h1>One two</h1><p>three&nbsp;four <strong>five</strong></p>")).toBe(5);
    expect(countWords("")).toBe(0);
  });
  it("counts headings with attributes but not other tags that start the same way", () => {
    expect(countH1Tags('<h1 class="x">A</h1><H1>B</H1><h10>no</h10>')).toBe(2);
    expect(countH2Tags("<h2>A</h2><h2 id='b'>B</h2><h3>C</h3>")).toBe(2);
  });
  it.each([
    "<p>A driver is a perimeter player who moves constantly.</p>",
    "<p>Exclusions are the most common major foul.</p>",
    "<p>This guide describes how a press works.</p>",
    "<p>The center is the anchor of the offense.</p>",
    "<p>Hook sentence.</p><p>A 6-on-5 occurs when a defender is excluded.</p>",
  ])("accepts %s", (html) => {
    expect(hasEarlyDefinition(html)).toBe(true);
  });
  it("only looks at the first two paragraphs", () => {
    expect(hasEarlyDefinition(`${NO_DEFINITION}<p>A driver is a perimeter player.</p>`)).toBe(false);
    expect(hasEarlyDefinition("<h1>What is a driver</h1>")).toBe(false);
  });
});

describe("retry wording", () => {
  it("tells the writer the word target it was given", () => {
    const short = validateSeoContent(article(400));
    expect(describeValidationForRetry(short)).toBe("word count 400, need at least 900");
    expect(buildRetryNote(describeValidationForRetry(short))).toBe(
      "Your last answer failed because: word count 400, need at least 900. Fix this and send the complete article again.",
    );
    expect(describeValidationForRetry(validateSeoContent(article(2500, { h2: 1 })))).toBe(
      "word count 2500, need at most 1400; Expected at least 3 H2 tags, found 1",
    );
  });
});

describe("stripEmDashes", () => {
  it("replaces spaced and unspaced em-dashes with a comma", () => {
    expect(stripEmDashes(`This is critical ${EM_DASH} do not skip it`)).toBe("This is critical, do not skip it");
    expect(stripEmDashes(`The driver${EM_DASH}always moving${EM_DASH}creates space`)).toBe(
      "The driver, always moving, creates space",
    );
  });
  it("replaces the HTML entities too", () => {
    expect(stripEmDashes("<p>Press &mdash; then drop &#8212; then press&#x2014;again</p>")).toBe(
      "<p>Press, then drop, then press, again</p>",
    );
  });
  it("leaves no stray comma at an edge or next to other punctuation", () => {
    expect(stripEmDashes(`<p>${EM_DASH} Coach note</p>`)).toBe("<p>Coach note</p>");
    expect(stripEmDashes(`<p>That is all ${EM_DASH}</p>`)).toBe("<p>That is all</p>");
    expect(stripEmDashes(`Stop. ${EM_DASH} Then go, ${EM_DASH} fast`)).toBe("Stop. Then go, fast");
  });
  it("leaves hyphens, en-dashes and clean text alone", () => {
    const clean = "<p>6-on-5 and 5\u20136 work, in most games.</p>";
    expect(stripEmDashes(clean)).toBe(clean);
    expect(stripEmDashes("")).toBe("");
  });
});

describe("title and field clean-up", () => {
  it("cuts a long title on a word boundary", () => {
    const title = "How to Track Water Polo Shooting Percentage During a Tournament Weekend";
    const cut = truncateAtWord(title, 60);
    expect(cut).toBe("How to Track Water Polo Shooting Percentage During a");
    expect(cut.length).toBeLessThanOrEqual(60);
    expect(title.startsWith(`${cut} `)).toBe(true);
  });
  it("keeps a title that already fits, or that ends exactly at the limit", () => {
    expect(truncateAtWord("Water Polo Fouls Explained", 60)).toBe("Water Polo Fouls Explained");
    expect(truncateAtWord("abcde fghij klmno", 11)).toBe("abcde fghij");
    expect(truncateAtWord("Goalie Stats: Saves, Blocks & More", 20)).toBe("Goalie Stats: Saves");
  });
  it("removes em-dashes from the title, description and content before saving", () => {
    const cleaned = cleanArticleFields({
      title: `6 on 5 ${EM_DASH} the Basics`,
      description: `What it is ${EM_DASH} and why it matters`,
      content_html: `<h1>6 on 5</h1><p>A 6 on 5 is a power play${EM_DASH}one extra attacker.</p>`,
    });
    expect(JSON.stringify(cleaned)).not.toContain(EM_DASH);
    expect(cleaned.title).toBe("6 on 5, the Basics");
    expect(cleaned.description).toBe("What it is, and why it matters");
    expect(cleanArticleFields({ title: "T", content_html: "<h1>T</h1>" }).description).toBeNull();
  });
});

describe("describesFluxPoloAsFree", () => {
  it("flags a pricing claim in a sentence that names FluxPolo", () => {
    expect(describesFluxPoloAsFree("<p>FluxPolo is a free tool for coaches.</p>")).toBe(true);
    expect(describesFluxPoloAsFree("<p>Try a free app like <a href='/'>FluxPolo</a> today.</p>")).toBe(true);
  });
  it("does not flag water polo terms or other sentences", () => {
    expect(describesFluxPoloAsFree("<p>FluxPolo logs every free throw and free pass.</p>")).toBe(false);
    expect(describesFluxPoloAsFree("<p>Leave a driver free on the wing. FluxPolo tracks the shot.</p>")).toBe(false);
  });
});

describe("isStaleInProgress", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString();

  it("is not stale at 23 hours", () => {
    expect(isStaleInProgress({ status: "in_progress", updated_at: hoursAgo(23) }, now)).toBe(false);
  });
  it("is stale at 25 hours", () => {
    expect(isStaleInProgress({ status: "in_progress", updated_at: hoursAgo(25) }, now)).toBe(true);
  });
  it("is never stale for other statuses", () => {
    for (const status of ["queued", "published", "skipped"]) {
      expect(isStaleInProgress({ status, updated_at: hoursAgo(500) }, now)).toBe(false);
    }
  });
  it("is not stale without a usable date", () => {
    expect(isStaleInProgress({ status: "in_progress", updated_at: null }, now)).toBe(false);
    expect(isStaleInProgress({ status: "in_progress", updated_at: "not a date" }, now)).toBe(false);
  });

  it("requeues stuck topics, marks ones with a published post as published, and leaves drafts for review", () => {
    const topic = (id: string, hours: number, status = "in_progress") => ({ id, slug: `slug-${id}`, status, updated_at: hoursAgo(hours) });
    const plan = planStaleRecovery(
      [topic("stuck", 30), topic("live", 30), topic("draft", 30), topic("fresh", 2), topic("waiting", 90, "queued")],
      { "slug-live": "published", "slug-draft": "draft", "slug-fresh": "published" },
      now,
    );
    expect(plan).toEqual({ requeueIds: ["stuck"], publishIds: ["live"], keepIds: ["draft"] });
  });
});
