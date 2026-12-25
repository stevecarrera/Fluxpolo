import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Query counts in parallel
    const [statsResult, gamesResult, playersResult] = await Promise.all([
      supabase.from('stat_events').select('id', { count: 'exact', head: true }),
      supabase.from('games').select('id', { count: 'exact', head: true }),
      supabase.from('players').select('id', { count: 'exact', head: true }),
    ]);

    const statsLogged = statsResult.count ?? 0;
    const gamesTracked = gamesResult.count ?? 0;
    const playersTracked = playersResult.count ?? 0;

    console.log(`Landing stats: ${statsLogged} stats, ${gamesTracked} games, ${playersTracked} players`);

    return new Response(
      JSON.stringify({
        statsLogged,
        gamesTracked,
        playersTracked,
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error) {
    console.error('Error fetching landing stats:', error);
    return new Response(
      JSON.stringify({ error: 'Failed to fetch stats' }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
