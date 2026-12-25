import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  type ArticleFields,
  buildRetryNote,
  cleanArticleFields,
  describeValidationForRetry,
  describesFluxPoloAsFree,
  extractJsonObject,
  validateSeoContent,
} from "../_shared/seoPostHelpers.ts";
import { recoverStaleTopics } from "../_shared/seoTopicRecovery.ts";
import { createAdminClient, isAdminBearer, isServiceRoleBearer } from "../_shared/internalAuth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Priority is now handled by the priority column (lower = higher priority)
const SYSTEM_PROMPT = `You are an expert water polo coach and content writer. Write SEO-optimized articles for coaches, parents, and players new to the sport.

VOICE & STYLE:
- Coach-to-coach: practical, confident, direct
- Welcoming and inclusive to beginners (parents, new coaches, players)
- No fluff or filler content
- Short paragraphs (2-3 sentences max)
- Use bullets and numbered lists liberally
- Water polo terminology: 6-on-5, 5-on-6, exclusions, possessions, counterattack, set offense, driver, center, hole set, wings, flats, shot clock, etc.

DEFINITION-FIRST RULE (MANDATORY):
- Within the first 1-2 paragraphs, include ONE plain-language definition sentence
- This sentence must clearly define the topic in simple terms
- Must be understandable by parents, new coaches, and players
- Avoid jargon in this sentence
- Example pattern: "In water polo, a 6-on-5 occurs when one team has a player excluded, giving the offense a one-player advantage."

STRUCTURE (follow this exactly):
1. H1 title (matches topic exactly)
2. 2-3 sentence hook addressing the coaching problem, INCLUDING the definition sentence
3. "What You Should Track" section with bullet list
4. "How to Measure It" section with simple formulas/calculations
5. "Common Mistakes" section with 3-4 items
6. "Simple Workflow for Game Day" section with numbered steps
7. "If You Want to Go Deeper" section with 2-3 advanced tips

ANALYTICS FRAMING RULE (MANDATORY):
- For any section about tracking, metrics, or measurement, BEGIN with one reassuring framing sentence
- This sentence must acknowledge that not all programs track everything
- Frame metrics as conceptual understanding, not requirements
- Avoid making coaches feel behind or under-equipped
- Example framing: "Not every team tracks this formally, but understanding the concept helps you spot patterns during games."
- Tone: calm, non-judgmental, coach-to-coach

EVERGREEN BENCHMARKS RULE:
- AVOID specific percentage targets, numeric thresholds, or "ideal" benchmarks
- Only use numbers when universally accepted and rule-based (e.g., shot clock length, pool dimensions)
- Use qualitative language instead:
  - "successful teams" not "teams shooting above 40%"
  - "at most levels" not "in varsity competition"
  - "generally" not "exactly 3 out of 5"
  - "varies by level" not specific targets
- This keeps content evergreen across age groups and competition levels

LANGUAGE CLARITY RULE:
- Use direct, active verbs in instructional steps
- WRONG: "Observes passes, shots, and defense reactions"
- RIGHT: "Observe passes, shots, and defensive reactions"
- Instructions should read naturally when spoken aloud
- Convert passive phrasing to active coach language

PRODUCT MENTION (subtle, max 2-3 sentences total across the article):
- Mention FluxPolo as a tool built for coaches to track games live and see season summaries
- No hard sell, no pricing, no hype
- Never call FluxPolo free, and never mention cost, trials, or discounts
- Example tone: "If you're already tracking this in a spreadsheet, a tool like FluxPolo can save time..."
- Place mentions naturally within relevant sections

INTERNAL LINKS (1-2 max):
- Link to homepage as <a href='/'>FluxPolo</a>
- Optionally link to <a href='/learn'>more coaching guides</a>

IMPORTANT RULES:
- Do NOT invent specific rule numbers or cite NCAA/NFHS rules by number
- Keep advice evergreen and general
- Article length: target 1000 to 1400 words, never under 900.
- Never use the em-dash character. Use commas, periods, or parentheses instead.
- Output clean semantic HTML only (h1, h2, h3, p, ul, ol, li)
- No inline styles, no external links
- Only ONE h1 tag (the title)
- Do NOT add new sections beyond the structure above

BEFORE OUTPUTTING, do a final self-check:
1. Is there a plain-language definition in paragraphs 1-2?
2. Do analytics sections start with an inclusive framing sentence?
3. Are benchmarks qualitative rather than numeric?
4. Are instructional steps written with active verbs?
5. Count your words. If under 900, go back and expand each section with more practical examples, coaching tips, and actionable detail until you are inside the 1000 to 1400 word target.

OUTPUT FORMAT:
Call the save_article function with exactly these fields:
- title: SEO title under 60 chars
- description: Meta description under 155 chars, compelling but not clickbait
- content_html: the full article, starting with the h1, for example <h1>...</h1><p>...</p>...

If you cannot call a function, reply with only a JSON object that has those three fields and nothing else.
Use single quotes for HTML attributes inside content_html, and do not put raw line breaks inside JSON strings.`;



