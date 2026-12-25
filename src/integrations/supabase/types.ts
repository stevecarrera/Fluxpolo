export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      game_cap_overrides: {
        Row: {
          created_at: string | null
          game_id: string
          id: string
          original_jersey_number: string
          player_id: string
          temporary_jersey_number: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          game_id: string
          id?: string
          original_jersey_number: string
          player_id: string
          temporary_jersey_number: string
        }
        Update: {
          created_at?: string | null
          game_id?: string
          id?: string
          original_jersey_number?: string
          player_id?: string
          temporary_jersey_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_cap_overrides_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_cap_overrides_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_cap_overrides_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "vw_player_game_stats"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "game_cap_overrides_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "vw_player_season_totals"
            referencedColumns: ["player_id"]
          },
        ]
      }
      games: {
        Row: {
          created_at: string | null
          date: string
          game_type: string
          id: string
          location: string | null
          opponent: string
          status: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          date: string
          game_type?: string
          id?: string
          location?: string | null
          opponent: string
          status?: string
          team_id: string
        }
        Update: {
          created_at?: string | null
          date?: string
          game_type?: string
          id?: string
          location?: string | null
          opponent?: string
          status?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "games_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      opponents: {
        Row: {
          created_at: string
          id: string
          name: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          team_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "opponents_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      pdf_links: {
        Row: {
          created_at: string | null
          expires_at: string
          game_id: string | null
          id: string
          short_code: string
          signed_url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          expires_at: string
          game_id?: string | null
          id?: string
          short_code: string
          signed_url: string
        }
        Update: {
          created_at?: string | null
          expires_at?: string
          game_id?: string | null
          id?: string
          short_code?: string
          signed_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdf_links_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      period_scores: {
        Row: {
          created_at: string
          game_id: string
          id: string
          opponent_score: number
          period_id: string
          team_score: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          game_id: string
          id?: string
          opponent_score?: number
          period_id: string
          team_score?: number
        }
        Update: {
          created_at?: string
          game_id?: string
          id?: string
          opponent_score?: number
          period_id?: string
          team_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "period_scores_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_scores_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_scores_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: true
            referencedRelation: "vw_period_scores_calculated"
            referencedColumns: ["period_id"]
          },
        ]
      }
      periods: {
        Row: {
          created_at: string | null
          game_id: string
          id: string
          period_number: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          game_id: string
          id?: string
          period_number: number
        }
        Update: {
          created_at?: string | null
          game_id?: string
          id?: string
          period_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "periods_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          active: boolean | null
          created_at: string | null
          first_name: string | null
          id: string
          is_goalie: boolean | null
          jersey_number: string
          last_name: string | null
          team_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          created_at?: string | null
          first_name?: string | null
          id?: string
          is_goalie?: boolean | null
          jersey_number: string
          last_name?: string | null
          team_id: string
        }
        Update: {
          active?: boolean | null
          created_at?: string | null
          first_name?: string | null
          id?: string
          is_goalie?: boolean | null
          jersey_number?: string
          last_name?: string | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string | null
          id: string
          plan: string
          trial_games_limit: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id: string
          plan?: string
          trial_games_limit?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          plan?: string
          trial_games_limit?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      season_pass_applications: {
        Row: {
          city_state: string
          coach_name: string
          created_at: string | null
          email: string
          id: string
          level: string
          phone_number: string | null
          status: string
          team_name: string
          why_fluxpolo: string | null
        }
        ComputedFields: never
        Insert: {
          city_state: string
          coach_name: string
          created_at?: string | null
          email: string
          id?: string
          level: string
          phone_number?: string | null
          status?: string
          team_name: string
          why_fluxpolo?: string | null
        }
        Update: {
          city_state?: string
          coach_name?: string
          created_at?: string | null
          email?: string
          id?: string
          level?: string
          phone_number?: string | null
          status?: string
          team_name?: string
          why_fluxpolo?: string | null
        }
        Relationships: []
      }
      seo_generation_events: {
        Row: {
          created_at: string
          id: string
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          triggered_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          triggered_by?: string | null
        }
        Relationships: []
      }
      seo_posts: {
        Row: {
          content_html: string
          created_at: string | null
          description: string | null
          id: string
          published_at: string | null
          slug: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          content_html: string
          created_at?: string | null
          description?: string | null
          id?: string
          published_at?: string | null
          slug: string
          status?: string
          title: string
        }
        Update: {
          content_html?: string
          created_at?: string | null
          description?: string | null
          id?: string
          published_at?: string | null
          slug?: string
          status?: string
          title?: string
        }
        Relationships: []
      }
      seo_settings: {
        Row: {
          auto_publish_enabled: boolean
          cadence: string
          created_at: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_publish_enabled?: boolean
          cadence?: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Update: {
          auto_publish_enabled?: boolean
          cadence?: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      seo_topics: {
        Row: {
          created_at: string | null
          id: string
          intent: string | null
          last_error: string | null
          primary_keyword: string | null
          priority: number
          retry_count: number
          slug: string
          status: string
          topic: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          intent?: string | null
          last_error?: string | null
          primary_keyword?: string | null
          priority?: number
          retry_count?: number
          slug: string
          status?: string
          topic: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          intent?: string | null
          last_error?: string | null
          primary_keyword?: string | null
          priority?: number
          retry_count?: number
          slug?: string
          status?: string
          topic?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      stat_events: {
        Row: {
          created_at: string | null
          game_clock_seconds: number
          game_id: string
          id: string
          period_id: string
          player_id: string
          stat_type: string
          value: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          game_clock_seconds: number
          game_id: string
          id?: string
          period_id: string
          player_id: string
          stat_type: string
          value?: Json | null
        }
        Update: {
          created_at?: string | null
          game_clock_seconds?: number
          game_id?: string
          id?: string
          period_id?: string
          player_id?: string
          stat_type?: string
          value?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "stat_events_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stat_events_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stat_events_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "vw_period_scores_calculated"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "stat_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stat_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "vw_player_game_stats"
            referencedColumns: ["player_id"]
          },
          {
            foreignKeyName: "stat_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "vw_player_season_totals"
            referencedColumns: ["player_id"]
          },
        ]
      }
      team_invitations: {
        Row: {
          created_at: string | null
          email: string
          expires_at: string | null
          id: string
          invited_by: string
          inviter_email: string | null
          status: string | null
          team_id: string
          team_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email: string
          expires_at?: string | null
          id?: string
          invited_by: string
          inviter_email?: string | null
          status?: string | null
          team_id: string
          team_name?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          expires_at?: string | null
          id?: string
          invited_by?: string
          inviter_email?: string | null
          status?: string | null
          team_id?: string
          team_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_invitations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string | null
          id: string
          level: string
          name: string
          season: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          level: string
          name: string
          season: string
        }
        Update: {
          created_at?: string | null
          id?: string
          level?: string
          name?: string
          season?: string
        }
        Relationships: []
      }
      timeouts: {
        Row: {
          created_at: string
          game_clock_seconds: number
          game_id: string
          id: string
          period_id: string
          team_type: string
          timeout_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          game_clock_seconds: number
          game_id: string
          id?: string
          period_id: string
          team_type: string
          timeout_type: string
        }
        Update: {
          created_at?: string
          game_clock_seconds?: number
          game_id?: string
          id?: string
          period_id?: string
          team_type?: string
          timeout_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "timeouts_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeouts_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeouts_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "vw_period_scores_calculated"
            referencedColumns: ["period_id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          team_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          team_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          team_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      vw_period_scores_calculated: {
        Row: {
          game_id: string | null
          opponent_score: number | null
          period_id: string | null
          period_number: number | null
          team_score: number | null
        }
        ComputedFields: never
        Insert: {
          game_id?: string | null
          opponent_score?: never
          period_id?: string | null
          period_number?: number | null
          team_score?: never
        }
        Update: {
          game_id?: string | null
          opponent_score?: never
          period_id?: string | null
          period_number?: number | null
          team_score?: never
        }
        Relationships: [
          {
            foreignKeyName: "periods_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_player_game_stats: {
        Row: {
          assists: number | null
          blocks: number | null
          direct_shot_made: number | null
          direct_shot_miss: number | null
          earned_five_meter: number | null
          ejection_shot_made: number | null
          ejection_shot_miss: number | null
          ex_five_meter: number | null
          first_name: string | null
          five_meter_against: number | null
          five_meter_goal_against: number | null
          five_meter_miss: number | null
          five_meter_save: number | null
          five_meter_taken_made: number | null
          five_meter_taken_miss: number | null
          five_on_six_blocks: number | null
          five_on_six_goal_against: number | null
          five_on_six_save: number | null
          five_on_six_steals: number | null
          game_id: string | null
          goalie_ex_five_meter: number | null
          goals: number | null
          goals_against: number | null
          is_goalie: boolean | null
          jersey_number: string | null
          last_name: string | null
          major_foul_against: number | null
          off_turnover: number | null
          player_id: string | null
          post_bar: number | null
          saves: number | null
          shot_miss: number | null
          shot_on_goal: number | null
          sprint_lost: number | null
          sprint_won: number | null
          steals: number | null
          team_id: string | null
          turnovers: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stat_events_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_player_season_totals: {
        Row: {
          assists: number | null
          assists_pg: number | null
          blocks: number | null
          direct_shot_made: number | null
          direct_shot_miss: number | null
          ejection_shot_made: number | null
          ejection_shot_miss: number | null
          ex_drawn: number | null
          five_meter_against: number | null
          five_meter_drawn: number | null
          five_meter_goal_against: number | null
          five_meter_miss: number | null
          five_meter_save: number | null
          five_meter_taken_made: number | null
          five_meter_taken_miss: number | null
          five_on_six_blocks: number | null
          five_on_six_goal_against: number | null
          five_on_six_save: number | null
          games_played: number | null
          goalie_ex_five_meter: number | null
          goals: number | null
          goals_against: number | null
          goals_pg: number | null
          major_foul_against: number | null
          off_turnover: number | null
          player_id: string | null
          post_bar: number | null
          saves: number | null
          saves_pg: number | null
          shot_miss: number | null
          shot_on_goal: number | null
          sprint_lost: number | null
          sprint_won: number | null
          steals: number | null
          steals_pg: number | null
          team_id: string | null
          turnovers: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_team_invitation: { Args: { invitation_id: string }; Returns: Json }
      claim_orphan_team: { Args: { team_id_input: string }; Returns: string }
      create_team_with_owner: {
        Args: {
          owner_id: string
          team_level: string
          team_name: string
          team_season: string
        }
        Returns: Json
      }
      get_invitation_preview: {
        Args: { invitation_id: string }
        Returns: {
          expires_at: string
          inviter_first_name: string
          status: string
          team_name: string
        }[]
      }
      has_team_access: {
        Args: { check_team_id: string; check_user_id: string }
        Returns: boolean
      }
      is_admin: { Args: { check_user_id: string }; Returns: boolean }
      is_email_verified: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_team_owner: {
        Args: { check_team_id: string; check_user_id: string }
        Returns: boolean
      }
      resolve_pdf_link: {
        Args: { _short_code: string }
        Returns: {
          expires_at: string
          signed_url: string
        }[]
      }
    }
    Enums: {
      app_role: "owner" | "collaborator" | "admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["owner", "collaborator", "admin"],
    },
  },
} as const
