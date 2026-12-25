import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const pathParts = url.pathname.split('/');
    const shortCode = pathParts[pathParts.length - 1];

    console.log('[pdf-redirect] Looking up short code:', shortCode);

    if (!shortCode || shortCode.length < 6) {
      return new Response(JSON.stringify({ error: 'Invalid short code' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Look up the signed URL
    const { data: pdfLink, error } = await supabase
      .from('pdf_links')
      .select('signed_url, expires_at')
      .eq('short_code', shortCode)
      .single();

    if (error || !pdfLink) {
      console.error('[pdf-redirect] Link not found:', error);
      return new Response(JSON.stringify({ error: 'Link not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check if expired
    if (new Date(pdfLink.expires_at) < new Date()) {
      console.log('[pdf-redirect] Link expired');
      return new Response(JSON.stringify({ error: 'Link has expired' }), {
        status: 410,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('[pdf-redirect] Redirecting to signed URL');

    // Redirect to the signed URL
    return new Response(null, {
      status: 302,
      headers: {
        ...corsHeaders,
        'Location': pdfLink.signed_url,
      },
    });

  } catch (error: unknown) {
    console.error('[pdf-redirect] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
