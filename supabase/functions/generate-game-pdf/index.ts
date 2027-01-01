import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { jsPDF } from "https://esm.sh/jspdf@2.5.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface GamePdfRequest {
  gameId: string;
  teamName: string;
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

    const { gameId, teamName, showPhase = true }: GamePdfRequest = await req.json();
    console.log('[generate-game-pdf] Request:', { gameId, teamName, showPhase });

    if (!gameId) {
      return new Response(JSON.stringify({ error: 'Missing gameId' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch game details
    const { data: game, error: gameError } = await supabaseUser
      .from('games')
      .select('*')
      .eq('id', gameId)
      .single();

    if (gameError || !game) {
      console.error('[generate-game-pdf] Game fetch error:', gameError);
      return new Response(JSON.stringify({ error: 'Game not found or access denied' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch player stats for this game
    const { data: playerStats, error: statsError } = await supabaseUser
      .from('vw_player_game_stats')
      .select('*')
      .eq('game_id', gameId);

    if (statsError) {
      console.error('[generate-game-pdf] Stats fetch error:', statsError);
    }

    // Fetch period scores
    const { data: periodScores, error: periodError } = await supabaseUser
      .from('vw_period_scores_calculated')
      .select('*')
      .eq('game_id', gameId)
      .order('period_number');

    if (periodError) {
      console.error('[generate-game-pdf] Period scores error:', periodError);
    }

    // Fetch goal events with phase value for phase breakdown
    const { data: goalEvents } = await supabaseUser
      .from('stat_events')
      .select('stat_type, value')
      .eq('game_id', gameId)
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

    // Fetch players for names
    const { data: players } = await supabaseUser
      .from('players')
      .select('id, jersey_number, first_name, last_name, is_goalie')
      .eq('team_id', game.team_id);

    const playerMap = new Map(players?.map(p => [p.id, p]) || []);

    // Calculate final score
    const finalPeriod = periodScores?.length ? periodScores[periodScores.length - 1] : null;
    const teamScore = finalPeriod?.team_score || 0;
    const oppScore = finalPeriod?.opponent_score || 0;

    // Separate field players and goalies
    const fieldPlayerStats = (playerStats || [])
      .filter(s => !playerMap.get(s.player_id)?.is_goalie || ((s.goals||0)+(s.assists||0)+(s.steals||0)+(s.blocks||0)+(s.turnovers||0)+(s.shot_on_goal||0)+(s.shot_miss||0)+(s.post_bar||0)+(s.off_turnover||0)+(s.ex_five_meter||0)+(s.earned_five_meter||0)+(s.five_meter_taken_made||0)+(s.five_meter_taken_miss||0)+(s.ejection_shot_made||0)+(s.ejection_shot_miss||0)+(s.direct_shot_made||0)+(s.direct_shot_miss||0)+(s.sprint_won||0)+(s.sprint_lost||0)+(s.five_on_six_blocks||0)+(s.five_on_six_steals||0)+(s.major_foul_against||0)+(s.five_meter_against||0)) > 0)
      .sort((a, b) => (b.goals || 0) - (a.goals || 0));
    
    const goaliePlayerStats = (playerStats || [])
      .filter(s => playerMap.get(s.player_id)?.is_goalie || ((s.saves||0)+(s.goals_against||0)+(s.five_meter_save||0)+(s.five_meter_goal_against||0)+(s.five_on_six_save||0)+(s.five_on_six_goal_against||0)) > 0);

    // Generate PDF in LANDSCAPE mode
    const doc = new jsPDF('l'); // 'l' for landscape
    const pageWidth = doc.internal.pageSize.getWidth(); // 297mm in landscape
    const pageHeight = doc.internal.pageSize.getHeight(); // 210mm in landscape
    let y = 15;

    // Header
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(teamName || 'Team Stats', pageWidth / 2, y, { align: 'center' });
    y += 8;

    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.text(`vs ${game.opponent}`, pageWidth / 2, y, { align: 'center' });
    y += 6;

    doc.setFontSize(10);
    doc.text(parseLocalDate(game.date).toLocaleDateString('en-US', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' 
    }), pageWidth / 2, y, { align: 'center' });
    y += 8;

    // Final Score
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(`Final: ${teamScore} - ${oppScore}`, pageWidth / 2, y, { align: 'center' });
    y += 12;

    // Quarter Breakdown (horizontal)
    if (periodScores && periodScores.length > 0) {
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      
      let prevTeam = 0;
      let prevOpp = 0;
      const quarterParts: string[] = [];
      periodScores.forEach((ps) => {
        const periodLabel = ps.period_number <= 4 ? `Q${ps.period_number}` : `OT${ps.period_number - 4}`;
        const teamDelta = (ps.team_score || 0) - prevTeam;
        const oppDelta = (ps.opponent_score || 0) - prevOpp;
        quarterParts.push(`${periodLabel}: ${teamDelta}-${oppDelta}`);
        prevTeam = ps.team_score || 0;
        prevOpp = ps.opponent_score || 0;
      });
      doc.text(quarterParts.join('   |   '), pageWidth / 2, y, { align: 'center' });
      y += 10;
    }

    // Field Player Stats Table - ALL STATS
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Field Player Stats', 10, y);
    y += 8;

    // Full headers matching the app - LARGER FONTS
    doc.setFontSize(8);
    const headers = ['#', 'Name', 'G', 'A', 'Miss', 'P/B', 'Sh%', '5M', '5M Ms', '5M%', 'ExD', '5MD', 'ST', 'B', 'Ex', '5M Ag', 'OffTO', 'TO', 'SpW', 'SpL'];
    const colWidths = [10, 35, 10, 10, 12, 12, 14, 12, 14, 14, 12, 12, 10, 10, 10, 14, 14, 12, 12, 12];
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

    // Table rows - LARGER FONTS, BETTER SPACING
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(40, 40, 40);
    const rowHeight = 6;
    
    fieldPlayerStats.forEach((stat, rowIndex) => {
      if (y > pageHeight - 20) {
        doc.addPage('l');
        y = 15;
      }
      
      // Alternating row background
      if (rowIndex % 2 === 0) {
        doc.setFillColor(248, 248, 248);
        doc.rect(10, y - 4, pageWidth - 20, rowHeight, 'F');
      }
      
      const player = playerMap.get(stat.player_id);
      const name = player ? `${player.first_name || ''} ${player.last_name || ''}`.trim() || `#${player.jersey_number}` : 'Unknown';
      const jersey = player?.jersey_number || '?';
      
      // Goals - use stat.goals to match UI (view tracks different goal types separately)
      const goals = stat.goals || 0;
      // Shot miss - only regular misses to match UI
      const shotsMiss = stat.shot_miss || 0;
      const postBar = stat.post_bar || 0;
      // Shooting % - exclude 5M shots to match UI formula (regularShots = goals + shot_miss)
      const regularShots = goals + shotsMiss;
      const shootPct = regularShots > 0 ? Math.round((goals / regularShots) * 100) : 0;
      
      // 5M stats
      const fiveMeterMade = stat.five_meter_taken_made || 0;
      const fiveMeterMiss = stat.five_meter_taken_miss || 0;
      const fiveMeterTotal = fiveMeterMade + fiveMeterMiss;
      const fiveMeterPct = fiveMeterTotal > 0 ? Math.round((fiveMeterMade / fiveMeterTotal) * 100) : 0;
      
      // Blocks - include 5-on-6 blocks to match UI
      const totalBlocks = (stat.blocks || 0) + (stat.five_on_six_blocks || 0);
      // Exclusions - use major_foul_against (times player was excluded) to match UI
      const exclusions = stat.major_foul_against || 0;
      
      x = 10;
      doc.setFontSize(8);
      const row = [
        jersey,
        name.substring(0, 15),
        String(goals),
        String(stat.assists || 0),
        String(shotsMiss),
        String(postBar),
        `${shootPct}%`,
        String(fiveMeterMade),
        String(fiveMeterMiss),
        fiveMeterTotal > 0 ? `${fiveMeterPct}%` : '-',
        String(stat.ex_five_meter || 0),
        String(stat.earned_five_meter || 0),
        String(stat.steals || 0),
        String(totalBlocks),
        String(exclusions),
        String(stat.major_foul_against || 0),
        String(stat.off_turnover || 0),
        String(stat.turnovers || 0),
        String(stat.sprint_won || 0),
        String(stat.sprint_lost || 0)
      ];
      
      row.forEach((cell, i) => {
        doc.text(cell, x + 1, y);
        x += colWidths[i];
      });
      y += rowHeight;
    });

    // Goalie Stats - ALL STATS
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
      const goalieHeaders = ['#', 'Name', 'Shots', 'Sv', 'GA', 'Sv%', 'A', 'ST', 'OffTO', 'TO', 'Ex/5M', '5M Ag', 'G', '5M Sv', '5v6 Sv', '5v6 GA', '5M GA', '5M Ms'];
      const goalieColWidths = [10, 35, 14, 12, 12, 14, 10, 12, 14, 12, 14, 14, 10, 14, 14, 16, 14, 14];
      x = 10;
      
      // Header background
      doc.setFillColor(240, 240, 240);
      doc.rect(10, y - 5, pageWidth - 20, 7, 'F');
      
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(60, 60, 60);
      goalieHeaders.forEach((h, i) => {
        doc.text(h, x + 1, y);
        x += goalieColWidths[i];
      });
      y += 6;

      // Draw line under header
      doc.setDrawColor(180);
      doc.setLineWidth(0.3);
      doc.line(10, y - 2, pageWidth - 10, y - 2);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(40, 40, 40);
      const goalieRowHeight = 6;
      
      goaliePlayerStats.forEach((stat, rowIndex) => {
        // Alternating row background
        if (rowIndex % 2 === 0) {
          doc.setFillColor(248, 248, 248);
          doc.rect(10, y - 4, pageWidth - 20, goalieRowHeight, 'F');
        }
        
        const player = playerMap.get(stat.player_id);
        const name = player ? `${player.first_name || ''} ${player.last_name || ''}`.trim() || `#${player.jersey_number}` : 'Unknown';
        const jersey = player?.jersey_number || '?';
        
        // Calculate goalie stats - sum ALL save and GA types
        const totalSaves = (stat.saves || 0) + (stat.five_meter_save || 0) + (stat.five_on_six_save || 0);
        const totalGA = (stat.goals_against || 0) + (stat.five_meter_goal_against || 0) + (stat.five_on_six_goal_against || 0);
        const totalShots = totalSaves + totalGA;
        const savePct = totalShots > 0 ? Math.round((totalSaves / totalShots) * 100) : 0;
        
        x = 10;
        doc.setFontSize(8);
        const row = [
          jersey,
          name.substring(0, 15),
          String(totalShots),
          String(totalSaves),
          String(totalGA),
          `${savePct}%`,
          String(stat.assists || 0),
          String(stat.steals || 0),
          String(stat.off_turnover || 0),
          String(stat.turnovers || 0),
          String(stat.goalie_ex_five_meter || 0),
          String(stat.five_meter_against || 0),
          String(stat.goals || 0),
          String(stat.five_meter_save || 0),
          String(stat.five_on_six_save || 0),
          String(stat.five_on_six_goal_against || 0),
          String(stat.five_meter_goal_against || 0),
          String(stat.five_meter_miss || 0)
        ];
        
        row.forEach((cell, i) => {
          doc.text(cell, x + 1, y);
          x += goalieColWidths[i];
        });
        y += goalieRowHeight;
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
    doc.setFont('helvetica', 'normal');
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

    // Generate filename with timestamp for uniqueness
    const parsedGameDate = parseLocalDate(game.date);
    const dateStr = `${parsedGameDate.getFullYear()}-${String(parsedGameDate.getMonth() + 1).padStart(2, '0')}-${String(parsedGameDate.getDate()).padStart(2, '0')}`;
    const safeOpponent = game.opponent.replace(/[^a-zA-Z0-9]/g, '-');
    const filename = `game-stats-${safeOpponent}-${dateStr}-${Date.now()}.pdf`;

    // Upload to storage
    const { error: uploadError } = await supabaseAdmin.storage
      .from('game-pdfs')
      .upload(filename, pdfBlob, {
        contentType: 'application/pdf',
        upsert: false
      });

    if (uploadError) {
      console.error('[generate-game-pdf] Upload error:', uploadError);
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
      console.error('[generate-game-pdf] Signed URL error:', signedUrlError);
      return new Response(JSON.stringify({ error: 'Failed to generate download link' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Generate short code and store in pdf_links table
    const shortCode = generateShortCode(8);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(); // 7 days

    const { error: linkError } = await supabaseUser
      .from('pdf_links')
      .insert({
        short_code: shortCode,
        signed_url: signedUrlData.signedUrl,
        game_id: gameId,
        expires_at: expiresAt
      });

    if (linkError) {
      console.error('[generate-game-pdf] Link insert error:', linkError);
      // Still return the long URL if short link fails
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
    console.log('[generate-game-pdf] PDF generated successfully with short URL:', shortUrl);

    return new Response(JSON.stringify({ 
      success: true, 
      downloadUrl: shortUrl,
      fileName: filename
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    console.error('[generate-game-pdf] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
