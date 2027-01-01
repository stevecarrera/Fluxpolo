import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { jsPDF } from "https://esm.sh/jspdf@2.5.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface SeasonPdfRequest {
  gameIds: string[];
  teamName: string;
  teamId: string;
  showPhase?: boolean;
}

function parseLocalDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  return new Date(value);
}

// Generate a random short code
function generateShortCode(length = 8): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Get auth header to verify user
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'No authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Create client with user's token for RLS
    const supabaseUser = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } }
    });

    // Service role client for storage operations
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    const { gameIds, teamName, teamId, showPhase = true }: SeasonPdfRequest = await req.json();
    console.log('[generate-season-pdf] Request:', { gameIds: gameIds?.length, teamName, teamId, showPhase });

    if (!gameIds || gameIds.length === 0) {
      return new Response(JSON.stringify({ error: 'Missing gameIds' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch all games to get date range
    const { data: games, error: gamesError } = await supabaseUser
      .from('games')
      .select('date, opponent')
      .in('id', gameIds)
      .order('date');

    if (gamesError) {
      console.error('[generate-season-pdf] Games fetch error:', gamesError);
    }

    const dateRange = games && games.length > 0
      ? `${parseLocalDate(games[0].date).toLocaleDateString()} - ${parseLocalDate(games[games.length - 1].date).toLocaleDateString()}`
      : '';

    // Fetch aggregated player stats for selected games
    const { data: playerStats, error: statsError } = await supabaseUser
      .from('vw_player_game_stats')
      .select('*')
      .in('game_id', gameIds);

    if (statsError) {
      console.error('[generate-season-pdf] Stats fetch error:', statsError);
    }

    // Fetch goal events for phase breakdown
    const { data: goalEvents } = await supabaseUser
      .from('stat_events')
      .select('stat_type, value')
      .in('game_id', gameIds)
      .in('stat_type', [
        'goal', 'ejection_shot_made', 'five_meter_taken_made', 'direct_shot_made',
        'goal_against', 'five_meter_goal_against', 'five_on_six_goal_against',
      ]);

    const GOAL_FOR = new Set(['goal', 'ejection_shot_made', 'five_meter_taken_made', 'direct_shot_made']);
    const phaseFor: Record<string, number> = { attack: 0, counter_attack: 0, xtra_man: 0, five_meter: 0, center: 0, unspecified: 0 };
    const phaseAgainst: Record<string, number> = { attack: 0, counter_attack: 0, xtra_man: 0, five_meter: 0, center: 0, unspecified: 0 };
    (goalEvents || []).forEach((e: any) => {
      const explicit = e.value && typeof e.value === 'object' ? e.value.phase : null;
      let key: string = explicit && ['attack','counter_attack','xtra_man','center','five_meter'].includes(explicit) ? explicit : 'unspecified';
      if (key === 'unspecified') {
        if (e.stat_type === 'ejection_shot_made' || e.stat_type === 'five_on_six_goal_against') key = 'xtra_man';
        else if (e.stat_type === 'five_meter_taken_made' || e.stat_type === 'five_meter_goal_against') key = 'five_meter';
      }
      if (GOAL_FOR.has(e.stat_type)) phaseFor[key] += 1;
      else phaseAgainst[key] += 1;
    });

    // Fetch players for names and goalie info
    const { data: players } = await supabaseUser
      .from('players')
      .select('id, jersey_number, first_name, last_name, is_goalie')
      .eq('team_id', teamId);

    const playerMap = new Map(players?.map(p => [p.id, p]) || []);

    // Aggregate stats by player
    const aggregatedStats = new Map<string, any>();
    (playerStats || []).forEach(stat => {
      const existing = aggregatedStats.get(stat.player_id) || {
        player_id: stat.player_id,
        goals: 0, assists: 0, steals: 0, blocks: 0, turnovers: 0,
        shot_miss: 0, post_bar: 0, off_turnover: 0,
        ex_five_meter: 0, earned_five_meter: 0, major_foul_against: 0,
        five_meter_taken_made: 0, five_meter_taken_miss: 0,
        ejection_shot_made: 0, ejection_shot_miss: 0,
        direct_shot_made: 0, direct_shot_miss: 0,
        sprint_won: 0, sprint_lost: 0,
        saves: 0, goals_against: 0,
        five_meter_save: 0, five_meter_against: 0, five_meter_goal_against: 0, five_meter_miss: 0,
        five_on_six_save: 0, five_on_six_goal_against: 0, five_on_six_blocks: 0, five_on_six_steals: 0,
        goalie_ex_five_meter: 0,
        games_played: 0
      };

      existing.goals += stat.goals || 0;
      existing.assists += stat.assists || 0;
      existing.steals += stat.steals || 0;
      existing.blocks += stat.blocks || 0;
      existing.turnovers += stat.turnovers || 0;
      existing.shot_miss += stat.shot_miss || 0;
      existing.post_bar += stat.post_bar || 0;
      existing.off_turnover += stat.off_turnover || 0;
      existing.ex_five_meter += stat.ex_five_meter || 0;
      existing.earned_five_meter += stat.earned_five_meter || 0;
      existing.major_foul_against += stat.major_foul_against || 0;
      existing.five_meter_taken_made += stat.five_meter_taken_made || 0;
      existing.five_meter_taken_miss += stat.five_meter_taken_miss || 0;
      existing.ejection_shot_made += stat.ejection_shot_made || 0;
      existing.ejection_shot_miss += stat.ejection_shot_miss || 0;
      existing.direct_shot_made += stat.direct_shot_made || 0;
      existing.direct_shot_miss += stat.direct_shot_miss || 0;
      existing.sprint_won += stat.sprint_won || 0;
      existing.sprint_lost += stat.sprint_lost || 0;
      existing.saves += stat.saves || 0;
      existing.goals_against += stat.goals_against || 0;
      existing.five_meter_save += stat.five_meter_save || 0;
      existing.five_meter_against += stat.five_meter_against || 0;
      existing.five_meter_goal_against += stat.five_meter_goal_against || 0;
      existing.five_meter_miss += stat.five_meter_miss || 0;
      existing.five_on_six_save += stat.five_on_six_save || 0;
      existing.five_on_six_goal_against += stat.five_on_six_goal_against || 0;
      existing.five_on_six_blocks += stat.five_on_six_blocks || 0;
      existing.five_on_six_steals += stat.five_on_six_steals || 0;
      existing.goalie_ex_five_meter += stat.goalie_ex_five_meter || 0;
      existing.games_played += 1;

      aggregatedStats.set(stat.player_id, existing);
    });

    // Separate field players and goalies
    const allStats = Array.from(aggregatedStats.values());
    const fieldPlayerStats = allStats
      .filter(s => !playerMap.get(s.player_id)?.is_goalie || ((s.goals||0)+(s.assists||0)+(s.steals||0)+(s.blocks||0)+(s.turnovers||0)+(s.shot_on_goal||0)+(s.shot_miss||0)+(s.post_bar||0)+(s.off_turnover||0)+(s.ex_five_meter||0)+(s.earned_five_meter||0)+(s.five_meter_taken_made||0)+(s.five_meter_taken_miss||0)+(s.ejection_shot_made||0)+(s.ejection_shot_miss||0)+(s.direct_shot_made||0)+(s.direct_shot_miss||0)+(s.sprint_won||0)+(s.sprint_lost||0)+(s.five_on_six_blocks||0)+(s.five_on_six_steals||0)+(s.major_foul_against||0)+(s.five_meter_against||0)) > 0)
      .sort((a, b) => b.goals - a.goals);
    
    const goaliePlayerStats = allStats
      .filter(s => playerMap.get(s.player_id)?.is_goalie || ((s.saves||0)+(s.goals_against||0)+(s.five_meter_save||0)+(s.five_meter_goal_against||0)+(s.five_on_six_save||0)+(s.five_on_six_goal_against||0)) > 0);

    // Calculate special situations
    let sixOnFiveGoals = 0;
    let sixOnFiveChances = 0;
    let fiveOnSixStops = 0;
    let fiveOnSixSituations = 0;

    fieldPlayerStats.forEach(stat => {
      sixOnFiveGoals += (stat.ejection_shot_made || 0);
      const shots = (stat.ejection_shot_made || 0) + (stat.ejection_shot_miss || 0);
      const exclusions = (stat.ex_five_meter || 0);
      sixOnFiveChances += Math.max(exclusions, shots);
    });

    goaliePlayerStats.forEach(stat => {
      fiveOnSixStops += (stat.five_on_six_save || 0) + (stat.five_on_six_blocks || 0) + (stat.five_on_six_steals || 0);
      fiveOnSixSituations += (stat.five_on_six_save || 0) + (stat.five_on_six_goal_against || 0) +
                            (stat.five_on_six_blocks || 0) + (stat.five_on_six_steals || 0);
    });

    // Generate PDF in LANDSCAPE mode
    const doc = new jsPDF('l');
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    let y = 15;

    // Header
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(`${teamName || 'Team'} Season Stats`, pageWidth / 2, y, { align: 'center' });
    y += 8;

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`${gameIds.length} Games | ${dateRange}`, pageWidth / 2, y, { align: 'center' });
    y += 12;

    // Special Situations Summary
    const sixOnFivePct = sixOnFiveChances > 0 ? Math.round((sixOnFiveGoals / sixOnFiveChances) * 100) : 0;
    const fiveOnSixPct = fiveOnSixSituations > 0 ? Math.round((fiveOnSixStops / fiveOnSixSituations) * 100) : 0;
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(`6-on-5 Conversion: ${sixOnFivePct}% (${sixOnFiveGoals}/${sixOnFiveChances})`, 10, y);
    doc.text(`5-on-6 Kill Rate: ${fiveOnSixPct}% (${fiveOnSixStops}/${fiveOnSixSituations})`, pageWidth / 2, y);
    y += 10;

    // Field Player Stats Table
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Field Player Stats', 10, y);
    y += 8;

    doc.setFontSize(8);
    const headers = ['#', 'Name', 'GP', 'G', 'A', 'Miss', 'P/B', 'Sh%', '5M', '5M Ms', '5M%', 'ExD', '5MD', 'ST', 'B', 'Ex', '5M Ag', 'OffTO', 'TO', 'SpW', 'SpL'];
    const colWidths = [10, 32, 10, 10, 10, 12, 12, 14, 12, 14, 14, 12, 12, 10, 10, 10, 14, 14, 12, 12, 12];
    let x = 10;
    
    // Header background
    doc.setFillColor(240, 240, 240);
    doc.rect(10, y - 5, pageWidth - 20, 7, 'F');
    
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(60, 60, 60);
    headers.forEach((h, i) => {
      doc.text(h, x + 1, y);
      x += colWidths[i];
    });
    y += 6;

    // Draw line under header
    doc.setDrawColor(180);
    doc.setLineWidth(0.3);
    doc.line(10, y - 2, pageWidth - 10, y - 2);

    // Table rows
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(40, 40, 40);
    const rowHeight = 6;
    
    fieldPlayerStats.forEach((stat, rowIndex) => {
      if (y > pageHeight - 20) {
        doc.addPage('l');
        y = 15;
      }
      
      if (rowIndex % 2 === 0) {
        doc.setFillColor(248, 248, 248);
        doc.rect(10, y - 4, pageWidth - 20, rowHeight, 'F');
      }
      
      const player = playerMap.get(stat.player_id);
      const name = player ? `${player.first_name || ''} ${player.last_name || ''}`.trim() || `#${player.jersey_number}` : 'Unknown';
      const jersey = player?.jersey_number || '?';
      
      // Goals - use stat.goals to match UI (view tracks different goal types separately)
      const goals = stat.goals;
      // Shot miss - only regular misses to match UI
      const shotsMiss = stat.shot_miss;
      const postBar = stat.post_bar;
      // Shooting % - exclude 5M shots to match UI formula (regularShots = goals + shot_miss)
      const regularShots = goals + shotsMiss;
      const shootPct = regularShots > 0 ? Math.round((goals / regularShots) * 100) : 0;
      
      const fiveMeterMade = stat.five_meter_taken_made;
      const fiveMeterMiss = stat.five_meter_taken_miss;
      const fiveMeterTotal = fiveMeterMade + fiveMeterMiss;
      const fiveMeterPct = fiveMeterTotal > 0 ? Math.round((fiveMeterMade / fiveMeterTotal) * 100) : 0;
      
      // Blocks - include 5-on-6 blocks to match UI
      const totalBlocks = stat.blocks + stat.five_on_six_blocks;
      // Exclusions - use major_foul_against (times player was excluded) to match UI
      const exclusions = stat.major_foul_against;
      
      x = 10;
      doc.setFontSize(8);
      const row = [
        jersey,
        name.substring(0, 14),
        String(stat.games_played),
        String(goals),
        String(stat.assists),
        String(shotsMiss),
        String(postBar),
        `${shootPct}%`,
        String(fiveMeterMade),
        String(fiveMeterMiss),
        fiveMeterTotal > 0 ? `${fiveMeterPct}%` : '-',
        String(stat.ex_five_meter),
        String(stat.earned_five_meter),
        String(stat.steals),
        String(totalBlocks),
        String(exclusions),
        String(stat.major_foul_against),
        String(stat.off_turnover),
        String(stat.turnovers),
        String(stat.sprint_won),
        String(stat.sprint_lost)
      ];
      
      row.forEach((cell, i) => {
        doc.text(cell, x + 1, y);
        x += colWidths[i];
      });
      y += rowHeight;
    });

    // Goalie Stats
    if (goaliePlayerStats.length > 0) {
      y += 10;
      if (y > pageHeight - 40) {
        doc.addPage('l');
        y = 15;
      }
      
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text('Goalie Stats', 10, y);
      y += 8;

      doc.setFontSize(8);
      const goalieHeaders = ['#', 'Name', 'GP', 'Shots', 'Sv', 'GA', 'Sv%', 'A', 'ST', 'OffTO', 'TO', 'Ex/5M', '5M Ag', 'G', '5M Sv', '5v6 Sv', '5v6 GA', '5M GA'];
      const goalieColWidths = [10, 32, 10, 14, 12, 12, 14, 10, 12, 14, 12, 14, 14, 10, 14, 14, 16, 14];
      x = 10;
      
      doc.setFillColor(240, 240, 240);
      doc.rect(10, y - 5, pageWidth - 20, 7, 'F');
      
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(60, 60, 60);
      goalieHeaders.forEach((h, i) => {
        doc.text(h, x + 1, y);
        x += goalieColWidths[i];
      });
      y += 6;

      doc.setDrawColor(180);
      doc.setLineWidth(0.3);
      doc.line(10, y - 2, pageWidth - 10, y - 2);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(40, 40, 40);
      
      goaliePlayerStats.forEach((stat, rowIndex) => {
        if (rowIndex % 2 === 0) {
          doc.setFillColor(248, 248, 248);
          doc.rect(10, y - 4, pageWidth - 20, rowHeight, 'F');
        }
        
        const player = playerMap.get(stat.player_id);
        const name = player ? `${player.first_name || ''} ${player.last_name || ''}`.trim() || `#${player.jersey_number}` : 'Unknown';
        const jersey = player?.jersey_number || '?';
        
        const saves = stat.saves;
        const goalsAgainst = stat.goals_against;
        const totalShots = saves + goalsAgainst;
        const savePct = totalShots > 0 ? Math.round((saves / totalShots) * 100) : 0;
        
        x = 10;
        doc.setFontSize(8);
        const row = [
          jersey,
          name.substring(0, 14),
          String(stat.games_played),
          String(totalShots),
          String(saves),
          String(goalsAgainst),
          `${savePct}%`,
          String(stat.assists),
          String(stat.steals),
          String(stat.off_turnover),
          String(stat.turnovers),
          String(stat.goalie_ex_five_meter),
          String(stat.five_meter_against),
          String(stat.goals),
          String(stat.five_meter_save),
          String(stat.five_on_six_save),
          String(stat.five_on_six_goal_against),
          String(stat.five_meter_goal_against)
        ];
        
        row.forEach((cell, i) => {
          doc.text(cell, x + 1, y);
          x += goalieColWidths[i];
        });
        y += rowHeight;
      });
    }

    // Footer
    doc.setFontSize(7);
    doc.setTextColor(128);
    doc.text(`Generated by FluxPolo on ${new Date().toLocaleDateString()}`, pageWidth / 2, pageHeight - 8, { align: 'center' });

    // Goals by Phase section
    if (showPhase) {
    if (y > pageHeight - 40) { doc.addPage('l'); y = 15; } else { y += 8; }
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Goals by Phase', 10, y);
    y += 6;
    doc.setFontSize(9);
    const totalFor = Object.values(phaseFor).reduce((s, n) => s + n, 0);
    const totalAgainst = Object.values(phaseAgainst).reduce((s, n) => s + n, 0);
    const phaseLabels: Record<string,string> = { attack: 'Attack', counter_attack: 'Counter Attack', xtra_man: '6v5 Goal', five_meter: '5-Meter', center: 'Center', unspecified: 'Unspecified' };
    const phaseKeys = ['attack','counter_attack','xtra_man','five_meter','center','unspecified'];
    doc.setFont('helvetica', 'bold');
    doc.text(`For (${totalFor})`, 10, y);
    doc.text(`Against (${totalAgainst})`, pageWidth / 2, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    phaseKeys.forEach(k => {
      const nF = phaseFor[k]; const pF = totalFor > 0 ? Math.round((nF/totalFor)*100) : 0;
      const nA = phaseAgainst[k]; const pA = totalAgainst > 0 ? Math.round((nA/totalAgainst)*100) : 0;
      doc.text(`${phaseLabels[k]}: ${nF} (${pF}%)`, 10, y);
      doc.text(`${phaseLabels[k]}: ${nA} (${pA}%)`, pageWidth / 2, y);
      y += 5;
    });
    }

    // Convert to blob
    const pdfOutput = doc.output('arraybuffer');
    const pdfBlob = new Uint8Array(pdfOutput);

    // Generate filename
    const safeTeamName = (teamName || 'team').replace(/[^a-zA-Z0-9]/g, '-');
    const filename = `season-stats-${safeTeamName}-${gameIds.length}games-${Date.now()}.pdf`;

    // Upload to storage
    const { error: uploadError } = await supabaseAdmin.storage
      .from('game-pdfs')
      .upload(filename, pdfBlob, {
        contentType: 'application/pdf',
        upsert: false
      });

    if (uploadError) {
      console.error('[generate-season-pdf] Upload error:', uploadError);
      return new Response(JSON.stringify({ error: 'Failed to upload PDF' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Generate signed URL (7 days)
    const { data: signedUrlData, error: signedUrlError } = await supabaseAdmin.storage
      .from('game-pdfs')
      .createSignedUrl(filename, 60 * 60 * 24 * 7);

    if (signedUrlError || !signedUrlData?.signedUrl) {
      console.error('[generate-season-pdf] Signed URL error:', signedUrlError);
      return new Response(JSON.stringify({ error: 'Failed to generate download link' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Generate short code and store in pdf_links table
    const shortCode = generateShortCode(8);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    // Always use first game_id for pdf_links to satisfy RLS policy
    const { error: linkError } = await supabaseUser
      .from('pdf_links')
      .insert({
        short_code: shortCode,
        signed_url: signedUrlData.signedUrl,
        game_id: gameIds[0],
        expires_at: expiresAt
      });

    if (linkError) {
      console.error('[generate-season-pdf] Link insert error:', linkError);
      return new Response(JSON.stringify({ 
        success: true, 
        downloadUrl: signedUrlData.signedUrl,
        fileName: filename
      }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Return short URL
    const shortUrl = `https://fluxpolo.com/pdf/${shortCode}`;
    console.log('[generate-season-pdf] PDF generated successfully with short URL:', shortUrl);

    return new Response(JSON.stringify({ 
      success: true, 
      downloadUrl: shortUrl,
      fileName: filename
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    console.error('[generate-season-pdf] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
