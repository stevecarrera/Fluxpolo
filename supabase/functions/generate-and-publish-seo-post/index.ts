import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { validateSeoContent } from "../_shared/seoPostHelpers.ts";
import { recoverStaleTopics } from "../_shared/seoTopicRecovery.ts";
import { isAdminBearer, verifyInternalSecret } from "../_shared/internalAuth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Only the weekly schedule (x-cron-secret) or a signed-in admin may run this.
  const authorized =
    (await verifyInternalSecret(supabase, 'fluxpolo_seo_cron_secret', req.headers.get('x-cron-secret'))) ||
    (await isAdminBearer(supabase, req));
  if (!authorized) {
    return new Response(
      JSON.stringify({ error: 'Unauthorized' }),
      { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    const { mode, dryRun } = await req.json();

    // Protected dry run: confirms the caller is allowed without generating or publishing anything.
    if (dryRun === true) {
      return new Response(
        JSON.stringify({ authorized: true, dryRun: true }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const isScheduled = mode === 'scheduled';
    
    console.log(`generate-and-publish-seo-post called with mode: ${mode}`);

    // Step 1: For scheduled mode, check if auto-publish is enabled
    if (isScheduled) {
      const { data: settings, error: settingsError } = await supabase
        .from('seo_settings')
        .select('auto_publish_enabled')
        .eq('id', '00000000-0000-0000-0000-000000000001')
        .maybeSingle();

      if (settingsError) {
        console.error('Error fetching seo_settings:', settingsError);
        return new Response(
          JSON.stringify({ error: 'Failed to fetch settings' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (!settings?.auto_publish_enabled) {
        console.log('Auto-publish is disabled, skipping scheduled run');
        return new Response(
          JSON.stringify({ skipped: true, reason: 'Auto-publish disabled' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // Step 1b: Put topics stuck in_progress for over 24 hours back in the queue
    await recoverStaleTopics(supabase, 'generate-and-publish-seo-post');

    // Step 2: Call existing generate-seo-post to create draft
    console.log('Calling generate-seo-post to create draft...');
    
    const generateResponse = await fetch(`${supabaseUrl}/functions/v1/generate-seo-post`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${supabaseServiceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ publishMode: 'draft' }),
    });

    if (!generateResponse.ok) {
      const errorData = await generateResponse.json().catch(() => ({}));
      console.error('generate-seo-post failed:', generateResponse.status, errorData);
      
      // Pass through specific error statuses
      if (generateResponse.status === 404) {
        return new Response(
          JSON.stringify({ error: errorData.error || 'No queued topics available' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      if (generateResponse.status === 409) {
        return new Response(
          JSON.stringify({ error: errorData.error || 'Post already exists for this topic' }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      if (generateResponse.status === 429) {
        return new Response(
          JSON.stringify({ error: 'Rate limit exceeded. Please try again later.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      if (generateResponse.status === 402) {
        return new Response(
          JSON.stringify({ error: 'AI credits exhausted. Please add funds.' }),
          { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      return new Response(
        JSON.stringify({ error: errorData.error || 'Failed to generate post' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const generateData = await generateResponse.json();
    
    if (!generateData.success || !generateData.post) {
      console.error('generate-seo-post returned unexpected data:', generateData);
      return new Response(
        JSON.stringify({ error: generateData.error || 'Failed to generate post' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const postId = generateData.post.id;
    const postSlug = generateData.post.slug;
    const topicName = generateData.topic;
    
    console.log(`Draft created: ${postSlug} (ID: ${postId})`);

    // Step 3: Fetch the full post content for validation
    const { data: fullPost, error: fetchError } = await supabase
      .from('seo_posts')
      .select('content_html')
      .eq('id', postId)
      .single();

    if (fetchError || !fullPost) {
      console.error('Error fetching post content:', fetchError);
      return new Response(
        JSON.stringify({ error: 'Failed to fetch post for validation' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Step 4: Validate content
    console.log('Validating content...');
    // generate-seo-post already validated the article; this second check is a safety net
    const validation = validateSeoContent(fullPost.content_html);
    
    if (!validation.passed) {
      console.log('Validation failed:', validation.errors);
      
      // Delete the failed draft so the slug is available for retry
      console.log(`Deleting failed draft post ${postId} to unblock slug ${postSlug}`);
      await supabase.from('seo_posts').delete().eq('id', postId);

      // Reset topic to queued with error
      const { data: topicData } = await supabase
        .from('seo_topics')
        .select('id')
        .eq('slug', postSlug)
        .maybeSingle();
      
      if (topicData) {
        await supabase
          .from('seo_topics')
          .update({
            status: 'queued',
            last_error: `Validation failed: ${validation.errors.join('; ')}`,
            updated_at: new Date().toISOString()
          })
          .eq('id', topicData.id);
      }
      
      return new Response(
        JSON.stringify({
          success: false,
          validation_failed: true,
          errors: validation.errors,
          post: { id: postId, slug: postSlug, status: 'draft' },
          topic: topicName,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Validation passed, publishing...');

    // Step 5: Publish the post
    const { error: publishError } = await supabase
      .from('seo_posts')
      .update({
        status: 'published',
        published_at: new Date().toISOString()
      })
      .eq('id', postId);

    if (publishError) {
      console.error('Error publishing post:', publishError);
      return new Response(
        JSON.stringify({ error: 'Failed to publish post' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Step 6: Update topic status to published
    const { data: topicData } = await supabase
      .from('seo_topics')
      .select('id')
      .eq('slug', postSlug)
      .maybeSingle();
    
    if (topicData) {
      await supabase
        .from('seo_topics')
        .update({
          status: 'published',
          last_error: null,
          updated_at: new Date().toISOString()
        })
        .eq('id', topicData.id);
    }

    console.log(`Post published successfully: ${postSlug}`);

    return new Response(
      JSON.stringify({
        success: true,
        published: true,
        post: {
          id: postId,
          slug: postSlug,
          title: generateData.post.title,
          status: 'published',
          published_at: new Date().toISOString(),
        },
        topic: topicName,
        validation: { passed: true },
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('generate-and-publish-seo-post error:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