const MODEL = 'google/gemini-2.5-flash';
const MAX_ATTEMPTS = 3;
const BACKOFF_MS = [1000, 2000];
// Stop starting new attempts once a run has used this much time, so the caller still gets an answer.
const RUN_BUDGET_MS = 110_000;
const MAX_TOPIC_RETRIES = 3;

const SAVE_ARTICLE_TOOL = {
  type: 'function',
  function: {
    name: 'save_article',
    description: 'Save the finished article.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'SEO title under 60 characters' },
        description: { type: 'string', description: 'Meta description under 155 characters' },
        content_html: { type: 'string', description: 'The full article as clean semantic HTML with exactly one h1' },
      },
      required: ['title', 'description', 'content_html'],
      additionalProperties: false,
    },
  },
};

type AttemptResult =
  | { ok: true; article: ArticleFields }
  // reason is stored on the topic, hint is what the writer is told on the next attempt
  | { ok: false; reason: string; hint: string; stopStatus?: 402 | 429 };

const failed = (reason: string, hint: string = reason): AttemptResult => ({ ok: false, reason, hint });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function messageText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('');
  }
  return '';
}

/** One request to the AI gateway, checked all the way through to a publishable article. */
async function requestArticle(apiKey: string, userPrompt: string): Promise<AttemptResult> {
  let aiResponse: Response;
  try {
    aiResponse = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        tools: [SAVE_ARTICLE_TOOL],
        tool_choice: { type: 'function', function: { name: 'save_article' } },
      }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('AI gateway request failed:', message);
    return failed(`AI request failed: ${message}`, 'the request did not complete');
  }

  if (!aiResponse.ok) {
    const errorText = await aiResponse.text();
    console.error('AI gateway error:', aiResponse.status, errorText.slice(0, 500));
    if (aiResponse.status === 402 || aiResponse.status === 429) {
      return { ok: false, reason: `AI error: ${aiResponse.status}`, hint: '', stopStatus: aiResponse.status };
    }
    return failed(`AI error: ${aiResponse.status}`, 'the request did not complete');
  }

  // deno-lint-ignore no-explicit-any
  let aiData: any;
  try {
    aiData = await aiResponse.json();
  } catch {
    return failed('AI returned a response that could not be read', 'the answer could not be read');
  }

  const message = aiData?.choices?.[0]?.message;
  const toolArguments = message?.tool_calls?.[0]?.function?.arguments;
  const contentRaw = messageText(message?.content);

  if (!toolArguments && !contentRaw) {
    console.error('No content from AI:', JSON.stringify(aiData).slice(0, 500));
    return failed('No content returned from AI', 'the answer was empty');
  }

  // Preferred: the save_article call. Fallback: a JSON object in the message text.
  let parsed = toolArguments && typeof toolArguments === 'object'
    ? (toolArguments as Record<string, unknown>)
    : extractJsonObject(toolArguments);
  if (!parsed) parsed = extractJsonObject(contentRaw);

  if (!parsed) {
    console.error('Failed to parse AI response:', String(toolArguments || contentRaw).slice(0, 500));
    return failed(
      'Failed to parse AI response as JSON',
      'the answer was not valid JSON; call save_article with title, description and content_html',
    );
  }

  const { title, description, content_html } = parsed;
  if (typeof title !== 'string' || !title.trim() || typeof content_html !== 'string' || !content_html.trim()) {
    console.error('Missing required fields in AI response');
    return failed('Missing title or content_html in AI response', 'title or content_html was missing');
  }

  const article = cleanArticleFields({ title, description, content_html });

  const validation = validateSeoContent(article.content_html);
  if (!validation.passed) {
    console.warn('Generated article failed validation:', validation.errors);
    return failed(`Validation failed: ${validation.errors.join('; ')}`, describeValidationForRetry(validation));
  }

  if (describesFluxPoloAsFree(`${article.title}. ${article.description ?? ''}. ${article.content_html}`)) {
    return failed(
      'Article made a pricing claim about FluxPolo',
      'the article made a pricing claim about FluxPolo; do not mention price or cost at all',
    );
  }

  return { ok: true, article };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // Only the internal call from generate-and-publish-seo-post (service role key) or a signed-in admin may run this.
  if (!isServiceRoleBearer(req) && !(await isAdminBearer(createAdminClient(), req))) {
    return new Response(
      JSON.stringify({ error: 'Unauthorized' }),
      { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const lovableApiKey = Deno.env.get('LOVABLE_API_KEY');

  if (!lovableApiKey) {
    console.error('LOVABLE_API_KEY not configured');
    return new Response(
      JSON.stringify({ error: 'AI service not configured' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);
  // The topic this run has marked in_progress, so a crash can hand it back to the queue.
  let activeTopicId: string | null = null;

  try {
    const { publishMode, dryRun } = await req.json();

    // Protected dry run: confirms the caller is allowed without generating anything.
    if (dryRun === true) {
      return new Response(
        JSON.stringify({ authorized: true, dryRun: true }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Rate limit: max 10 generations per 24h across the whole project
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: recentCount } = await supabase
      .from('seo_generation_events')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', since);

    if ((recentCount ?? 0) >= 10) {
      console.warn('[generate-seo-post] Daily generation limit reached');
      return new Response(
        JSON.stringify({ error: 'Daily SEO generation limit reached' }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    await supabase.from('seo_generation_events').insert({
      triggered_by: req.headers.get('x-triggered-by') ?? 'generate-seo-post',
    });

    const shouldPublish = publishMode === 'published';

    console.log(`Starting SEO post generation. Publish mode: ${publishMode}`);

    // Step 0: Put topics stuck in_progress for over 24 hours back in the queue
    await recoverStaleTopics(supabase, 'generate-seo-post');

    // Step 1: Find next queued topic that doesn't already have a post
    const { data: topics, error: topicsError } = await supabase
      .from('seo_topics')
      .select('*')
      .eq('status', 'queued')
      .order('priority', { ascending: true })
      .order('created_at', { ascending: true });

    if (topicsError) {
      console.error('Error fetching topics:', topicsError);
      throw new Error('Failed to fetch topics');
    }

    // Get existing post slugs to filter out already-processed topics
    const { data: existingPosts } = await supabase
      .from('seo_posts')
      .select('slug');

    const existingSlugs = new Set((existingPosts || []).map(p => p.slug));
    console.log(`Found ${existingSlugs.size} existing post slugs, ${topics?.length || 0} queued topics`);

    // Find first topic without an existing post AND with less than 3 retries
    const selectedTopic = topics?.find(t => 
      !existingSlugs.has(t.slug) && (t.retry_count || 0) < MAX_TOPIC_RETRIES
    ) || null;

    if (!selectedTopic) {
      console.log('No queued topics available (all have posts or exceeded retry limit)');
      return new Response(
        JSON.stringify({ error: 'No queued topics available. All have existing posts, exceeded retry limit, or add more.' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Selected topic: ${selectedTopic.slug} (priority: ${selectedTopic.priority}, retries: ${selectedTopic.retry_count || 0})`);

    // Step 2: Mark topic as in_progress
    const { error: updateError } = await supabase
      .from('seo_topics')
      .update({ status: 'in_progress', last_error: null, updated_at: new Date().toISOString() })
      .eq('id', selectedTopic.id);

    if (updateError) {
      console.error('Error updating topic status:', updateError);
      throw new Error('Failed to update topic status');
    }
    activeTopicId = selectedTopic.id;

    // Step 3: Generate content with AI, up to 3 attempts inside this run
    const baseUserPrompt = `Write an SEO article about: "${selectedTopic.topic}"

Primary keyword to target: ${selectedTopic.primary_keyword || selectedTopic.topic}
Topic category: ${selectedTopic.intent || 'general'}
URL slug: ${selectedTopic.slug}

Save the article with the save_article function (title, description, content_html).`;

    const runStartedAt = Date.now();
    let article: ArticleFields | null = null;
    let lastReason = 'No attempt was made';
    let lastHint = '';
    let attemptsMade = 0;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      if (attempt > 1) {
        const backoff = BACKOFF_MS[attempt - 2] ?? 2000;
        if (Date.now() - runStartedAt + backoff > RUN_BUDGET_MS) {
          console.warn(`Out of time after ${attemptsMade} attempts, not starting attempt ${attempt}`);
          break;
        }
        await sleep(backoff);
      }

      const userPrompt = attempt === 1 ? baseUserPrompt : `${baseUserPrompt}\n\n${buildRetryNote(lastHint)}`;
      console.log(`Calling AI gateway (attempt ${attempt} of ${MAX_ATTEMPTS})...`);
      attemptsMade = attempt;
      const result = await requestArticle(lovableApiKey, userPrompt);

      if (result.ok === true) {
        article = result.article;
        break;
      }

      lastReason = result.reason;
      lastHint = result.hint;
      console.warn(`Attempt ${attempt} failed: ${result.reason}`);

      // Out of credits or rate limited: another attempt cannot help, and it is not the topic's fault,
      // so the topic goes straight back to the queue without using up one of its retries.
      if (result.stopStatus) {
        await supabase
          .from('seo_topics')
          .update({
            status: 'queued',
            last_error: result.stopStatus === 429 ? 'AI rate limit reached (429)' : 'AI credits exhausted (402)',
            updated_at: new Date().toISOString(),
          })
          .eq('id', selectedTopic.id);
        activeTopicId = null;

        if (result.stopStatus === 429) {
          return new Response(
            JSON.stringify({ error: 'Rate limit exceeded. Please try again later.' }),
            { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({ error: 'AI credits exhausted. Please add funds.' }),
          { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    if (!article) {
      // Every attempt failed: back to the queue with the real reason, counted once for the whole run
      const newRetryCount = (selectedTopic.retry_count || 0) + 1;
      const failure = `${lastReason} (after ${attemptsMade} attempts, run ${newRetryCount} of ${MAX_TOPIC_RETRIES})`;
      await supabase
        .from('seo_topics')
        .update({
          status: 'queued',
          last_error: failure,
          retry_count: newRetryCount,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedTopic.id);
      activeTopicId = null;
      throw new Error(`Generation failed: ${failure}`);
    }

    const { title, description, content_html } = article;

    // Step 4: Insert into seo_posts
    console.log(`Inserting post with status: ${shouldPublish ? 'published' : 'draft'}`);
    
    const { data: newPost, error: insertError } = await supabase
      .from('seo_posts')
      .insert({
        slug: selectedTopic.slug,
        title, // Already cut to 60 chars on a word boundary
        description,
        content_html,
        status: shouldPublish ? 'published' : 'draft',
        published_at: shouldPublish ? new Date().toISOString() : null,
      })
      .select()
      .single();

    if (insertError) {
      console.error('Error inserting post:', insertError);
      await supabase
        .from('seo_topics')
        .update({ 
          status: 'queued', 
          last_error: `Insert error: ${insertError.message}`,
          updated_at: new Date().toISOString()
        })
        .eq('id', selectedTopic.id);
      activeTopicId = null;
      throw new Error(`Failed to insert post: ${insertError.message}`);
    }
    activeTopicId = null;

    // Step 5: Update topic status
    const topicNewStatus = shouldPublish ? 'published' : 'in_progress';
    const { error: finalUpdateError } = await supabase
      .from('seo_topics')
      .update({ 
        status: topicNewStatus,
        last_error: shouldPublish ? null : 'draft_created',
        updated_at: new Date().toISOString()
      })
      .eq('id', selectedTopic.id);

    if (finalUpdateError) {
      console.error('Error updating topic final status:', finalUpdateError);
    }

    console.log(`Post generated successfully: ${newPost.slug}`);

    return new Response(
      JSON.stringify({
        success: true,
        post: {
          id: newPost.id,
          slug: newPost.slug,
          title: newPost.title,
          status: newPost.status,
          published_at: newPost.published_at,
        },
        topic: selectedTopic.topic,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Generate SEO post error:', error);
    if (activeTopicId) {
      // Never leave a topic stuck in_progress after an unexpected failure
      try {
        await supabase
          .from('seo_topics')
          .update({
            status: 'queued',
            last_error: `Run failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
            updated_at: new Date().toISOString(),
          })
          .eq('id', activeTopicId)
          .eq('status', 'in_progress');
      } catch (resetError) {
        console.error('Could not reset topic after failure:', resetError);
      }
    }
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
