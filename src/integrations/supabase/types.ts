export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17";
  };
  public: {
    Tables: {
      cdss_audit_events: {
        Row: {
          clinician_email: string | null;
          defer_until: string | null;
          action: string | null;
          alert_id: string | null;
          alert_title: string | null;
          clinician_id: string;
          created_at: string;
          doctor_plan: string | null;
          engine_version: string;
          event_category: string;
          id: string;
          index_alert_date: string | null;
          medication_change: Json | null;
          monitoring_plan: string | null;
          mrn: string;
          next_appointment_date: string | null;
          notes: string | null;
          occurred_at: string;
          patient_id: string;
          reason_code: string | null;
          reason_text: string | null;
          request_id: string | null;
          research_window: string | null;
          rule_version: string;
          snapshot: Json;
          visit_id: string;
        };
        Insert: {
          clinician_email?: string | null;
          defer_until?: string | null;
          action?: string | null;
          alert_id?: string | null;
          alert_title?: string | null;
          clinician_id?: string;
          created_at?: string;
          doctor_plan?: string | null;
          engine_version: string;
          event_category: string;
          id?: string;
          index_alert_date?: string | null;
          medication_change?: Json | null;
          monitoring_plan?: string | null;
          mrn: string;
          next_appointment_date?: string | null;
          notes?: string | null;
          occurred_at?: string;
          patient_id: string;
          reason_code?: string | null;
          reason_text?: string | null;
          request_id?: string | null;
          research_window?: string | null;
          rule_version: string;
          snapshot?: Json;
          visit_id: string;
        };
        Update: {
          clinician_email?: string | null;
          defer_until?: string | null;
          action?: string | null;
          alert_id?: string | null;
          alert_title?: string | null;
          clinician_id?: string;
          created_at?: string;
          doctor_plan?: string | null;
          engine_version?: string;
          event_category?: string;
          id?: string;
          index_alert_date?: string | null;
          medication_change?: Json | null;
          monitoring_plan?: string | null;
          mrn?: string;
          next_appointment_date?: string | null;
          notes?: string | null;
          occurred_at?: string;
          patient_id?: string;
          reason_code?: string | null;
          reason_text?: string | null;
          request_id?: string | null;
          research_window?: string | null;
          rule_version?: string;
          snapshot?: Json;
          visit_id?: string;
        };
        Relationships: [];
      };
      cdss_encounter_answers: {
        Row: {
          answer: string;
          answered_at: string;
          clinician_id: string;
          patient_id: string;
          question: string;
          visit_id: string;
        };
        Insert: {
          answer: string;
          answered_at?: string;
          clinician_id?: string;
          patient_id: string;
          question: string;
          visit_id: string;
        };
        Update: {
          answer?: string;
          answered_at?: string;
          clinician_id?: string;
          patient_id?: string;
          question?: string;
          visit_id?: string;
        };
        Relationships: [];
      };
      cdss_research_timelines: {
        Row: {
          created_at: string;
          created_by: string;
          id: string;
          index_alert_date: string;
          mrn: string;
          patient_id: string;
          post_alert_end: string;
          post_alert_start: string;
          pre_alert_end: string;
          pre_alert_start: string;
          updated_at: string;
          visit_id: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string;
          id?: string;
          index_alert_date: string;
          mrn: string;
          patient_id: string;
          post_alert_end: string;
          post_alert_start: string;
          pre_alert_end: string;
          pre_alert_start: string;
          updated_at?: string;
          visit_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          index_alert_date?: string;
          mrn?: string;
          patient_id?: string;
          post_alert_end?: string;
          post_alert_start?: string;
          pre_alert_end?: string;
          pre_alert_start?: string;
          updated_at?: string;
          visit_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_clinician: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      save_encounter_answer: {
        Args: {
          p_patient_id: string;
          p_visit_id: string;
          p_mrn: string;
          p_question: string;
          p_answer: string;
          p_engine_version: string;
          p_rule_version: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
