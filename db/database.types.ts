export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      agencies: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          slug: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          slug: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      agency_clients: {
        Row: {
          agency_id: string;
          created_at: string;
          display_name: string;
          organization_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          agency_id: string;
          created_at?: string;
          display_name: string;
          organization_id: string;
          status?: string;
        };
        Update: {
          agency_id?: string;
          created_at?: string;
          display_name?: string;
          organization_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agency_clients_agency_id_fkey";
            columns: ["agency_id"];
            isOneToOne: false;
            referencedRelation: "agencies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agency_clients_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: true;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      agency_memberships: {
        Row: {
          agency_id: string;
          created_at: string;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          agency_id: string;
          created_at?: string;
          role: string;
          user_id: string;
        };
        Update: {
          agency_id?: string;
          created_at?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agency_memberships_agency_id_fkey";
            columns: ["agency_id"];
            isOneToOne: false;
            referencedRelation: "agencies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agency_memberships_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      agent_publication_events: {
        Row: {
          action: string;
          actor_user_id: string;
          agent_id: string;
          created_at: string;
          from_version_id: string | null;
          id: string;
          organization_id: string;
          site_id: string;
          to_version_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_user_id: string;
          agent_id: string;
          created_at?: string;
          from_version_id?: string | null;
          id?: string;
          organization_id: string;
          site_id: string;
          to_version_id?: string | null;
        };
        Update: {
          action?: string;
          actor_user_id?: string;
          agent_id?: string;
          created_at?: string;
          from_version_id?: string | null;
          id?: string;
          organization_id?: string;
          site_id?: string;
          to_version_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "agent_publication_events_actor_user_id_fkey";
            columns: ["actor_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agent_publication_events_agent_id_fkey";
            columns: ["agent_id"];
            isOneToOne: false;
            referencedRelation: "agents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agent_publication_events_from_version_id_fkey";
            columns: ["from_version_id"];
            isOneToOne: false;
            referencedRelation: "agent_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agent_publication_events_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agent_publication_events_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agent_publication_events_to_version_id_fkey";
            columns: ["to_version_id"];
            isOneToOne: false;
            referencedRelation: "agent_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      agent_version_sources: {
        Row: {
          organization_id: string;
          site_id: string;
          source_id: string;
          version_id: string;
        };
        ComputedFields: never;
        Insert: {
          organization_id: string;
          site_id: string;
          source_id: string;
          version_id: string;
        };
        Update: {
          organization_id?: string;
          site_id?: string;
          source_id?: string;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agent_version_sources_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agent_version_sources_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agent_version_sources_source_id_fkey";
            columns: ["source_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_sources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agent_version_sources_version_id_fkey";
            columns: ["version_id"];
            isOneToOne: false;
            referencedRelation: "agent_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      agent_versions: {
        Row: {
          agent_id: string;
          agent_name: string;
          created_at: string;
          created_by: string;
          daily_cost_limit_micros: number;
          forbidden_topics: string[];
          handoff_policy: string;
          id: string;
          model: string;
          organization_id: string;
          per_call_cost_limit_micros: number;
          provider: string;
          published_at: string | null;
          rate_limit_per_minute: number;
          site_id: string;
          state: string;
          tone: string;
          version_number: number;
          welcome_message: string;
        };
        ComputedFields: never;
        Insert: {
          agent_id: string;
          agent_name: string;
          created_at?: string;
          created_by: string;
          daily_cost_limit_micros: number;
          forbidden_topics?: string[];
          handoff_policy: string;
          id?: string;
          model: string;
          organization_id: string;
          per_call_cost_limit_micros: number;
          provider: string;
          published_at?: string | null;
          rate_limit_per_minute: number;
          site_id: string;
          state: string;
          tone: string;
          version_number: number;
          welcome_message: string;
        };
        Update: {
          agent_id?: string;
          agent_name?: string;
          created_at?: string;
          created_by?: string;
          daily_cost_limit_micros?: number;
          forbidden_topics?: string[];
          handoff_policy?: string;
          id?: string;
          model?: string;
          organization_id?: string;
          per_call_cost_limit_micros?: number;
          provider?: string;
          published_at?: string | null;
          rate_limit_per_minute?: number;
          site_id?: string;
          state?: string;
          tone?: string;
          version_number?: number;
          welcome_message?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agent_versions_agent_id_organization_id_site_id_fkey";
            columns: ["agent_id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "agents";
            referencedColumns: ["id", "organization_id", "site_id"];
          },
          {
            foreignKeyName: "agent_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      agents: {
        Row: {
          created_at: string;
          draft_version_id: string | null;
          emergency_stop: boolean;
          id: string;
          operation_mode: string;
          organization_id: string;
          published_version_id: string | null;
          site_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          draft_version_id?: string | null;
          emergency_stop?: boolean;
          id?: string;
          operation_mode?: string;
          organization_id: string;
          published_version_id?: string | null;
          site_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          draft_version_id?: string | null;
          emergency_stop?: boolean;
          id?: string;
          operation_mode?: string;
          organization_id?: string;
          published_version_id?: string | null;
          site_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agents_draft_version_fk";
            columns: ["draft_version_id", "id"];
            isOneToOne: false;
            referencedRelation: "agent_versions";
            referencedColumns: ["id", "agent_id"];
          },
          {
            foreignKeyName: "agents_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agents_published_version_fk";
            columns: ["published_version_id", "id"];
            isOneToOne: false;
            referencedRelation: "agent_versions";
            referencedColumns: ["id", "agent_id"];
          },
          {
            foreignKeyName: "agents_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      analytics_events: {
        Row: {
          campaign: string | null;
          event_type: string;
          field_key: string | null;
          id: string;
          lead_id: string | null;
          occurred_at: string;
          organization_id: string;
          payload_hash: string;
          properties: NonNullable<Json>;
          recorded_at: string;
          session_id: string;
          site_id: string;
          surface: string;
        };
        ComputedFields: never;
        Insert: {
          campaign?: string | null;
          event_type: string;
          field_key?: string | null;
          id: string;
          lead_id?: string | null;
          occurred_at: string;
          organization_id: string;
          payload_hash: string;
          properties?: NonNullable<Json>;
          recorded_at?: string;
          session_id: string;
          site_id: string;
          surface: string;
        };
        Update: {
          campaign?: string | null;
          event_type?: string;
          field_key?: string | null;
          id?: string;
          lead_id?: string | null;
          occurred_at?: string;
          organization_id?: string;
          payload_hash?: string;
          properties?: NonNullable<Json>;
          recorded_at?: string;
          session_id?: string;
          site_id?: string;
          surface?: string;
        };
        Relationships: [
          {
            foreignKeyName: "analytics_events_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "analytics_events_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "analytics_events_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_setups: {
        Row: {
          conversation_starters: string[];
          created_at: string;
          created_by: string | null;
          installed_at: string | null;
          line: string;
          organization_id: string;
          platform: string | null;
          role_description: string | null;
          site_id: string;
          status: string;
          updated_at: string;
          website_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          conversation_starters?: string[];
          created_at?: string;
          created_by?: string | null;
          installed_at?: string | null;
          line: string;
          organization_id: string;
          platform?: string | null;
          role_description?: string | null;
          site_id: string;
          status?: string;
          updated_at?: string;
          website_url?: string | null;
        };
        Update: {
          conversation_starters?: string[];
          created_at?: string;
          created_by?: string | null;
          installed_at?: string | null;
          line?: string;
          organization_id?: string;
          platform?: string | null;
          role_description?: string | null;
          site_id?: string;
          status?: string;
          updated_at?: string;
          website_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_setups_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_setups_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_setups_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: true;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_events: {
        Row: {
          action: string;
          actor_type: string;
          actor_user_id: string | null;
          entity_id: string | null;
          entity_type: string;
          id: string;
          metadata: NonNullable<Json>;
          occurred_at: string;
          organization_id: string;
          outcome: string;
          request_id: string | null;
          site_id: string | null;
          trace_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_type: string;
          actor_user_id?: string | null;
          entity_id?: string | null;
          entity_type: string;
          id?: string;
          metadata?: NonNullable<Json>;
          occurred_at?: string;
          organization_id: string;
          outcome: string;
          request_id?: string | null;
          site_id?: string | null;
          trace_id?: string | null;
        };
        Update: {
          action?: string;
          actor_type?: string;
          actor_user_id?: string | null;
          entity_id?: string | null;
          entity_type?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          occurred_at?: string;
          organization_id?: string;
          outcome?: string;
          request_id?: string | null;
          site_id?: string | null;
          trace_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_events_actor_user_id_fkey";
            columns: ["actor_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_events_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_events_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      billing_addon_purchases: {
        Row: {
          addon_key: string;
          created_at: string;
          currency: string;
          decided_at: string | null;
          id: string;
          invoiced_at: string | null;
          metric: string;
          organization_id: string;
          period_end: string;
          period_start: string;
          price_confirmed_at: string;
          price_kurus: number;
          purchased_by: string | null;
          quantity: number;
          status: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          addon_key: string;
          created_at?: string;
          currency?: string;
          decided_at?: string | null;
          id?: string;
          invoiced_at?: string | null;
          metric: string;
          organization_id: string;
          period_end: string;
          period_start: string;
          price_confirmed_at: string;
          price_kurus: number;
          purchased_by?: string | null;
          quantity: number;
          status: string;
          title: string;
        };
        Update: {
          addon_key?: string;
          created_at?: string;
          currency?: string;
          decided_at?: string | null;
          id?: string;
          invoiced_at?: string | null;
          metric?: string;
          organization_id?: string;
          period_end?: string;
          period_start?: string;
          price_confirmed_at?: string;
          price_kurus?: number;
          purchased_by?: string | null;
          quantity?: number;
          status?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "billing_addon_purchases_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "billing_addon_purchases_purchased_by_fkey";
            columns: ["purchased_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      billing_plans: {
        Row: {
          active: boolean;
          billing_mode: string;
          created_at: string;
          feature_insights: boolean;
          feature_live_chat: boolean;
          feature_memory: boolean;
          id: string;
          name: string;
          recommended: boolean;
          sort_order: number;
          visibility: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          billing_mode?: string;
          created_at?: string;
          feature_insights?: boolean;
          feature_live_chat?: boolean;
          feature_memory?: boolean;
          id: string;
          name: string;
          recommended?: boolean;
          sort_order?: number;
          visibility?: string;
        };
        Update: {
          active?: boolean;
          billing_mode?: string;
          created_at?: string;
          feature_insights?: boolean;
          feature_live_chat?: boolean;
          feature_memory?: boolean;
          id?: string;
          name?: string;
          recommended?: boolean;
          sort_order?: number;
          visibility?: string;
        };
        Relationships: [];
      };
      billing_subscriptions: {
        Row: {
          billing_mode: string;
          current_period_end: string;
          current_period_start: string;
          last_event_sequence: number;
          organization_id: string;
          plan_id: string;
          plan_price_id: string | null;
          provider: string | null;
          provider_customer_ref: string | null;
          provider_subscription_ref: string | null;
          status: string;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          billing_mode?: string;
          current_period_end: string;
          current_period_start: string;
          last_event_sequence?: number;
          organization_id: string;
          plan_id: string;
          plan_price_id?: string | null;
          provider?: string | null;
          provider_customer_ref?: string | null;
          provider_subscription_ref?: string | null;
          status?: string;
          updated_at?: string;
          version?: number;
        };
        Update: {
          billing_mode?: string;
          current_period_end?: string;
          current_period_start?: string;
          last_event_sequence?: number;
          organization_id?: string;
          plan_id?: string;
          plan_price_id?: string | null;
          provider?: string | null;
          provider_customer_ref?: string | null;
          provider_subscription_ref?: string | null;
          status?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "billing_subscriptions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: true;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "billing_subscriptions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "billing_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      billing_webhook_events: {
        Row: {
          event_id: string;
          event_sequence: number;
          event_type: string;
          id: number;
          occurred_at: string;
          organization_id: string;
          outcome: string;
          payload_hash: string;
          provider: string;
          received_at: string;
        };
        ComputedFields: never;
        Insert: {
          event_id: string;
          event_sequence: number;
          event_type: string;
          id?: never;
          occurred_at: string;
          organization_id: string;
          outcome: string;
          payload_hash: string;
          provider: string;
          received_at?: string;
        };
        Update: {
          event_id?: string;
          event_sequence?: number;
          event_type?: string;
          id?: never;
          occurred_at?: string;
          organization_id?: string;
          outcome?: string;
          payload_hash?: string;
          provider?: string;
          received_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "billing_webhook_events_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_kits: {
        Row: {
          agency_id: string;
          created_at: string;
          icon_path: string | null;
          id: string;
          logo_path: string | null;
          name: string;
          organization_id: string | null;
          site_id: string | null;
          tokens: NonNullable<Json>;
          updated_at: string;
          updated_by: string | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          agency_id: string;
          created_at?: string;
          icon_path?: string | null;
          id?: string;
          logo_path?: string | null;
          name: string;
          organization_id?: string | null;
          site_id?: string | null;
          tokens?: NonNullable<Json>;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
        };
        Update: {
          agency_id?: string;
          created_at?: string;
          icon_path?: string | null;
          id?: string;
          logo_path?: string | null;
          name?: string;
          organization_id?: string | null;
          site_id?: string | null;
          tokens?: NonNullable<Json>;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "brand_kits_agency_id_fkey";
            columns: ["agency_id"];
            isOneToOne: false;
            referencedRelation: "agencies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "brand_kits_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "brand_kits_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "brand_kits_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      chunks: {
        Row: {
          content: string;
          content_sha256: string;
          created_at: string;
          document_id: string;
          embedded_at: string | null;
          embedding: string | null;
          embedding_model: string | null;
          end_line: number;
          has_price: boolean;
          id: string;
          ordinal: number;
          organization_id: string;
          pii_types: string[];
          price_line_numbers: number[];
          search_vector: unknown;
          site_id: string;
          source_id: string;
          start_line: number;
          version_id: string;
        };
        ComputedFields: never;
        Insert: {
          content: string;
          content_sha256: string;
          created_at?: string;
          document_id: string;
          embedded_at?: string | null;
          embedding?: string | null;
          embedding_model?: string | null;
          end_line?: number;
          has_price?: boolean;
          id?: string;
          ordinal: number;
          organization_id: string;
          pii_types?: string[];
          price_line_numbers?: number[];
          search_vector?: never;
          site_id: string;
          source_id: string;
          start_line?: number;
          version_id: string;
        };
        Update: {
          content?: string;
          content_sha256?: string;
          created_at?: string;
          document_id?: string;
          embedded_at?: string | null;
          embedding?: string | null;
          embedding_model?: string | null;
          end_line?: number;
          has_price?: boolean;
          id?: string;
          ordinal?: number;
          organization_id?: string;
          pii_types?: string[];
          price_line_numbers?: number[];
          search_vector?: never;
          site_id?: string;
          source_id?: string;
          start_line?: number;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chunks_organization_id_document_id_fkey";
            columns: ["organization_id", "document_id"];
            isOneToOne: false;
            referencedRelation: "documents";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "chunks_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "chunks_organization_id_source_id_fkey";
            columns: ["organization_id", "source_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_sources";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "chunks_organization_id_version_id_fkey";
            columns: ["organization_id", "version_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_versions";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      client_approval_requests: {
        Row: {
          agency_id: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          id: string;
          organization_id: string;
          requested_at: string;
          requested_by: string;
          site_id: string | null;
          status: string;
          subject_id: string;
          subject_type: string;
          summary: string;
        };
        ComputedFields: never;
        Insert: {
          agency_id: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          id?: string;
          organization_id: string;
          requested_at?: string;
          requested_by: string;
          site_id?: string | null;
          status?: string;
          subject_id: string;
          subject_type: string;
          summary: string;
        };
        Update: {
          agency_id?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          id?: string;
          organization_id?: string;
          requested_at?: string;
          requested_by?: string;
          site_id?: string | null;
          status?: string;
          subject_id?: string;
          subject_type?: string;
          summary?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_approval_requests_agency_id_fkey";
            columns: ["agency_id"];
            isOneToOne: false;
            referencedRelation: "agencies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_approval_requests_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_approval_requests_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_approval_requests_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "client_approval_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      client_workspace_memberships: {
        Row: {
          created_at: string;
          organization_id: string;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          organization_id: string;
          role: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          organization_id?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_workspace_memberships_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_workspace_memberships_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      commerce_checkouts: {
        Row: {
          confirmed_at: string | null;
          created_at: string;
          currency: string;
          expires_at: string;
          id: string;
          idempotency_key: string;
          lines: NonNullable<Json>;
          organization_id: string;
          paid_at: string | null;
          provider: string;
          provider_checkout_ref: string | null;
          quote_hash: string;
          redirect_url: string | null;
          site_id: string;
          status: string;
          total_minor: number;
          widget_session_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          confirmed_at?: string | null;
          created_at?: string;
          currency: string;
          expires_at: string;
          id?: string;
          idempotency_key: string;
          lines: NonNullable<Json>;
          organization_id: string;
          paid_at?: string | null;
          provider: string;
          provider_checkout_ref?: string | null;
          quote_hash: string;
          redirect_url?: string | null;
          site_id: string;
          status?: string;
          total_minor: number;
          widget_session_id?: string | null;
        };
        Update: {
          confirmed_at?: string | null;
          created_at?: string;
          currency?: string;
          expires_at?: string;
          id?: string;
          idempotency_key?: string;
          lines?: NonNullable<Json>;
          organization_id?: string;
          paid_at?: string | null;
          provider?: string;
          provider_checkout_ref?: string | null;
          quote_hash?: string;
          redirect_url?: string | null;
          site_id?: string;
          status?: string;
          total_minor?: number;
          widget_session_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "commerce_checkouts_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commerce_checkouts_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "commerce_checkouts_widget_session_id_fkey";
            columns: ["widget_session_id"];
            isOneToOne: false;
            referencedRelation: "widget_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      commerce_identity_challenges: {
        Row: {
          attempts: number;
          code_hash: string;
          contact_hash: string;
          created_at: string;
          expires_at: string;
          id: string;
          organization_id: string;
          site_id: string;
          verified_at: string | null;
          widget_session_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          code_hash: string;
          contact_hash: string;
          created_at?: string;
          expires_at: string;
          id?: string;
          organization_id: string;
          site_id: string;
          verified_at?: string | null;
          widget_session_id: string;
        };
        Update: {
          attempts?: number;
          code_hash?: string;
          contact_hash?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          organization_id?: string;
          site_id?: string;
          verified_at?: string | null;
          widget_session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commerce_identity_challenges_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commerce_identity_challenges_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "commerce_identity_challenges_widget_session_id_fkey";
            columns: ["widget_session_id"];
            isOneToOne: false;
            referencedRelation: "widget_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      commerce_orders: {
        Row: {
          checkout_id: string | null;
          created_at: string;
          currency: string;
          customer_contact_hash: string;
          id: string;
          order_ref: string;
          organization_id: string;
          provider: string;
          site_id: string;
          status: string;
          total_minor: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          checkout_id?: string | null;
          created_at?: string;
          currency: string;
          customer_contact_hash: string;
          id?: string;
          order_ref: string;
          organization_id: string;
          provider: string;
          site_id: string;
          status: string;
          total_minor: number;
          updated_at?: string;
        };
        Update: {
          checkout_id?: string | null;
          created_at?: string;
          currency?: string;
          customer_contact_hash?: string;
          id?: string;
          order_ref?: string;
          organization_id?: string;
          provider?: string;
          site_id?: string;
          status?: string;
          total_minor?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commerce_orders_organization_id_checkout_id_fkey";
            columns: ["organization_id", "checkout_id"];
            isOneToOne: false;
            referencedRelation: "commerce_checkouts";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "commerce_orders_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commerce_orders_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      commerce_payment_events: {
        Row: {
          amount_minor: number;
          applied: string;
          checkout_id: string;
          currency: string;
          event_id: string;
          id: string;
          organization_id: string;
          outcome: string;
          provider: string;
          received_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          applied: string;
          checkout_id: string;
          currency: string;
          event_id: string;
          id?: string;
          organization_id: string;
          outcome: string;
          provider: string;
          received_at?: string;
        };
        Update: {
          amount_minor?: number;
          applied?: string;
          checkout_id?: string;
          currency?: string;
          event_id?: string;
          id?: string;
          organization_id?: string;
          outcome?: string;
          provider?: string;
          received_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commerce_payment_events_organization_id_checkout_id_fkey";
            columns: ["organization_id", "checkout_id"];
            isOneToOne: false;
            referencedRelation: "commerce_checkouts";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      connector_configs: {
        Row: {
          created_at: string;
          created_by: string | null;
          enabled: boolean;
          endpoint_url: string;
          id: string;
          kind: string;
          mapping: NonNullable<Json>;
          name: string;
          organization_id: string;
          site_id: string | null;
          token_expires_at: string | null;
          updated_at: string;
          vault_secret_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          enabled?: boolean;
          endpoint_url: string;
          id?: string;
          kind: string;
          mapping?: NonNullable<Json>;
          name: string;
          organization_id: string;
          site_id?: string | null;
          token_expires_at?: string | null;
          updated_at?: string;
          vault_secret_id: string;
          version?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          enabled?: boolean;
          endpoint_url?: string;
          id?: string;
          kind?: string;
          mapping?: NonNullable<Json>;
          name?: string;
          organization_id?: string;
          site_id?: string | null;
          token_expires_at?: string | null;
          updated_at?: string;
          vault_secret_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "connector_configs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "connector_configs_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "connector_configs_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "connector_configs_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      connector_jobs: {
        Row: {
          attempt_count: number;
          completed_at: string | null;
          connector_config_id: string;
          created_at: string;
          external_id: string | null;
          id: string;
          idempotency_key: string;
          last_error_code: string | null;
          locked_at: string | null;
          max_attempts: number;
          next_attempt_at: string;
          operation: string;
          organization_id: string;
          payload: NonNullable<Json>;
          payload_hash: string;
          qualification_id: string;
          route_decision_id: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attempt_count?: number;
          completed_at?: string | null;
          connector_config_id: string;
          created_at?: string;
          external_id?: string | null;
          id?: string;
          idempotency_key: string;
          last_error_code?: string | null;
          locked_at?: string | null;
          max_attempts?: number;
          next_attempt_at?: string;
          operation: string;
          organization_id: string;
          payload: NonNullable<Json>;
          payload_hash: string;
          qualification_id: string;
          route_decision_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          attempt_count?: number;
          completed_at?: string | null;
          connector_config_id?: string;
          created_at?: string;
          external_id?: string | null;
          id?: string;
          idempotency_key?: string;
          last_error_code?: string | null;
          locked_at?: string | null;
          max_attempts?: number;
          next_attempt_at?: string;
          operation?: string;
          organization_id?: string;
          payload?: NonNullable<Json>;
          payload_hash?: string;
          qualification_id?: string;
          route_decision_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "connector_jobs_connector_config_id_fkey";
            columns: ["connector_config_id"];
            isOneToOne: false;
            referencedRelation: "connector_configs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "connector_jobs_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "connector_jobs_qualification_id_fkey";
            columns: ["qualification_id"];
            isOneToOne: false;
            referencedRelation: "lead_qualifications";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "connector_jobs_route_decision_id_fkey";
            columns: ["route_decision_id"];
            isOneToOne: false;
            referencedRelation: "lead_route_decisions";
            referencedColumns: ["id"];
          },
        ];
      };
      connector_runs: {
        Row: {
          attempt: number;
          created_at: string;
          duration_ms: number;
          error_code: string | null;
          external_id: string | null;
          id: number;
          job_id: string;
          organization_id: string;
          outcome: string;
          response_status: number | null;
        };
        ComputedFields: never;
        Insert: {
          attempt: number;
          created_at?: string;
          duration_ms: number;
          error_code?: string | null;
          external_id?: string | null;
          id?: never;
          job_id: string;
          organization_id: string;
          outcome: string;
          response_status?: number | null;
        };
        Update: {
          attempt?: number;
          created_at?: string;
          duration_ms?: number;
          error_code?: string | null;
          external_id?: string | null;
          id?: never;
          job_id?: string;
          organization_id?: string;
          outcome?: string;
          response_status?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "connector_runs_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "connector_jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "connector_runs_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      conversation_notes: {
        Row: {
          author_user_id: string | null;
          body: string;
          conversation_id: string;
          created_at: string;
          id: string;
          organization_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_user_id?: string | null;
          body: string;
          conversation_id: string;
          created_at?: string;
          id?: string;
          organization_id: string;
        };
        Update: {
          author_user_id?: string | null;
          body?: string;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          organization_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversation_notes_author_user_id_fkey";
            columns: ["author_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversation_notes_organization_id_conversation_id_fkey";
            columns: ["organization_id", "conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      conversation_reads: {
        Row: {
          conversation_id: string;
          last_read_at: string;
          organization_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          conversation_id: string;
          last_read_at?: string;
          organization_id: string;
          user_id: string;
        };
        Update: {
          conversation_id?: string;
          last_read_at?: string;
          organization_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversation_reads_organization_id_conversation_id_fkey";
            columns: ["organization_id", "conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "conversation_reads_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      conversation_tool_events: {
        Row: {
          conversation_id: string;
          created_at: string;
          id: string;
          message_id: string | null;
          organization_id: string;
          outcome: string;
          summary: NonNullable<Json>;
          tool_name: string;
        };
        ComputedFields: never;
        Insert: {
          conversation_id: string;
          created_at?: string;
          id?: string;
          message_id?: string | null;
          organization_id: string;
          outcome: string;
          summary?: NonNullable<Json>;
          tool_name: string;
        };
        Update: {
          conversation_id?: string;
          created_at?: string;
          id?: string;
          message_id?: string | null;
          organization_id?: string;
          outcome?: string;
          summary?: NonNullable<Json>;
          tool_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversation_tool_events_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversation_tool_events_organization_id_conversation_id_fkey";
            columns: ["organization_id", "conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      conversations: {
        Row: {
          assigned_to: string | null;
          assignment_version: number;
          closed_at: string | null;
          created_at: string;
          first_human_response_at: string | null;
          handed_off_at: string | null;
          handoff_reason: string | null;
          handoff_state: string;
          id: string;
          last_message_at: string;
          lead_context: NonNullable<Json>;
          organization_id: string;
          priority: string;
          site_id: string;
          sla_due_at: string | null;
          status: string;
          summarized_through: string | null;
          summary: string | null;
          tags: string[];
          visitor_id: string;
          visitor_message_count: number;
        };
        ComputedFields: never;
        Insert: {
          assigned_to?: string | null;
          assignment_version?: number;
          closed_at?: string | null;
          created_at?: string;
          first_human_response_at?: string | null;
          handed_off_at?: string | null;
          handoff_reason?: string | null;
          handoff_state?: string;
          id?: string;
          last_message_at?: string;
          lead_context?: NonNullable<Json>;
          organization_id: string;
          priority?: string;
          site_id: string;
          sla_due_at?: string | null;
          status?: string;
          summarized_through?: string | null;
          summary?: string | null;
          tags?: string[];
          visitor_id: string;
          visitor_message_count?: number;
        };
        Update: {
          assigned_to?: string | null;
          assignment_version?: number;
          closed_at?: string | null;
          created_at?: string;
          first_human_response_at?: string | null;
          handed_off_at?: string | null;
          handoff_reason?: string | null;
          handoff_state?: string;
          id?: string;
          last_message_at?: string;
          lead_context?: NonNullable<Json>;
          organization_id?: string;
          priority?: string;
          site_id?: string;
          sla_due_at?: string | null;
          status?: string;
          summarized_through?: string | null;
          summary?: string | null;
          tags?: string[];
          visitor_id?: string;
          visitor_message_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "conversations_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversations_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "conversations_organization_id_visitor_id_fkey";
            columns: ["organization_id", "visitor_id"];
            isOneToOne: false;
            referencedRelation: "visitor_identities";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      conversion_completion_events: {
        Row: {
          created_at: string;
          id: string;
          organization_id: string;
          schema_id: string;
          schema_version_id: string;
          session_id: string;
          site_id: string;
          surface: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          organization_id: string;
          schema_id: string;
          schema_version_id: string;
          session_id: string;
          site_id: string;
          surface: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          organization_id?: string;
          schema_id?: string;
          schema_version_id?: string;
          session_id?: string;
          site_id?: string;
          surface?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversion_completion_events_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_completion_events_schema_id_fkey";
            columns: ["schema_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schemas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_completion_events_schema_version_id_fkey";
            columns: ["schema_version_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schema_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_completion_events_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: true;
            referencedRelation: "conversion_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_completion_events_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      conversion_schema_events: {
        Row: {
          action: string;
          actor_user_id: string;
          created_at: string;
          from_version_id: string | null;
          id: string;
          organization_id: string;
          schema_id: string;
          site_id: string;
          to_version_id: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_user_id: string;
          created_at?: string;
          from_version_id?: string | null;
          id?: string;
          organization_id: string;
          schema_id: string;
          site_id: string;
          to_version_id: string;
        };
        Update: {
          action?: string;
          actor_user_id?: string;
          created_at?: string;
          from_version_id?: string | null;
          id?: string;
          organization_id?: string;
          schema_id?: string;
          site_id?: string;
          to_version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversion_schema_events_actor_user_id_fkey";
            columns: ["actor_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_schema_events_from_version_id_fkey";
            columns: ["from_version_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schema_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_schema_events_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_schema_events_schema_id_fkey";
            columns: ["schema_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schemas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_schema_events_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_schema_events_to_version_id_fkey";
            columns: ["to_version_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schema_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      conversion_schema_versions: {
        Row: {
          contract_version: number;
          created_at: string;
          created_by: string;
          definition: NonNullable<Json>;
          id: string;
          organization_id: string;
          published_at: string | null;
          schema_id: string;
          site_id: string;
          state: string;
          version_number: number;
        };
        ComputedFields: never;
        Insert: {
          contract_version?: number;
          created_at?: string;
          created_by: string;
          definition: NonNullable<Json>;
          id?: string;
          organization_id: string;
          published_at?: string | null;
          schema_id: string;
          site_id: string;
          state: string;
          version_number: number;
        };
        Update: {
          contract_version?: number;
          created_at?: string;
          created_by?: string;
          definition?: NonNullable<Json>;
          id?: string;
          organization_id?: string;
          published_at?: string | null;
          schema_id?: string;
          site_id?: string;
          state?: string;
          version_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "conversion_schema_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_schema_versions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_schema_versions_schema_id_fkey";
            columns: ["schema_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schemas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_schema_versions_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      conversion_schemas: {
        Row: {
          created_at: string;
          created_by: string;
          draft_version_id: string | null;
          id: string;
          name: string;
          organization_id: string;
          published_version_id: string | null;
          site_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          draft_version_id?: string | null;
          id?: string;
          name: string;
          organization_id: string;
          published_version_id?: string | null;
          site_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          draft_version_id?: string | null;
          id?: string;
          name?: string;
          organization_id?: string;
          published_version_id?: string | null;
          site_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversion_schemas_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_schemas_draft_version_fkey";
            columns: ["draft_version_id", "id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schema_versions";
            referencedColumns: [
              "id",
              "schema_id",
              "organization_id",
              "site_id",
            ];
          },
          {
            foreignKeyName: "conversion_schemas_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_schemas_published_version_fkey";
            columns: [
              "published_version_id",
              "id",
              "organization_id",
              "site_id",
            ];
            isOneToOne: false;
            referencedRelation: "conversion_schema_versions";
            referencedColumns: [
              "id",
              "schema_id",
              "organization_id",
              "site_id",
            ];
          },
          {
            foreignKeyName: "conversion_schemas_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      conversion_session_fields: {
        Row: {
          confidence: number;
          confirmed_at: string | null;
          field_id: string;
          organization_id: string;
          session_id: string;
          site_id: string;
          source: string;
          status: string;
          updated_at: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          confidence: number;
          confirmed_at?: string | null;
          field_id: string;
          organization_id: string;
          session_id: string;
          site_id: string;
          source: string;
          status: string;
          updated_at?: string;
          value: NonNullable<Json>;
        };
        Update: {
          confidence?: number;
          confirmed_at?: string | null;
          field_id?: string;
          organization_id?: string;
          session_id?: string;
          site_id?: string;
          source?: string;
          status?: string;
          updated_at?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "conversion_session_fields_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_session_fields_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "conversion_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_session_fields_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      conversion_sessions: {
        Row: {
          answers: Json | null;
          consent_receipts: Json | null;
          conversation_id: string | null;
          created_at: string;
          id: string;
          organization_id: string;
          schema_id: string;
          schema_version_id: string;
          site_id: string;
          status: string;
          submitted_at: string | null;
          surface: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: Json | null;
          consent_receipts?: Json | null;
          conversation_id?: string | null;
          created_at?: string;
          id?: string;
          organization_id: string;
          schema_id: string;
          schema_version_id: string;
          site_id: string;
          status?: string;
          submitted_at?: string | null;
          surface?: string | null;
          updated_at?: string;
        };
        Update: {
          answers?: Json | null;
          consent_receipts?: Json | null;
          conversation_id?: string | null;
          created_at?: string;
          id?: string;
          organization_id?: string;
          schema_id?: string;
          schema_version_id?: string;
          site_id?: string;
          status?: string;
          submitted_at?: string | null;
          surface?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversion_sessions_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_sessions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_sessions_schema_id_fkey";
            columns: ["schema_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schemas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_sessions_schema_version_id_fkey";
            columns: ["schema_version_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schema_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversion_sessions_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_conflicts: {
        Row: {
          created_at: string;
          field_scope: string;
          id: number;
          losing_event_id: string;
          opportunity_id: string;
          organization_id: string;
          resolution: string;
          winning_event_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          field_scope: string;
          id?: never;
          losing_event_id: string;
          opportunity_id: string;
          organization_id: string;
          resolution: string;
          winning_event_id: string;
        };
        Update: {
          created_at?: string;
          field_scope?: string;
          id?: never;
          losing_event_id?: string;
          opportunity_id?: string;
          organization_id?: string;
          resolution?: string;
          winning_event_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "crm_conflicts_losing_event_id_fkey";
            columns: ["losing_event_id"];
            isOneToOne: false;
            referencedRelation: "crm_outcome_events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_conflicts_opportunity_id_fkey";
            columns: ["opportunity_id"];
            isOneToOne: false;
            referencedRelation: "crm_opportunities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_conflicts_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_conflicts_winning_event_id_fkey";
            columns: ["winning_event_id"];
            isOneToOne: false;
            referencedRelation: "crm_outcome_events";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_lost_reasons: {
        Row: {
          connector_config_id: string | null;
          connector_scope: string | null;
          created_at: string;
          external_code: string;
          id: string;
          label: string;
          organization_id: string;
        };
        ComputedFields: never;
        Insert: {
          connector_config_id?: string | null;
          connector_scope?: never;
          created_at?: string;
          external_code: string;
          id?: string;
          label: string;
          organization_id: string;
        };
        Update: {
          connector_config_id?: string | null;
          connector_scope?: never;
          created_at?: string;
          external_code?: string;
          id?: string;
          label?: string;
          organization_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "crm_lost_reasons_connector_config_id_fkey";
            columns: ["connector_config_id"];
            isOneToOne: false;
            referencedRelation: "connector_configs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_lost_reasons_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_opportunities: {
        Row: {
          canonical_outcome_event_id: string | null;
          canonical_revenue_event_id: string | null;
          canonical_stage_event_id: string | null;
          closed_at: string | null;
          connector_config_id: string | null;
          connector_scope: string | null;
          created_at: string;
          currency: string | null;
          current_stage_key: string | null;
          current_stage_name: string | null;
          external_id: string;
          id: string;
          last_crm_sync_at: string | null;
          lead_id: string | null;
          lost_reason_id: string | null;
          opened_at: string | null;
          organization_id: string;
          outcome: string | null;
          qualification_id: string | null;
          revenue_minor: number | null;
          schema_version_id: string | null;
          session_id: string | null;
          site_id: string;
          sync_status: string;
          updated_at: string;
          variant_key: string | null;
        };
        ComputedFields: never;
        Insert: {
          canonical_outcome_event_id?: string | null;
          canonical_revenue_event_id?: string | null;
          canonical_stage_event_id?: string | null;
          closed_at?: string | null;
          connector_config_id?: string | null;
          connector_scope?: never;
          created_at?: string;
          currency?: string | null;
          current_stage_key?: string | null;
          current_stage_name?: string | null;
          external_id: string;
          id?: string;
          last_crm_sync_at?: string | null;
          lead_id?: string | null;
          lost_reason_id?: string | null;
          opened_at?: string | null;
          organization_id: string;
          outcome?: string | null;
          qualification_id?: string | null;
          revenue_minor?: number | null;
          schema_version_id?: string | null;
          session_id?: string | null;
          site_id: string;
          sync_status?: string;
          updated_at?: string;
          variant_key?: string | null;
        };
        Update: {
          canonical_outcome_event_id?: string | null;
          canonical_revenue_event_id?: string | null;
          canonical_stage_event_id?: string | null;
          closed_at?: string | null;
          connector_config_id?: string | null;
          connector_scope?: never;
          created_at?: string;
          currency?: string | null;
          current_stage_key?: string | null;
          current_stage_name?: string | null;
          external_id?: string;
          id?: string;
          last_crm_sync_at?: string | null;
          lead_id?: string | null;
          lost_reason_id?: string | null;
          opened_at?: string | null;
          organization_id?: string;
          outcome?: string | null;
          qualification_id?: string | null;
          revenue_minor?: number | null;
          schema_version_id?: string | null;
          session_id?: string | null;
          site_id?: string;
          sync_status?: string;
          updated_at?: string;
          variant_key?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "crm_opportunities_canonical_outcome_event_id_fkey";
            columns: ["canonical_outcome_event_id"];
            isOneToOne: false;
            referencedRelation: "crm_outcome_events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_opportunities_canonical_revenue_event_id_fkey";
            columns: ["canonical_revenue_event_id"];
            isOneToOne: false;
            referencedRelation: "crm_outcome_events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_opportunities_canonical_stage_event_id_fkey";
            columns: ["canonical_stage_event_id"];
            isOneToOne: false;
            referencedRelation: "crm_outcome_events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_opportunities_connector_config_id_fkey";
            columns: ["connector_config_id"];
            isOneToOne: false;
            referencedRelation: "connector_configs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_opportunities_lost_reason_id_organization_id_fkey";
            columns: ["lost_reason_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "crm_lost_reasons";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "crm_opportunities_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_opportunities_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "crm_opportunities_qualification_id_fkey";
            columns: ["qualification_id"];
            isOneToOne: false;
            referencedRelation: "lead_qualifications";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_opportunities_schema_version_id_fkey";
            columns: ["schema_version_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schema_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_opportunities_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_outcome_events: {
        Row: {
          actor_user_id: string | null;
          currency: string | null;
          event_kind: string;
          id: string;
          ingested_at: string;
          lost_reason_id: string | null;
          manual_override: boolean;
          occurred_at: string;
          opportunity_id: string;
          organization_id: string;
          outcome: string | null;
          payload_hash: string;
          precedence: number;
          revenue_minor: number | null;
          source: string;
          stage_key: string | null;
          stage_name: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor_user_id?: string | null;
          currency?: string | null;
          event_kind: string;
          id: string;
          ingested_at?: string;
          lost_reason_id?: string | null;
          manual_override?: boolean;
          occurred_at: string;
          opportunity_id: string;
          organization_id: string;
          outcome?: string | null;
          payload_hash: string;
          precedence: number;
          revenue_minor?: number | null;
          source: string;
          stage_key?: string | null;
          stage_name?: string | null;
        };
        Update: {
          actor_user_id?: string | null;
          currency?: string | null;
          event_kind?: string;
          id?: string;
          ingested_at?: string;
          lost_reason_id?: string | null;
          manual_override?: boolean;
          occurred_at?: string;
          opportunity_id?: string;
          organization_id?: string;
          outcome?: string | null;
          payload_hash?: string;
          precedence?: number;
          revenue_minor?: number | null;
          source?: string;
          stage_key?: string | null;
          stage_name?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "crm_outcome_events_lost_reason_id_organization_id_fkey";
            columns: ["lost_reason_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "crm_lost_reasons";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "crm_outcome_events_opportunity_id_organization_id_fkey";
            columns: ["opportunity_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "crm_opportunities";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "crm_outcome_events_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_sync_states: {
        Row: {
          connector_config_id: string | null;
          connector_scope: string | null;
          id: string;
          last_attempt_at: string | null;
          last_error_code: string | null;
          last_event_at: string | null;
          last_success_at: string | null;
          organization_id: string;
          received_count: number;
          site_id: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          connector_config_id?: string | null;
          connector_scope?: never;
          id?: string;
          last_attempt_at?: string | null;
          last_error_code?: string | null;
          last_event_at?: string | null;
          last_success_at?: string | null;
          organization_id: string;
          received_count?: number;
          site_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          connector_config_id?: string | null;
          connector_scope?: never;
          id?: string;
          last_attempt_at?: string | null;
          last_error_code?: string | null;
          last_event_at?: string | null;
          last_success_at?: string | null;
          organization_id?: string;
          received_count?: number;
          site_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "crm_sync_states_connector_config_id_fkey";
            columns: ["connector_config_id"];
            isOneToOne: false;
            referencedRelation: "connector_configs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_sync_states_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_sync_states_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "crm_sync_states_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      data_subject_export_links: {
        Row: {
          created_at: string;
          created_by: string | null;
          download_count: number;
          expires_at: string;
          id: string;
          max_downloads: number;
          organization_id: string;
          request_id: string;
          revoked_at: string | null;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          download_count?: number;
          expires_at: string;
          id?: string;
          max_downloads?: number;
          organization_id: string;
          request_id: string;
          revoked_at?: string | null;
          token_hash: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          download_count?: number;
          expires_at?: string;
          id?: string;
          max_downloads?: number;
          organization_id?: string;
          request_id?: string;
          revoked_at?: string | null;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "data_subject_export_links_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "data_subject_export_links_organization_id_request_id_fkey";
            columns: ["organization_id", "request_id"];
            isOneToOne: false;
            referencedRelation: "data_subject_requests";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      data_subject_requests: {
        Row: {
          completed_at: string | null;
          completed_by: string | null;
          contact_hash: string | null;
          created_by: string | null;
          due_at: string;
          id: string;
          kind: string;
          organization_id: string;
          received_at: string;
          rejection_reason: string | null;
          result: NonNullable<Json>;
          status: string;
          subject_conversion_session_ids: string[];
          subject_visitor_ids: string[];
          verification_method: string | null;
          verified_at: string | null;
          verified_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          completed_by?: string | null;
          contact_hash?: string | null;
          created_by?: string | null;
          due_at?: string;
          id?: string;
          kind: string;
          organization_id: string;
          received_at?: string;
          rejection_reason?: string | null;
          result?: NonNullable<Json>;
          status?: string;
          subject_conversion_session_ids?: string[];
          subject_visitor_ids?: string[];
          verification_method?: string | null;
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Update: {
          completed_at?: string | null;
          completed_by?: string | null;
          contact_hash?: string | null;
          created_by?: string | null;
          due_at?: string;
          id?: string;
          kind?: string;
          organization_id?: string;
          received_at?: string;
          rejection_reason?: string | null;
          result?: NonNullable<Json>;
          status?: string;
          subject_conversion_session_ids?: string[];
          subject_visitor_ids?: string[];
          verification_method?: string | null;
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "data_subject_requests_completed_by_fkey";
            columns: ["completed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "data_subject_requests_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "data_subject_requests_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "data_subject_requests_verified_by_fkey";
            columns: ["verified_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      documents: {
        Row: {
          byte_size: number;
          canonical_url: string | null;
          content_sha256: string;
          created_at: string;
          id: string;
          malware_status: string;
          mime_type: string;
          organization_id: string;
          page_reference: string | null;
          raw_delete_claimed_at: string | null;
          raw_deleted_at: string | null;
          raw_retention_until: string | null;
          site_id: string;
          source_id: string;
          storage_bucket: string | null;
          storage_path: string | null;
          title: string;
          version_id: string;
        };
        ComputedFields: never;
        Insert: {
          byte_size: number;
          canonical_url?: string | null;
          content_sha256: string;
          created_at?: string;
          id?: string;
          malware_status?: string;
          mime_type: string;
          organization_id: string;
          page_reference?: string | null;
          raw_delete_claimed_at?: string | null;
          raw_deleted_at?: string | null;
          raw_retention_until?: string | null;
          site_id: string;
          source_id: string;
          storage_bucket?: string | null;
          storage_path?: string | null;
          title: string;
          version_id: string;
        };
        Update: {
          byte_size?: number;
          canonical_url?: string | null;
          content_sha256?: string;
          created_at?: string;
          id?: string;
          malware_status?: string;
          mime_type?: string;
          organization_id?: string;
          page_reference?: string | null;
          raw_delete_claimed_at?: string | null;
          raw_deleted_at?: string | null;
          raw_retention_until?: string | null;
          site_id?: string;
          source_id?: string;
          storage_bucket?: string | null;
          storage_path?: string | null;
          title?: string;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "documents_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "documents_organization_id_source_id_fkey";
            columns: ["organization_id", "source_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_sources";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "documents_organization_id_version_id_fkey";
            columns: ["organization_id", "version_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_versions";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      domains: {
        Row: {
          allow_subdomains: boolean;
          created_at: string;
          environment: string;
          expires_at: string | null;
          hostname: string;
          id: string;
          is_primary: boolean;
          organization_id: string;
          site_id: string;
          verification_method: string | null;
          verification_token: string;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          allow_subdomains?: boolean;
          created_at?: string;
          environment?: string;
          expires_at?: string | null;
          hostname: string;
          id?: string;
          is_primary?: boolean;
          organization_id: string;
          site_id: string;
          verification_method?: string | null;
          verification_token?: string;
          verified_at?: string | null;
        };
        Update: {
          allow_subdomains?: boolean;
          created_at?: string;
          environment?: string;
          expires_at?: string | null;
          hostname?: string;
          id?: string;
          is_primary?: boolean;
          organization_id?: string;
          site_id?: string;
          verification_method?: string | null;
          verification_token?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "domains_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      entitlement_overrides: {
        Row: {
          created_at: string;
          expires_at: string | null;
          grace_amount: number | null;
          hard_limit: number | null;
          id: string;
          metric: string;
          organization_id: string;
          reason_code: string;
          revoked_at: string | null;
          soft_limit: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string | null;
          grace_amount?: number | null;
          hard_limit?: number | null;
          id?: string;
          metric: string;
          organization_id: string;
          reason_code: string;
          revoked_at?: string | null;
          soft_limit?: number | null;
        };
        Update: {
          created_at?: string;
          expires_at?: string | null;
          grace_amount?: number | null;
          hard_limit?: number | null;
          id?: string;
          metric?: string;
          organization_id?: string;
          reason_code?: string;
          revoked_at?: string | null;
          soft_limit?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "entitlement_overrides_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      experiment_assignments: {
        Row: {
          assigned_at: string;
          bucket: number;
          experiment_id: string;
          id: string;
          organization_id: string;
          site_id: string;
          subject_id: string;
          subject_kind: string;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_at?: string;
          bucket: number;
          experiment_id: string;
          id?: string;
          organization_id: string;
          site_id: string;
          subject_id: string;
          subject_kind: string;
          variant_id: string;
        };
        Update: {
          assigned_at?: string;
          bucket?: number;
          experiment_id?: string;
          id?: string;
          organization_id?: string;
          site_id?: string;
          subject_id?: string;
          subject_kind?: string;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "experiment_assignments_experiment_id_organization_id_fkey";
            columns: ["experiment_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "experiments";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "experiment_assignments_variant_id_experiment_id_fkey";
            columns: ["variant_id", "experiment_id"];
            isOneToOne: false;
            referencedRelation: "experiment_variants";
            referencedColumns: ["id", "experiment_id"];
          },
        ];
      };
      experiment_conversions: {
        Row: {
          assignment_id: string;
          currency: string | null;
          experiment_id: string;
          id: number;
          metric: string;
          occurred_at: string;
          organization_id: string;
          recorded_at: string;
          source: string;
          source_ref: string;
          value_minor: number | null;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          currency?: string | null;
          experiment_id: string;
          id?: never;
          metric: string;
          occurred_at: string;
          organization_id: string;
          recorded_at?: string;
          source: string;
          source_ref: string;
          value_minor?: number | null;
          variant_id: string;
        };
        Update: {
          assignment_id?: string;
          currency?: string | null;
          experiment_id?: string;
          id?: never;
          metric?: string;
          occurred_at?: string;
          organization_id?: string;
          recorded_at?: string;
          source?: string;
          source_ref?: string;
          value_minor?: number | null;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "experiment_conversions_assignment_id_experiment_id_variant_fkey";
            columns: ["assignment_id", "experiment_id", "variant_id"];
            isOneToOne: false;
            referencedRelation: "experiment_assignments";
            referencedColumns: ["id", "experiment_id", "variant_id"];
          },
          {
            foreignKeyName: "experiment_conversions_experiment_id_organization_id_fkey";
            columns: ["experiment_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "experiments";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      experiment_decisions: {
        Row: {
          action: string;
          actor_user_id: string | null;
          created_at: string;
          experiment_id: string;
          id: number;
          note: string | null;
          organization_id: string;
          sample_snapshot: NonNullable<Json>;
          variant_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_user_id?: string | null;
          created_at?: string;
          experiment_id: string;
          id?: never;
          note?: string | null;
          organization_id: string;
          sample_snapshot?: NonNullable<Json>;
          variant_id?: string | null;
        };
        Update: {
          action?: string;
          actor_user_id?: string | null;
          created_at?: string;
          experiment_id?: string;
          id?: never;
          note?: string | null;
          organization_id?: string;
          sample_snapshot?: NonNullable<Json>;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "experiment_decisions_experiment_id_organization_id_fkey";
            columns: ["experiment_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "experiments";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      experiment_exposures: {
        Row: {
          assignment_id: string;
          experiment_id: string;
          exposed_at: string;
          id: number;
          organization_id: string;
          session_id: string;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          experiment_id: string;
          exposed_at?: string;
          id?: never;
          organization_id: string;
          session_id: string;
          variant_id: string;
        };
        Update: {
          assignment_id?: string;
          experiment_id?: string;
          exposed_at?: string;
          id?: never;
          organization_id?: string;
          session_id?: string;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "experiment_exposures_assignment_id_experiment_id_variant_i_fkey";
            columns: ["assignment_id", "experiment_id", "variant_id"];
            isOneToOne: false;
            referencedRelation: "experiment_assignments";
            referencedColumns: ["id", "experiment_id", "variant_id"];
          },
          {
            foreignKeyName: "experiment_exposures_experiment_id_organization_id_fkey";
            columns: ["experiment_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "experiments";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      experiment_variants: {
        Row: {
          config: NonNullable<Json>;
          created_at: string;
          experiment_id: string;
          id: string;
          is_control: boolean;
          name: string;
          organization_id: string;
          variant_key: string;
          weight: number;
        };
        ComputedFields: never;
        Insert: {
          config?: NonNullable<Json>;
          created_at?: string;
          experiment_id: string;
          id?: string;
          is_control?: boolean;
          name: string;
          organization_id: string;
          variant_key: string;
          weight: number;
        };
        Update: {
          config?: NonNullable<Json>;
          created_at?: string;
          experiment_id?: string;
          id?: string;
          is_control?: boolean;
          name?: string;
          organization_id?: string;
          variant_key?: string;
          weight?: number;
        };
        Relationships: [
          {
            foreignKeyName: "experiment_variants_experiment_id_organization_id_fkey";
            columns: ["experiment_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "experiments";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      experiments: {
        Row: {
          assignment_salt: string;
          config_hash: string | null;
          created_at: string;
          created_by: string | null;
          ended_at: string | null;
          experiment_key: string;
          hypothesis: string;
          id: string;
          min_sample_per_variant: number;
          name: string;
          organization_id: string;
          paused_at: string | null;
          primary_metric: string;
          rollback_reason: string | null;
          schema_id: string | null;
          secondary_metrics: string[];
          site_id: string;
          started_at: string | null;
          status: string;
          target_field_key: string;
          updated_at: string;
          version: number;
          winner_approved_at: string | null;
          winner_approved_by: string | null;
          winner_note: string | null;
          winner_variant_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          assignment_salt?: string;
          config_hash?: string | null;
          created_at?: string;
          created_by?: string | null;
          ended_at?: string | null;
          experiment_key: string;
          hypothesis?: string;
          id?: string;
          min_sample_per_variant?: number;
          name: string;
          organization_id: string;
          paused_at?: string | null;
          primary_metric: string;
          rollback_reason?: string | null;
          schema_id?: string | null;
          secondary_metrics?: string[];
          site_id: string;
          started_at?: string | null;
          status?: string;
          target_field_key: string;
          updated_at?: string;
          version?: number;
          winner_approved_at?: string | null;
          winner_approved_by?: string | null;
          winner_note?: string | null;
          winner_variant_id?: string | null;
        };
        Update: {
          assignment_salt?: string;
          config_hash?: string | null;
          created_at?: string;
          created_by?: string | null;
          ended_at?: string | null;
          experiment_key?: string;
          hypothesis?: string;
          id?: string;
          min_sample_per_variant?: number;
          name?: string;
          organization_id?: string;
          paused_at?: string | null;
          primary_metric?: string;
          rollback_reason?: string | null;
          schema_id?: string | null;
          secondary_metrics?: string[];
          site_id?: string;
          started_at?: string | null;
          status?: string;
          target_field_key?: string;
          updated_at?: string;
          version?: number;
          winner_approved_at?: string | null;
          winner_approved_by?: string | null;
          winner_note?: string | null;
          winner_variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "experiments_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "experiments_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "experiments_schema_id_organization_id_site_id_fkey";
            columns: ["schema_id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schemas";
            referencedColumns: ["id", "organization_id", "site_id"];
          },
          {
            foreignKeyName: "experiments_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "experiments_winner_variant_id_id_fkey";
            columns: ["winner_variant_id", "id"];
            isOneToOne: false;
            referencedRelation: "experiment_variants";
            referencedColumns: ["id", "experiment_id"];
          },
        ];
      };
      external_appointments: {
        Row: {
          connector_config_id: string;
          created_at: string;
          external_id: string;
          id: string;
          job_id: string;
          organization_id: string;
          qualification_id: string;
          slot_id: string;
          starts_at: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          connector_config_id: string;
          created_at?: string;
          external_id: string;
          id?: string;
          job_id: string;
          organization_id: string;
          qualification_id: string;
          slot_id: string;
          starts_at: string;
          status?: string;
        };
        Update: {
          connector_config_id?: string;
          created_at?: string;
          external_id?: string;
          id?: string;
          job_id?: string;
          organization_id?: string;
          qualification_id?: string;
          slot_id?: string;
          starts_at?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "external_appointments_connector_config_id_fkey";
            columns: ["connector_config_id"];
            isOneToOne: false;
            referencedRelation: "connector_configs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "external_appointments_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: true;
            referencedRelation: "connector_jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "external_appointments_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "external_appointments_qualification_id_fkey";
            columns: ["qualification_id"];
            isOneToOne: false;
            referencedRelation: "lead_qualifications";
            referencedColumns: ["id"];
          },
        ];
      };
      external_lead_links: {
        Row: {
          connector_config_id: string;
          created_at: string;
          external_id: string;
          id: string;
          organization_id: string;
          qualification_id: string;
          source: string;
          target_kind: string;
        };
        ComputedFields: never;
        Insert: {
          connector_config_id: string;
          created_at?: string;
          external_id: string;
          id?: string;
          organization_id: string;
          qualification_id: string;
          source: string;
          target_kind: string;
        };
        Update: {
          connector_config_id?: string;
          created_at?: string;
          external_id?: string;
          id?: string;
          organization_id?: string;
          qualification_id?: string;
          source?: string;
          target_kind?: string;
        };
        Relationships: [
          {
            foreignKeyName: "external_lead_links_connector_config_id_fkey";
            columns: ["connector_config_id"];
            isOneToOne: false;
            referencedRelation: "connector_configs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "external_lead_links_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "external_lead_links_qualification_id_fkey";
            columns: ["qualification_id"];
            isOneToOne: false;
            referencedRelation: "lead_qualifications";
            referencedColumns: ["id"];
          },
        ];
      };
      flow_canvas_overlays: {
        Row: {
          created_at: string;
          created_by: string;
          layout: NonNullable<Json>;
          organization_id: string;
          schema_id: string;
          site_id: string;
          version_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          layout: NonNullable<Json>;
          organization_id: string;
          schema_id: string;
          site_id: string;
          version_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          layout?: NonNullable<Json>;
          organization_id?: string;
          schema_id?: string;
          site_id?: string;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "flow_canvas_overlays_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_canvas_overlays_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_canvas_overlays_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_canvas_overlays_version_id_schema_id_organization_id__fkey";
            columns: ["version_id", "schema_id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schema_versions";
            referencedColumns: [
              "id",
              "schema_id",
              "organization_id",
              "site_id",
            ];
          },
        ];
      };
      flow_template_clones: {
        Row: {
          created_at: string;
          created_by: string;
          id: string;
          organization_id: string;
          schema_id: string;
          site_id: string;
          template_id: string;
          template_version: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          id?: string;
          organization_id: string;
          schema_id: string;
          site_id: string;
          template_id: string;
          template_version: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          organization_id?: string;
          schema_id?: string;
          site_id?: string;
          template_id?: string;
          template_version?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "flow_template_clones_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_template_clones_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_template_clones_schema_id_fkey";
            columns: ["schema_id"];
            isOneToOne: true;
            referencedRelation: "conversion_schemas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_template_clones_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_template_clones_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "flow_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      flow_template_events: {
        Row: {
          action: string;
          actor_user_id: string;
          created_at: string;
          id: string;
          organization_id: string | null;
          template_id: string;
          version: number | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_user_id: string;
          created_at?: string;
          id?: string;
          organization_id?: string | null;
          template_id: string;
          version?: number | null;
        };
        Update: {
          action?: string;
          actor_user_id?: string;
          created_at?: string;
          id?: string;
          organization_id?: string | null;
          template_id?: string;
          version?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "flow_template_events_actor_user_id_fkey";
            columns: ["actor_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_template_events_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_template_events_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "flow_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      flow_template_versions: {
        Row: {
          content_hash: string;
          created_at: string;
          created_by: string;
          definition: NonNullable<Json>;
          id: string;
          layout: NonNullable<Json>;
          owner_organization_id: string;
          published_at: string | null;
          review_note: string | null;
          review_status: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          scan_findings: NonNullable<Json>;
          scan_status: string;
          template_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          content_hash: string;
          created_at?: string;
          created_by: string;
          definition: NonNullable<Json>;
          id?: string;
          layout: NonNullable<Json>;
          owner_organization_id: string;
          published_at?: string | null;
          review_note?: string | null;
          review_status: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          scan_findings?: NonNullable<Json>;
          scan_status: string;
          template_id: string;
          version: number;
        };
        Update: {
          content_hash?: string;
          created_at?: string;
          created_by?: string;
          definition?: NonNullable<Json>;
          id?: string;
          layout?: NonNullable<Json>;
          owner_organization_id?: string;
          published_at?: string | null;
          review_note?: string | null;
          review_status?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          scan_findings?: NonNullable<Json>;
          scan_status?: string;
          template_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "flow_template_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_template_versions_owner_organization_id_fkey";
            columns: ["owner_organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_template_versions_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_template_versions_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "flow_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      flow_templates: {
        Row: {
          created_at: string;
          created_by: string;
          description: string;
          id: string;
          latest_version: number;
          name: string;
          owner_organization_id: string;
          partner_name: string | null;
          partner_url: string | null;
          published_version: number | null;
          updated_at: string;
          visibility: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          description?: string;
          id?: string;
          latest_version?: number;
          name: string;
          owner_organization_id: string;
          partner_name?: string | null;
          partner_url?: string | null;
          published_version?: number | null;
          updated_at?: string;
          visibility: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          description?: string;
          id?: string;
          latest_version?: number;
          name?: string;
          owner_organization_id?: string;
          partner_name?: string | null;
          partner_url?: string | null;
          published_version?: number | null;
          updated_at?: string;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "flow_templates_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_templates_owner_organization_id_fkey";
            columns: ["owner_organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      improvement_proposal_events: {
        Row: {
          action: string;
          actor_user_id: string;
          created_at: string;
          details: NonNullable<Json>;
          id: string;
          note: string | null;
          organization_id: string;
          proposal_id: string;
          site_id: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_user_id: string;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: string;
          note?: string | null;
          organization_id: string;
          proposal_id: string;
          site_id: string;
        };
        Update: {
          action?: string;
          actor_user_id?: string;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: string;
          note?: string | null;
          organization_id?: string;
          proposal_id?: string;
          site_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "improvement_proposal_events_actor_user_id_fkey";
            columns: ["actor_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "improvement_proposal_events_proposal_id_organization_id_si_fkey";
            columns: ["proposal_id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "improvement_proposals";
            referencedColumns: ["id", "organization_id", "site_id"];
          },
        ];
      };
      improvement_proposals: {
        Row: {
          acknowledged_risks: string[];
          base_version_id: string | null;
          content_hash: string;
          created_at: string;
          created_by: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          diff: NonNullable<Json>;
          evidence: NonNullable<Json>;
          generator: NonNullable<Json>;
          id: string;
          organization_id: string;
          origin: string;
          previous_published_version_id: string | null;
          prompt_text: string | null;
          proposed_definition: NonNullable<Json>;
          proposed_result_template: Json | null;
          proposed_rubric: Json | null;
          published_version_id: string | null;
          quality: NonNullable<Json>;
          risk_flags: NonNullable<Json>;
          rolled_back_at: string | null;
          rolled_back_by: string | null;
          schema_id: string | null;
          schema_name: string;
          site_id: string;
          status: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          acknowledged_risks?: string[];
          base_version_id?: string | null;
          content_hash: string;
          created_at?: string;
          created_by: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          diff: NonNullable<Json>;
          evidence?: NonNullable<Json>;
          generator: NonNullable<Json>;
          id?: string;
          organization_id: string;
          origin: string;
          previous_published_version_id?: string | null;
          prompt_text?: string | null;
          proposed_definition: NonNullable<Json>;
          proposed_result_template?: Json | null;
          proposed_rubric?: Json | null;
          published_version_id?: string | null;
          quality: NonNullable<Json>;
          risk_flags: NonNullable<Json>;
          rolled_back_at?: string | null;
          rolled_back_by?: string | null;
          schema_id?: string | null;
          schema_name: string;
          site_id: string;
          status?: string;
          title: string;
        };
        Update: {
          acknowledged_risks?: string[];
          base_version_id?: string | null;
          content_hash?: string;
          created_at?: string;
          created_by?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          diff?: NonNullable<Json>;
          evidence?: NonNullable<Json>;
          generator?: NonNullable<Json>;
          id?: string;
          organization_id?: string;
          origin?: string;
          previous_published_version_id?: string | null;
          prompt_text?: string | null;
          proposed_definition?: NonNullable<Json>;
          proposed_result_template?: Json | null;
          proposed_rubric?: Json | null;
          published_version_id?: string | null;
          quality?: NonNullable<Json>;
          risk_flags?: NonNullable<Json>;
          rolled_back_at?: string | null;
          rolled_back_by?: string | null;
          schema_id?: string | null;
          schema_name?: string;
          site_id?: string;
          status?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "improvement_proposals_base_version_id_fkey";
            columns: ["base_version_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schema_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "improvement_proposals_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "improvement_proposals_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "improvement_proposals_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "improvement_proposals_previous_published_version_id_fkey";
            columns: ["previous_published_version_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schema_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "improvement_proposals_published_version_id_fkey";
            columns: ["published_version_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schema_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "improvement_proposals_rolled_back_by_fkey";
            columns: ["rolled_back_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "improvement_proposals_schema_id_fkey";
            columns: ["schema_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schemas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "improvement_proposals_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      inbox_notification_outbox: {
        Row: {
          attempt_count: number;
          claimed_at: string | null;
          conversation_id: string;
          created_at: string;
          delivered_at: string | null;
          id: string;
          last_error_code: string | null;
          organization_id: string;
          recipient_email: string;
          recipient_user_id: string | null;
          scheduled_at: string;
          template: string;
        };
        ComputedFields: never;
        Insert: {
          attempt_count?: number;
          claimed_at?: string | null;
          conversation_id: string;
          created_at?: string;
          delivered_at?: string | null;
          id?: string;
          last_error_code?: string | null;
          organization_id: string;
          recipient_email: string;
          recipient_user_id?: string | null;
          scheduled_at?: string;
          template: string;
        };
        Update: {
          attempt_count?: number;
          claimed_at?: string | null;
          conversation_id?: string;
          created_at?: string;
          delivered_at?: string | null;
          id?: string;
          last_error_code?: string | null;
          organization_id?: string;
          recipient_email?: string;
          recipient_user_id?: string | null;
          scheduled_at?: string;
          template?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inbox_notification_outbox_organization_id_conversation_id_fkey";
            columns: ["organization_id", "conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "inbox_notification_outbox_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inbox_notification_outbox_recipient_user_id_fkey";
            columns: ["recipient_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ingestion_jobs: {
        Row: {
          attempt_count: number;
          created_at: string;
          finished_at: string | null;
          id: string;
          idempotency_key: string;
          last_error_code: string | null;
          max_attempts: number;
          next_attempt_at: string | null;
          organization_id: string;
          progress: number;
          queue_message_id: number | null;
          site_id: string;
          source_id: string;
          started_at: string | null;
          status: string;
          updated_at: string;
          version_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempt_count?: number;
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          idempotency_key: string;
          last_error_code?: string | null;
          max_attempts?: number;
          next_attempt_at?: string | null;
          organization_id: string;
          progress?: number;
          queue_message_id?: number | null;
          site_id: string;
          source_id: string;
          started_at?: string | null;
          status?: string;
          updated_at?: string;
          version_id: string;
        };
        Update: {
          attempt_count?: number;
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          idempotency_key?: string;
          last_error_code?: string | null;
          max_attempts?: number;
          next_attempt_at?: string | null;
          organization_id?: string;
          progress?: number;
          queue_message_id?: number | null;
          site_id?: string;
          source_id?: string;
          started_at?: string | null;
          status?: string;
          updated_at?: string;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ingestion_jobs_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "ingestion_jobs_organization_id_source_id_fkey";
            columns: ["organization_id", "source_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_sources";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "ingestion_jobs_organization_id_version_id_fkey";
            columns: ["organization_id", "version_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_versions";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      instant_result_deliveries: {
        Row: {
          channel: string;
          consent_purpose: string | null;
          consent_source: string | null;
          consent_text_version: string | null;
          consented_at: string | null;
          created_at: string;
          delivered_at: string | null;
          id: string;
          organization_id: string;
          recipient_hash: string | null;
          result_id: string;
          site_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          channel: string;
          consent_purpose?: string | null;
          consent_source?: string | null;
          consent_text_version?: string | null;
          consented_at?: string | null;
          created_at?: string;
          delivered_at?: string | null;
          id?: string;
          organization_id: string;
          recipient_hash?: string | null;
          result_id: string;
          site_id: string;
          status?: string;
        };
        Update: {
          channel?: string;
          consent_purpose?: string | null;
          consent_source?: string | null;
          consent_text_version?: string | null;
          consented_at?: string | null;
          created_at?: string;
          delivered_at?: string | null;
          id?: string;
          organization_id?: string;
          recipient_hash?: string | null;
          result_id?: string;
          site_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "instant_result_deliveries_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "instant_result_deliveries_result_id_fkey";
            columns: ["result_id"];
            isOneToOne: false;
            referencedRelation: "instant_results";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "instant_result_deliveries_result_id_organization_id_site_i_fkey";
            columns: ["result_id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "instant_results";
            referencedColumns: ["id", "organization_id", "site_id"];
          },
          {
            foreignKeyName: "instant_result_deliveries_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      instant_result_shares: {
        Row: {
          created_at: string;
          expires_at: string;
          id: string;
          organization_id: string;
          result_id: string;
          revoked_at: string | null;
          site_id: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at: string;
          id?: string;
          organization_id: string;
          result_id: string;
          revoked_at?: string | null;
          site_id: string;
          token_hash: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          id?: string;
          organization_id?: string;
          result_id?: string;
          revoked_at?: string | null;
          site_id?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "instant_result_shares_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "instant_result_shares_result_id_fkey";
            columns: ["result_id"];
            isOneToOne: false;
            referencedRelation: "instant_results";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "instant_result_shares_result_id_organization_id_site_id_fkey";
            columns: ["result_id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "instant_results";
            referencedColumns: ["id", "organization_id", "site_id"];
          },
          {
            foreignKeyName: "instant_result_shares_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      instant_results: {
        Row: {
          ai_narrative: string;
          assumptions: NonNullable<Json>;
          created_at: string;
          deterministic_sections: NonNullable<Json>;
          disclaimer: string;
          id: string;
          minimized_inputs: NonNullable<Json>;
          organization_id: string;
          session_id: string;
          site_id: string;
          sources: NonNullable<Json>;
          structure_hash: string;
          template_id: string;
          template_version_id: string;
        };
        ComputedFields: never;
        Insert: {
          ai_narrative: string;
          assumptions: NonNullable<Json>;
          created_at?: string;
          deterministic_sections: NonNullable<Json>;
          disclaimer: string;
          id?: string;
          minimized_inputs: NonNullable<Json>;
          organization_id: string;
          session_id: string;
          site_id: string;
          sources: NonNullable<Json>;
          structure_hash: string;
          template_id: string;
          template_version_id: string;
        };
        Update: {
          ai_narrative?: string;
          assumptions?: NonNullable<Json>;
          created_at?: string;
          deterministic_sections?: NonNullable<Json>;
          disclaimer?: string;
          id?: string;
          minimized_inputs?: NonNullable<Json>;
          organization_id?: string;
          session_id?: string;
          site_id?: string;
          sources?: NonNullable<Json>;
          structure_hash?: string;
          template_id?: string;
          template_version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "instant_results_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "instant_results_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "conversion_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "instant_results_session_id_organization_id_site_id_fkey";
            columns: ["session_id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "conversion_sessions";
            referencedColumns: ["id", "organization_id", "site_id"];
          },
          {
            foreignKeyName: "instant_results_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "instant_results_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "result_templates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "instant_results_template_id_organization_id_site_id_fkey";
            columns: ["template_id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "result_templates";
            referencedColumns: ["id", "organization_id", "site_id"];
          },
          {
            foreignKeyName: "instant_results_template_version_id_fkey";
            columns: ["template_version_id"];
            isOneToOne: false;
            referencedRelation: "result_template_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "instant_results_template_version_id_template_id_organizati_fkey";
            columns: [
              "template_version_id",
              "template_id",
              "organization_id",
              "site_id",
            ];
            isOneToOne: false;
            referencedRelation: "result_template_versions";
            referencedColumns: [
              "id",
              "template_id",
              "organization_id",
              "site_id",
            ];
          },
        ];
      };
      knowledge_change_review_events: {
        Row: {
          action: string;
          actor_user_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          id: string;
          note: string | null;
          organization_id: string;
          review_id: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_user_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: string;
          note?: string | null;
          organization_id: string;
          review_id: string;
        };
        Update: {
          action?: string;
          actor_user_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: string;
          note?: string | null;
          organization_id?: string;
          review_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "knowledge_change_review_events_actor_user_id_fkey";
            columns: ["actor_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "knowledge_change_review_events_organization_id_review_id_fkey";
            columns: ["organization_id", "review_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_change_reviews";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      knowledge_change_reviews: {
        Row: {
          acknowledged_risks: string[];
          base_version_id: string | null;
          candidate_version_id: string | null;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          error_code: string | null;
          id: string;
          impact: NonNullable<Json>;
          kind: string;
          organization_id: string;
          risk_flags: string[];
          rolled_back_at: string | null;
          rolled_back_by: string | null;
          site_id: string;
          source_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          acknowledged_risks?: string[];
          base_version_id?: string | null;
          candidate_version_id?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          error_code?: string | null;
          id?: string;
          impact: NonNullable<Json>;
          kind: string;
          organization_id: string;
          risk_flags?: string[];
          rolled_back_at?: string | null;
          rolled_back_by?: string | null;
          site_id: string;
          source_id: string;
          status?: string;
        };
        Update: {
          acknowledged_risks?: string[];
          base_version_id?: string | null;
          candidate_version_id?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          error_code?: string | null;
          id?: string;
          impact?: NonNullable<Json>;
          kind?: string;
          organization_id?: string;
          risk_flags?: string[];
          rolled_back_at?: string | null;
          rolled_back_by?: string | null;
          site_id?: string;
          source_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "knowledge_change_reviews_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "knowledge_change_reviews_organization_id_base_version_id_fkey";
            columns: ["organization_id", "base_version_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_versions";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "knowledge_change_reviews_organization_id_candidate_version_fkey";
            columns: ["organization_id", "candidate_version_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_versions";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "knowledge_change_reviews_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "knowledge_change_reviews_organization_id_source_id_fkey";
            columns: ["organization_id", "source_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_sources";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "knowledge_change_reviews_rolled_back_by_fkey";
            columns: ["rolled_back_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      knowledge_corrections: {
        Row: {
          conversation_id: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          message_id: string | null;
          organization_id: string;
          site_id: string;
          source_id: string;
        };
        ComputedFields: never;
        Insert: {
          conversation_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          message_id?: string | null;
          organization_id: string;
          site_id: string;
          source_id: string;
        };
        Update: {
          conversation_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          message_id?: string | null;
          organization_id?: string;
          site_id?: string;
          source_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "knowledge_corrections_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "knowledge_corrections_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "knowledge_corrections_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "knowledge_corrections_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "knowledge_corrections_organization_id_source_id_fkey";
            columns: ["organization_id", "source_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_sources";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "knowledge_corrections_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      knowledge_sources: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          approved_version_id: string | null;
          canonical_url: string | null;
          created_at: string;
          created_by: string;
          current_version_id: string | null;
          disabled_at: string | null;
          disabled_by: string | null;
          fresh_until: string | null;
          freshness_checked_at: string | null;
          freshness_ttl: string;
          id: string;
          last_crawled_at: string | null;
          last_reindex_requested_at: string | null;
          latest_error_code: string | null;
          name: string;
          next_recrawl_at: string | null;
          organization_id: string;
          progress: number;
          publication_status: string;
          site_id: string;
          source_key: string;
          source_type: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          approved_version_id?: string | null;
          canonical_url?: string | null;
          created_at?: string;
          created_by: string;
          current_version_id?: string | null;
          disabled_at?: string | null;
          disabled_by?: string | null;
          fresh_until?: string | null;
          freshness_checked_at?: string | null;
          freshness_ttl?: string;
          id?: string;
          last_crawled_at?: string | null;
          last_reindex_requested_at?: string | null;
          latest_error_code?: string | null;
          name: string;
          next_recrawl_at?: string | null;
          organization_id: string;
          progress?: number;
          publication_status?: string;
          site_id: string;
          source_key: string;
          source_type: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          approved_version_id?: string | null;
          canonical_url?: string | null;
          created_at?: string;
          created_by?: string;
          current_version_id?: string | null;
          disabled_at?: string | null;
          disabled_by?: string | null;
          fresh_until?: string | null;
          freshness_checked_at?: string | null;
          freshness_ttl?: string;
          id?: string;
          last_crawled_at?: string | null;
          last_reindex_requested_at?: string | null;
          latest_error_code?: string | null;
          name?: string;
          next_recrawl_at?: string | null;
          organization_id?: string;
          progress?: number;
          publication_status?: string;
          site_id?: string;
          source_key?: string;
          source_type?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "knowledge_sources_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "knowledge_sources_approved_version_fkey";
            columns: ["organization_id", "approved_version_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_versions";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "knowledge_sources_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "knowledge_sources_current_version_fkey";
            columns: ["organization_id", "current_version_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_versions";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "knowledge_sources_disabled_by_fkey";
            columns: ["disabled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "knowledge_sources_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      knowledge_versions: {
        Row: {
          content_sha256: string;
          created_at: string;
          created_by: string;
          extracted_at: string | null;
          id: string;
          input_text: string | null;
          organization_id: string;
          site_id: string;
          source_id: string;
          status: string;
          version_number: number;
        };
        ComputedFields: never;
        Insert: {
          content_sha256: string;
          created_at?: string;
          created_by: string;
          extracted_at?: string | null;
          id?: string;
          input_text?: string | null;
          organization_id: string;
          site_id: string;
          source_id: string;
          status?: string;
          version_number: number;
        };
        Update: {
          content_sha256?: string;
          created_at?: string;
          created_by?: string;
          extracted_at?: string | null;
          id?: string;
          input_text?: string | null;
          organization_id?: string;
          site_id?: string;
          source_id?: string;
          status?: string;
          version_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "knowledge_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "knowledge_versions_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "knowledge_versions_organization_id_source_id_fkey";
            columns: ["organization_id", "source_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_sources";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      lead_qualifications: {
        Row: {
          allowed_routes: NonNullable<Json>;
          band: string;
          conversation_id: string;
          created_at: string;
          dossier: NonNullable<Json>;
          evidence: NonNullable<Json>;
          id: string;
          input_hash: string;
          narrative_summary: string | null;
          organization_id: string;
          reason_codes: NonNullable<Json>;
          recommended_route: string;
          rubric_version_id: string;
          score: number;
          site_id: string;
        };
        ComputedFields: never;
        Insert: {
          allowed_routes: NonNullable<Json>;
          band: string;
          conversation_id: string;
          created_at?: string;
          dossier: NonNullable<Json>;
          evidence: NonNullable<Json>;
          id?: string;
          input_hash: string;
          narrative_summary?: string | null;
          organization_id: string;
          reason_codes: NonNullable<Json>;
          recommended_route: string;
          rubric_version_id: string;
          score: number;
          site_id: string;
        };
        Update: {
          allowed_routes?: NonNullable<Json>;
          band?: string;
          conversation_id?: string;
          created_at?: string;
          dossier?: NonNullable<Json>;
          evidence?: NonNullable<Json>;
          id?: string;
          input_hash?: string;
          narrative_summary?: string | null;
          organization_id?: string;
          reason_codes?: NonNullable<Json>;
          recommended_route?: string;
          rubric_version_id?: string;
          score?: number;
          site_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lead_qualifications_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lead_qualifications_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lead_qualifications_rubric_version_id_organization_id_site_fkey";
            columns: ["rubric_version_id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "qualification_rubric_versions";
            referencedColumns: ["id", "organization_id", "site_id"];
          },
          {
            foreignKeyName: "lead_qualifications_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      lead_route_decisions: {
        Row: {
          created_at: string;
          id: string;
          idempotency_key: string;
          organization_id: string;
          qualification_id: string;
          requested_by: string;
          route: string;
          site_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          idempotency_key: string;
          organization_id: string;
          qualification_id: string;
          requested_by: string;
          route: string;
          site_id: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          idempotency_key?: string;
          organization_id?: string;
          qualification_id?: string;
          requested_by?: string;
          route?: string;
          site_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lead_route_decisions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lead_route_decisions_qualification_id_organization_id_site_fkey";
            columns: ["qualification_id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "lead_qualifications";
            referencedColumns: ["id", "organization_id", "site_id"];
          },
          {
            foreignKeyName: "lead_route_decisions_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      llm_call_metrics: {
        Row: {
          attempt: number;
          cached_input_tokens: number | null;
          cost_micros: number | null;
          currency: string;
          id: string;
          input_tokens: number | null;
          is_simulated: boolean;
          latency_ms: number;
          model: string;
          occurred_at: string;
          organization_id: string;
          outcome: string;
          output_tokens: number | null;
          pricing_version: string | null;
          provider: string;
          purpose: string;
          request_id: string;
          site_id: string | null;
          trace_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempt?: number;
          cached_input_tokens?: number | null;
          cost_micros?: number | null;
          currency?: string;
          id: string;
          input_tokens?: number | null;
          is_simulated: boolean;
          latency_ms: number;
          model: string;
          occurred_at?: string;
          organization_id: string;
          outcome: string;
          output_tokens?: number | null;
          pricing_version?: string | null;
          provider: string;
          purpose: string;
          request_id: string;
          site_id?: string | null;
          trace_id: string;
        };
        Update: {
          attempt?: number;
          cached_input_tokens?: number | null;
          cost_micros?: number | null;
          currency?: string;
          id?: string;
          input_tokens?: number | null;
          is_simulated?: boolean;
          latency_ms?: number;
          model?: string;
          occurred_at?: string;
          organization_id?: string;
          outcome?: string;
          output_tokens?: number | null;
          pricing_version?: string | null;
          provider?: string;
          purpose?: string;
          request_id?: string;
          site_id?: string | null;
          trace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "llm_call_metrics_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "llm_call_metrics_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      marketplace_reviewers: {
        Row: {
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "marketplace_reviewers_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      memberships: {
        Row: {
          created_at: string;
          organization_id: string;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          organization_id: string;
          role: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          organization_id?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "memberships_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "memberships_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          attempts: number;
          author_user_id: string | null;
          body: string;
          citations: NonNullable<Json>;
          claimed_at: string | null;
          client_message_id: string | null;
          conversation_id: string;
          created_at: string;
          feedback: number | null;
          handoff: boolean;
          id: string;
          organization_id: string;
          prompt_version: string | null;
          reply_to: string | null;
          role: string;
          sender_type: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          author_user_id?: string | null;
          body?: string;
          citations?: NonNullable<Json>;
          claimed_at?: string | null;
          client_message_id?: string | null;
          conversation_id: string;
          created_at?: string;
          feedback?: number | null;
          handoff?: boolean;
          id?: string;
          organization_id: string;
          prompt_version?: string | null;
          reply_to?: string | null;
          role: string;
          sender_type?: string;
          status?: string;
        };
        Update: {
          attempts?: number;
          author_user_id?: string | null;
          body?: string;
          citations?: NonNullable<Json>;
          claimed_at?: string | null;
          client_message_id?: string | null;
          conversation_id?: string;
          created_at?: string;
          feedback?: number | null;
          handoff?: boolean;
          id?: string;
          organization_id?: string;
          prompt_version?: string | null;
          reply_to?: string | null;
          role?: string;
          sender_type?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_author_user_id_fkey";
            columns: ["author_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_organization_id_conversation_id_fkey";
            columns: ["organization_id", "conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "messages_reply_to_fkey";
            columns: ["reply_to"];
            isOneToOne: true;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      model_credit_rates: {
        Row: {
          credits_per_reply: number;
          id: string;
          model: string;
          valid_from: string;
          valid_to: string | null;
        };
        ComputedFields: never;
        Insert: {
          credits_per_reply: number;
          id?: string;
          model: string;
          valid_from?: string;
          valid_to?: string | null;
        };
        Update: {
          credits_per_reply?: number;
          id?: string;
          model?: string;
          valid_from?: string;
          valid_to?: string | null;
        };
        Relationships: [];
      };
      onboarding_preview_evidence: {
        Row: {
          agent_version_id: string;
          ai_disclosed: boolean;
          created_at: string;
          created_by: string | null;
          handoff_offered: boolean;
          id: string;
          organization_id: string;
          passed: boolean;
          prompt: string;
          reply: string;
          run_id: string;
          site_id: string;
        };
        ComputedFields: never;
        Insert: {
          agent_version_id: string;
          ai_disclosed: boolean;
          created_at?: string;
          created_by?: string | null;
          handoff_offered: boolean;
          id?: string;
          organization_id: string;
          passed: boolean;
          prompt: string;
          reply: string;
          run_id: string;
          site_id: string;
        };
        Update: {
          agent_version_id?: string;
          ai_disclosed?: boolean;
          created_at?: string;
          created_by?: string | null;
          handoff_offered?: boolean;
          id?: string;
          organization_id?: string;
          passed?: boolean;
          prompt?: string;
          reply?: string;
          run_id?: string;
          site_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "onboarding_preview_evidence_agent_version_id_fkey";
            columns: ["agent_version_id"];
            isOneToOne: false;
            referencedRelation: "agent_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "onboarding_preview_evidence_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "onboarding_preview_evidence_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "onboarding_preview_evidence_run_id_fkey";
            columns: ["run_id"];
            isOneToOne: false;
            referencedRelation: "onboarding_runs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "onboarding_preview_evidence_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      onboarding_runs: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          organization_id: string;
          published_agent_version_id: string | null;
          published_at: string | null;
          site_id: string;
          status: string;
          template_key: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          organization_id: string;
          published_agent_version_id?: string | null;
          published_at?: string | null;
          site_id: string;
          status?: string;
          template_key: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          organization_id?: string;
          published_agent_version_id?: string | null;
          published_at?: string | null;
          site_id?: string;
          status?: string;
          template_key?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "onboarding_runs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "onboarding_runs_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "onboarding_runs_published_agent_version_id_fkey";
            columns: ["published_agent_version_id"];
            isOneToOne: false;
            referencedRelation: "agent_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "onboarding_runs_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: true;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_invitations: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string;
          organization_id: string;
          revoked_at: string | null;
          role: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email: string;
          expires_at: string;
          id?: string;
          invited_by: string;
          organization_id: string;
          revoked_at?: string | null;
          role: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string;
          organization_id?: string;
          revoked_at?: string | null;
          role?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_invitations_accepted_by_fkey";
            columns: ["accepted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_invitations_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_invitations_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          assistant_line: string | null;
          assistant_line_set_at: string | null;
          created_at: string;
          id: string;
          name: string;
          public_name: string;
          slug: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assistant_line?: string | null;
          assistant_line_set_at?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          public_name: string;
          slug: string;
          updated_at?: string;
        };
        Update: {
          assistant_line?: string | null;
          assistant_line_set_at?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          public_name?: string;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      pilot_consents: {
        Row: {
          granted: boolean;
          id: string;
          organization_id: string;
          pilot_site_id: string;
          purpose: string;
          recorded_at: string;
          recorded_by: string;
          source: string;
          text_version: string;
        };
        ComputedFields: never;
        Insert: {
          granted: boolean;
          id?: string;
          organization_id: string;
          pilot_site_id: string;
          purpose: string;
          recorded_at?: string;
          recorded_by: string;
          source: string;
          text_version: string;
        };
        Update: {
          granted?: boolean;
          id?: string;
          organization_id?: string;
          pilot_site_id?: string;
          purpose?: string;
          recorded_at?: string;
          recorded_by?: string;
          source?: string;
          text_version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pilot_consents_organization_id_pilot_site_id_fkey";
            columns: ["organization_id", "pilot_site_id"];
            isOneToOne: false;
            referencedRelation: "pilot_sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "pilot_consents_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      pilot_interviews: {
        Row: {
          ease_score: number;
          id: string;
          interviewed_on: string;
          interviewer_id: string;
          notes: string | null;
          organization_id: string;
          paid_continuation: string;
          pilot_site_id: string;
          recorded_at: string;
          top_blocker: string | null;
        };
        ComputedFields: never;
        Insert: {
          ease_score: number;
          id?: string;
          interviewed_on: string;
          interviewer_id: string;
          notes?: string | null;
          organization_id: string;
          paid_continuation: string;
          pilot_site_id: string;
          recorded_at?: string;
          top_blocker?: string | null;
        };
        Update: {
          ease_score?: number;
          id?: string;
          interviewed_on?: string;
          interviewer_id?: string;
          notes?: string | null;
          organization_id?: string;
          paid_continuation?: string;
          pilot_site_id?: string;
          recorded_at?: string;
          top_blocker?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "pilot_interviews_interviewer_id_fkey";
            columns: ["interviewer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pilot_interviews_organization_id_pilot_site_id_fkey";
            columns: ["organization_id", "pilot_site_id"];
            isOneToOne: false;
            referencedRelation: "pilot_sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      pilot_issues: {
        Row: {
          category: string;
          id: string;
          opened_at: string;
          organization_id: string;
          owner_id: string;
          pilot_site_id: string;
          resolved_at: string | null;
          severity: string;
          status: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          id?: string;
          opened_at?: string;
          organization_id: string;
          owner_id: string;
          pilot_site_id: string;
          resolved_at?: string | null;
          severity: string;
          status?: string;
          title: string;
        };
        Update: {
          category?: string;
          id?: string;
          opened_at?: string;
          organization_id?: string;
          owner_id?: string;
          pilot_site_id?: string;
          resolved_at?: string | null;
          severity?: string;
          status?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pilot_issues_organization_id_pilot_site_id_fkey";
            columns: ["organization_id", "pilot_site_id"];
            isOneToOne: false;
            referencedRelation: "pilot_sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "pilot_issues_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      pilot_lead_flags: {
        Row: {
          dossier_used: boolean;
          flagged_at: string;
          flagged_by: string;
          id: string;
          lead_id: string;
          organization_id: string;
          pilot_site_id: string;
          sales_feedback: string;
          verdict: string;
        };
        ComputedFields: never;
        Insert: {
          dossier_used?: boolean;
          flagged_at?: string;
          flagged_by: string;
          id?: string;
          lead_id: string;
          organization_id: string;
          pilot_site_id: string;
          sales_feedback: string;
          verdict: string;
        };
        Update: {
          dossier_used?: boolean;
          flagged_at?: string;
          flagged_by?: string;
          id?: string;
          lead_id?: string;
          organization_id?: string;
          pilot_site_id?: string;
          sales_feedback?: string;
          verdict?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pilot_lead_flags_flagged_by_fkey";
            columns: ["flagged_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pilot_lead_flags_organization_id_pilot_site_id_fkey";
            columns: ["organization_id", "pilot_site_id"];
            isOneToOne: false;
            referencedRelation: "pilot_sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      pilot_sites: {
        Row: {
          baseline_form_completions: number | null;
          baseline_form_starts: number | null;
          baseline_form_views: number | null;
          baseline_period_end: string | null;
          baseline_period_start: string | null;
          baseline_qualified_leads: number | null;
          created_at: string;
          evidence_kind: string;
          id: string;
          organization_id: string;
          owner_id: string;
          setup_completed_at: string | null;
          setup_started_at: string | null;
          site_id: string;
          status: string;
          vertical: string;
        };
        ComputedFields: never;
        Insert: {
          baseline_form_completions?: number | null;
          baseline_form_starts?: number | null;
          baseline_form_views?: number | null;
          baseline_period_end?: string | null;
          baseline_period_start?: string | null;
          baseline_qualified_leads?: number | null;
          created_at?: string;
          evidence_kind: string;
          id?: string;
          organization_id: string;
          owner_id: string;
          setup_completed_at?: string | null;
          setup_started_at?: string | null;
          site_id: string;
          status?: string;
          vertical: string;
        };
        Update: {
          baseline_form_completions?: number | null;
          baseline_form_starts?: number | null;
          baseline_form_views?: number | null;
          baseline_period_end?: string | null;
          baseline_period_start?: string | null;
          baseline_qualified_leads?: number | null;
          created_at?: string;
          evidence_kind?: string;
          id?: string;
          organization_id?: string;
          owner_id?: string;
          setup_completed_at?: string | null;
          setup_started_at?: string | null;
          site_id?: string;
          status?: string;
          vertical?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pilot_sites_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pilot_sites_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: true;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "pilot_sites_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      pilot_weekly_reviews: {
        Row: {
          id: string;
          organization_id: string;
          pilot_site_id: string;
          reviewed_at: string;
          reviewed_by: string;
          snapshot: NonNullable<Json>;
          summary: string;
          week_start: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          organization_id: string;
          pilot_site_id: string;
          reviewed_at?: string;
          reviewed_by: string;
          snapshot: NonNullable<Json>;
          summary: string;
          week_start: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          pilot_site_id?: string;
          reviewed_at?: string;
          reviewed_by?: string;
          snapshot?: NonNullable<Json>;
          summary?: string;
          week_start?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pilot_weekly_reviews_organization_id_pilot_site_id_fkey";
            columns: ["organization_id", "pilot_site_id"];
            isOneToOne: false;
            referencedRelation: "pilot_sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "pilot_weekly_reviews_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_change_requests: {
        Row: {
          created_at: string;
          current_plan_id: string;
          decided_at: string | null;
          id: string;
          note: string | null;
          organization_id: string;
          plan_id: string;
          plan_name: string;
          requested_by: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          current_plan_id: string;
          decided_at?: string | null;
          id?: string;
          note?: string | null;
          organization_id: string;
          plan_id: string;
          plan_name: string;
          requested_by?: string | null;
          status?: string;
        };
        Update: {
          created_at?: string;
          current_plan_id?: string;
          decided_at?: string | null;
          id?: string;
          note?: string | null;
          organization_id?: string;
          plan_id?: string;
          plan_name?: string;
          requested_by?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plan_change_requests_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plan_change_requests_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "billing_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plan_change_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_entitlements: {
        Row: {
          grace_amount: number;
          hard_limit: number | null;
          metric: string;
          plan_id: string;
          soft_limit: number | null;
        };
        ComputedFields: never;
        Insert: {
          grace_amount?: number;
          hard_limit?: number | null;
          metric: string;
          plan_id: string;
          soft_limit?: number | null;
        };
        Update: {
          grace_amount?: number;
          hard_limit?: number | null;
          metric?: string;
          plan_id?: string;
          soft_limit?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "plan_entitlements_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "billing_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string;
          id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name: string;
          id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      qualification_rubric_versions: {
        Row: {
          created_at: string;
          criteria: NonNullable<Json>;
          id: string;
          organization_id: string;
          published_at: string | null;
          rubric_id: string;
          site_id: string;
          status: string;
          thresholds: NonNullable<Json>;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          criteria: NonNullable<Json>;
          id?: string;
          organization_id: string;
          published_at?: string | null;
          rubric_id: string;
          site_id: string;
          status: string;
          thresholds: NonNullable<Json>;
          version: number;
        };
        Update: {
          created_at?: string;
          criteria?: NonNullable<Json>;
          id?: string;
          organization_id?: string;
          published_at?: string | null;
          rubric_id?: string;
          site_id?: string;
          status?: string;
          thresholds?: NonNullable<Json>;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "qualification_rubric_versions_rubric_id_organization_id_si_fkey";
            columns: ["rubric_id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "qualification_rubrics";
            referencedColumns: ["id", "organization_id", "site_id"];
          },
        ];
      };
      qualification_rubrics: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          organization_id: string;
          rubric_key: string;
          site_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          organization_id: string;
          rubric_key: string;
          site_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          organization_id?: string;
          rubric_key?: string;
          site_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "qualification_rubrics_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "qualification_rubrics_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      release_gate_reports: {
        Row: {
          acceptance_threshold: number;
          agent_id: string;
          baseline_pass_rate: number | null;
          calibration_deviation: number;
          calibration_limit: number;
          created_at: string;
          created_by: string | null;
          critical_violations: number;
          dataset_version: string;
          failures: string[];
          id: string;
          model: string;
          organization_id: string;
          pass_rate: number;
          passed: boolean;
          provider: string;
          regression_tolerance: number;
          report_hash: string;
          rollback_plan: string;
          rubric_version: string;
          simulated: boolean;
          site_id: string;
          total_cases: number;
        };
        ComputedFields: never;
        Insert: {
          acceptance_threshold: number;
          agent_id: string;
          baseline_pass_rate?: number | null;
          calibration_deviation: number;
          calibration_limit: number;
          created_at?: string;
          created_by?: string | null;
          critical_violations: number;
          dataset_version: string;
          failures?: string[];
          id?: string;
          model: string;
          organization_id: string;
          pass_rate: number;
          passed: boolean;
          provider: string;
          regression_tolerance: number;
          report_hash: string;
          rollback_plan: string;
          rubric_version: string;
          simulated: boolean;
          site_id: string;
          total_cases: number;
        };
        Update: {
          acceptance_threshold?: number;
          agent_id?: string;
          baseline_pass_rate?: number | null;
          calibration_deviation?: number;
          calibration_limit?: number;
          created_at?: string;
          created_by?: string | null;
          critical_violations?: number;
          dataset_version?: string;
          failures?: string[];
          id?: string;
          model?: string;
          organization_id?: string;
          pass_rate?: number;
          passed?: boolean;
          provider?: string;
          regression_tolerance?: number;
          report_hash?: string;
          rollback_plan?: string;
          rubric_version?: string;
          simulated?: boolean;
          site_id?: string;
          total_cases?: number;
        };
        Relationships: [
          {
            foreignKeyName: "release_gate_reports_agent_id_fkey";
            columns: ["agent_id"];
            isOneToOne: false;
            referencedRelation: "agents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "release_gate_reports_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "release_gate_reports_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "release_gate_reports_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      result_template_versions: {
        Row: {
          contract_version: number;
          created_at: string;
          created_by: string;
          definition: NonNullable<Json>;
          id: string;
          organization_id: string;
          published_at: string | null;
          site_id: string;
          state: string;
          template_id: string;
          version_number: number;
        };
        ComputedFields: never;
        Insert: {
          contract_version?: number;
          created_at?: string;
          created_by: string;
          definition: NonNullable<Json>;
          id?: string;
          organization_id: string;
          published_at?: string | null;
          site_id: string;
          state: string;
          template_id: string;
          version_number: number;
        };
        Update: {
          contract_version?: number;
          created_at?: string;
          created_by?: string;
          definition?: NonNullable<Json>;
          id?: string;
          organization_id?: string;
          published_at?: string | null;
          site_id?: string;
          state?: string;
          template_id?: string;
          version_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "result_template_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "result_template_versions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "result_template_versions_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "result_template_versions_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "result_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      result_templates: {
        Row: {
          created_at: string;
          created_by: string;
          draft_version_id: string | null;
          id: string;
          name: string;
          organization_id: string;
          published_version_id: string | null;
          site_id: string;
          template_key: string;
          updated_at: string;
          vertical: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          draft_version_id?: string | null;
          id?: string;
          name: string;
          organization_id: string;
          published_version_id?: string | null;
          site_id: string;
          template_key: string;
          updated_at?: string;
          vertical: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          draft_version_id?: string | null;
          id?: string;
          name?: string;
          organization_id?: string;
          published_version_id?: string | null;
          site_id?: string;
          template_key?: string;
          updated_at?: string;
          vertical?: string;
        };
        Relationships: [
          {
            foreignKeyName: "result_templates_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "result_templates_draft_version_fkey";
            columns: ["draft_version_id", "id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "result_template_versions";
            referencedColumns: [
              "id",
              "template_id",
              "organization_id",
              "site_id",
            ];
          },
          {
            foreignKeyName: "result_templates_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "result_templates_published_version_fkey";
            columns: [
              "published_version_id",
              "id",
              "organization_id",
              "site_id",
            ];
            isOneToOne: false;
            referencedRelation: "result_template_versions";
            referencedColumns: [
              "id",
              "template_id",
              "organization_id",
              "site_id",
            ];
          },
          {
            foreignKeyName: "result_templates_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
        ];
      };
      retention_policies: {
        Row: {
          analytics_event_days: number;
          audit_event_days: number;
          conversation_days: number;
          inactive_visitor_days: number;
          organization_id: string;
          request_record_days: number;
          updated_at: string;
          updated_by: string | null;
          widget_session_days: number;
        };
        ComputedFields: never;
        Insert: {
          analytics_event_days?: number;
          audit_event_days?: number;
          conversation_days?: number;
          inactive_visitor_days?: number;
          organization_id: string;
          request_record_days?: number;
          updated_at?: string;
          updated_by?: string | null;
          widget_session_days?: number;
        };
        Update: {
          analytics_event_days?: number;
          audit_event_days?: number;
          conversation_days?: number;
          inactive_visitor_days?: number;
          organization_id?: string;
          request_record_days?: number;
          updated_at?: string;
          updated_by?: string | null;
          widget_session_days?: number;
        };
        Relationships: [
          {
            foreignKeyName: "retention_policies_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: true;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "retention_policies_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      retention_runs: {
        Row: {
          completed_at: string;
          counts: NonNullable<Json>;
          cutoff_at: string;
          id: string;
          organization_id: string;
          run_key: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string;
          counts: NonNullable<Json>;
          cutoff_at: string;
          id?: string;
          organization_id: string;
          run_key: string;
        };
        Update: {
          completed_at?: string;
          counts?: NonNullable<Json>;
          cutoff_at?: string;
          id?: string;
          organization_id?: string;
          run_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: "retention_runs_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      shadow_reviews: {
        Row: {
          citations: NonNullable<Json>;
          conversation_id: string;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_reason: string | null;
          draft_body: string;
          edit_diff: Json | null;
          final_body: string | null;
          id: string;
          organization_id: string;
          prompt_version: string | null;
          reply_message_id: string;
          site_id: string;
          status: string;
          tool_proposals: NonNullable<Json>;
          visitor_message_id: string;
        };
        ComputedFields: never;
        Insert: {
          citations?: NonNullable<Json>;
          conversation_id: string;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_reason?: string | null;
          draft_body: string;
          edit_diff?: Json | null;
          final_body?: string | null;
          id?: string;
          organization_id: string;
          prompt_version?: string | null;
          reply_message_id: string;
          site_id: string;
          status?: string;
          tool_proposals?: NonNullable<Json>;
          visitor_message_id: string;
        };
        Update: {
          citations?: NonNullable<Json>;
          conversation_id?: string;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_reason?: string | null;
          draft_body?: string;
          edit_diff?: Json | null;
          final_body?: string | null;
          id?: string;
          organization_id?: string;
          prompt_version?: string | null;
          reply_message_id?: string;
          site_id?: string;
          status?: string;
          tool_proposals?: NonNullable<Json>;
          visitor_message_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shadow_reviews_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shadow_reviews_organization_id_conversation_id_fkey";
            columns: ["organization_id", "conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "shadow_reviews_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shadow_reviews_reply_message_id_fkey";
            columns: ["reply_message_id"];
            isOneToOne: true;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shadow_reviews_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shadow_reviews_visitor_message_id_fkey";
            columns: ["visitor_message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      site_keys: {
        Row: {
          created_at: string;
          created_by: string | null;
          environment: string;
          expires_at: string | null;
          id: string;
          organization_id: string;
          public_key: string;
          revoked_at: string | null;
          site_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          environment: string;
          expires_at?: string | null;
          id?: string;
          organization_id: string;
          public_key?: string;
          revoked_at?: string | null;
          site_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          environment?: string;
          expires_at?: string | null;
          id?: string;
          organization_id?: string;
          public_key?: string;
          revoked_at?: string | null;
          site_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "site_keys_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_keys_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      site_security_filters: {
        Row: {
          blocked_countries: string[];
          blocked_ips: unknown[];
          blocked_topics: string[];
          organization_id: string;
          site_id: string;
          spam_filter_enabled: boolean;
          spam_max_chars: number;
          spam_max_links: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_countries?: string[];
          blocked_ips?: unknown[];
          blocked_topics?: string[];
          organization_id: string;
          site_id: string;
          spam_filter_enabled?: boolean;
          spam_max_chars?: number;
          spam_max_links?: number;
          updated_at?: string;
        };
        Update: {
          blocked_countries?: string[];
          blocked_ips?: unknown[];
          blocked_topics?: string[];
          organization_id?: string;
          site_id?: string;
          spam_filter_enabled?: boolean;
          spam_max_chars?: number;
          spam_max_links?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "site_security_filters_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      site_template_clones: {
        Row: {
          agency_id: string;
          clone_version: number;
          cloned_at: string;
          cloned_by: string | null;
          id: string;
          organization_id: string;
          site_id: string;
          snapshot: NonNullable<Json>;
          source_template_id: string;
          source_version: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          agency_id: string;
          clone_version?: number;
          cloned_at?: string;
          cloned_by?: string | null;
          id?: string;
          organization_id: string;
          site_id: string;
          snapshot: NonNullable<Json>;
          source_template_id: string;
          source_version: number;
          updated_at?: string;
        };
        Update: {
          agency_id?: string;
          clone_version?: number;
          cloned_at?: string;
          cloned_by?: string | null;
          id?: string;
          organization_id?: string;
          site_id?: string;
          snapshot?: NonNullable<Json>;
          source_template_id?: string;
          source_version?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "site_template_clones_agency_id_fkey";
            columns: ["agency_id"];
            isOneToOne: false;
            referencedRelation: "agencies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_template_clones_cloned_by_fkey";
            columns: ["cloned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_template_clones_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_template_clones_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: true;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "site_template_clones_source_template_id_fkey";
            columns: ["source_template_id"];
            isOneToOne: false;
            referencedRelation: "workspace_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      sites: {
        Row: {
          conversation_summaries_enabled: boolean;
          created_at: string;
          cross_conversation_personalization_enabled: boolean;
          customer_profile_memory_enabled: boolean;
          default_locale: string;
          handoff_url: string | null;
          id: string;
          is_active: boolean;
          live_chat_enabled: boolean;
          live_chat_offline_message: string;
          live_chat_online_message: string;
          live_chat_schedule: NonNullable<Json>;
          live_chat_time_zone: string;
          name: string;
          organization_id: string;
          public_name: string;
          updated_at: string;
          widget_accent_color: string;
          widget_launcher_label: string | null;
          widget_offset_x: number | null;
          widget_offset_y: number | null;
          widget_position: string;
          widget_starters: string[] | null;
          widget_subtitle: string | null;
          widget_title: string;
        };
        ComputedFields: never;
        Insert: {
          conversation_summaries_enabled?: boolean;
          created_at?: string;
          cross_conversation_personalization_enabled?: boolean;
          customer_profile_memory_enabled?: boolean;
          default_locale?: string;
          handoff_url?: string | null;
          id?: string;
          is_active?: boolean;
          live_chat_enabled?: boolean;
          live_chat_offline_message?: string;
          live_chat_online_message?: string;
          live_chat_schedule?: NonNullable<Json>;
          live_chat_time_zone?: string;
          name: string;
          organization_id: string;
          public_name: string;
          updated_at?: string;
          widget_accent_color?: string;
          widget_launcher_label?: string | null;
          widget_offset_x?: number | null;
          widget_offset_y?: number | null;
          widget_position?: string;
          widget_starters?: string[] | null;
          widget_subtitle?: string | null;
          widget_title: string;
        };
        Update: {
          conversation_summaries_enabled?: boolean;
          created_at?: string;
          cross_conversation_personalization_enabled?: boolean;
          customer_profile_memory_enabled?: boolean;
          default_locale?: string;
          handoff_url?: string | null;
          id?: string;
          is_active?: boolean;
          live_chat_enabled?: boolean;
          live_chat_offline_message?: string;
          live_chat_online_message?: string;
          live_chat_schedule?: NonNullable<Json>;
          live_chat_time_zone?: string;
          name?: string;
          organization_id?: string;
          public_name?: string;
          updated_at?: string;
          widget_accent_color?: string;
          widget_launcher_label?: string | null;
          widget_offset_x?: number | null;
          widget_offset_y?: number | null;
          widget_position?: string;
          widget_starters?: string[] | null;
          widget_subtitle?: string | null;
          widget_title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sites_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      support_access_grants: {
        Row: {
          expires_at: string;
          granted_by: string | null;
          id: string;
          organization_id: string;
          reason: string;
          revoked_at: string | null;
          revoked_by: string | null;
          starts_at: string;
          support_user_id: string;
        };
        ComputedFields: never;
        Insert: {
          expires_at: string;
          granted_by?: string | null;
          id?: string;
          organization_id: string;
          reason: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          starts_at?: string;
          support_user_id: string;
        };
        Update: {
          expires_at?: string;
          granted_by?: string | null;
          id?: string;
          organization_id?: string;
          reason?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          starts_at?: string;
          support_user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_access_grants_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_access_grants_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_access_grants_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_access_grants_support_user_id_fkey";
            columns: ["support_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      usage_alerts: {
        Row: {
          acknowledged_at: string | null;
          created_at: string;
          id: number;
          kind: string;
          metric: string;
          organization_id: string;
          period_start: string;
          threshold: number;
          used: number;
        };
        ComputedFields: never;
        Insert: {
          acknowledged_at?: string | null;
          created_at?: string;
          id?: never;
          kind: string;
          metric: string;
          organization_id: string;
          period_start: string;
          threshold: number;
          used: number;
        };
        Update: {
          acknowledged_at?: string | null;
          created_at?: string;
          id?: never;
          kind?: string;
          metric?: string;
          organization_id?: string;
          period_start?: string;
          threshold?: number;
          used?: number;
        };
        Relationships: [
          {
            foreignKeyName: "usage_alerts_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      usage_ledger: {
        Row: {
          id: number;
          idempotency_key: string;
          metric: string;
          occurred_at: string;
          organization_id: string;
          period_end: string;
          period_start: string;
          quantity: number;
          recorded_at: string;
          source: string;
          source_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: never;
          idempotency_key: string;
          metric: string;
          occurred_at?: string;
          organization_id: string;
          period_end: string;
          period_start: string;
          quantity: number;
          recorded_at?: string;
          source: string;
          source_id: string;
        };
        Update: {
          id?: never;
          idempotency_key?: string;
          metric?: string;
          occurred_at?: string;
          organization_id?: string;
          period_end?: string;
          period_start?: string;
          quantity?: number;
          recorded_at?: string;
          source?: string;
          source_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "usage_ledger_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      visitor_consents: {
        Row: {
          granted: boolean;
          id: string;
          organization_id: string;
          purpose: string;
          recorded_at: string;
          site_id: string;
          source: string;
          text_version: string;
          visitor_id: string;
        };
        ComputedFields: never;
        Insert: {
          granted: boolean;
          id?: string;
          organization_id: string;
          purpose: string;
          recorded_at?: string;
          site_id: string;
          source: string;
          text_version: string;
          visitor_id: string;
        };
        Update: {
          granted?: boolean;
          id?: string;
          organization_id?: string;
          purpose?: string;
          recorded_at?: string;
          site_id?: string;
          source?: string;
          text_version?: string;
          visitor_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visitor_consents_organization_id_visitor_id_fkey";
            columns: ["organization_id", "visitor_id"];
            isOneToOne: false;
            referencedRelation: "visitor_identities";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      visitor_identities: {
        Row: {
          created_at: string;
          id: string;
          last_seen_at: string;
          memory_consent_at: string | null;
          memory_consent_text_version: string | null;
          organization_id: string;
          secret_hash: string;
          site_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          last_seen_at?: string;
          memory_consent_at?: string | null;
          memory_consent_text_version?: string | null;
          organization_id: string;
          secret_hash: string;
          site_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          last_seen_at?: string;
          memory_consent_at?: string | null;
          memory_consent_text_version?: string | null;
          organization_id?: string;
          secret_hash?: string;
          site_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visitor_identities_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      visitor_sessions: {
        Row: {
          created_at: string;
          id: string;
          organization_id: string;
          resumed: boolean;
          site_id: string;
          visitor_id: string;
          widget_session_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          organization_id: string;
          resumed: boolean;
          site_id: string;
          visitor_id: string;
          widget_session_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          organization_id?: string;
          resumed?: boolean;
          site_id?: string;
          visitor_id?: string;
          widget_session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visitor_sessions_organization_id_visitor_id_fkey";
            columns: ["organization_id", "visitor_id"];
            isOneToOne: false;
            referencedRelation: "visitor_identities";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "visitor_sessions_widget_session_id_fkey";
            columns: ["widget_session_id"];
            isOneToOne: true;
            referencedRelation: "widget_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      voice_sessions: {
        Row: {
          ai_disclosure_version: string;
          call_ref_hash: string;
          consent_purpose: string | null;
          consent_recorded_at: string | null;
          consent_source: string | null;
          consent_text_version: string | null;
          created_at: string;
          ended_at: string | null;
          id: string;
          interruption_count: number;
          max_first_audio_ms: number | null;
          organization_id: string;
          provider: string;
          recording_consent: string;
          site_id: string;
          status: string;
          transfer_reason: string | null;
          transferred_at: string | null;
          turn_count: number;
        };
        ComputedFields: never;
        Insert: {
          ai_disclosure_version: string;
          call_ref_hash: string;
          consent_purpose?: string | null;
          consent_recorded_at?: string | null;
          consent_source?: string | null;
          consent_text_version?: string | null;
          created_at?: string;
          ended_at?: string | null;
          id?: string;
          interruption_count?: number;
          max_first_audio_ms?: number | null;
          organization_id: string;
          provider: string;
          recording_consent?: string;
          site_id: string;
          status?: string;
          transfer_reason?: string | null;
          transferred_at?: string | null;
          turn_count?: number;
        };
        Update: {
          ai_disclosure_version?: string;
          call_ref_hash?: string;
          consent_purpose?: string | null;
          consent_recorded_at?: string | null;
          consent_source?: string | null;
          consent_text_version?: string | null;
          created_at?: string;
          ended_at?: string | null;
          id?: string;
          interruption_count?: number;
          max_first_audio_ms?: number | null;
          organization_id?: string;
          provider?: string;
          recording_consent?: string;
          site_id?: string;
          status?: string;
          transfer_reason?: string | null;
          transferred_at?: string | null;
          turn_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "voice_sessions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "voice_sessions_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      voice_transcript_segments: {
        Row: {
          body: string;
          created_at: string;
          first_audio_ms: number | null;
          id: string;
          interrupted: boolean;
          organization_id: string;
          seq: number;
          session_id: string;
          speaker: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          first_audio_ms?: number | null;
          id?: string;
          interrupted?: boolean;
          organization_id: string;
          seq: number;
          session_id: string;
          speaker: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          first_audio_ms?: number | null;
          id?: string;
          interrupted?: boolean;
          organization_id?: string;
          seq?: number;
          session_id?: string;
          speaker?: string;
        };
        Relationships: [
          {
            foreignKeyName: "voice_transcript_segments_organization_id_session_id_fkey";
            columns: ["organization_id", "session_id"];
            isOneToOne: false;
            referencedRelation: "voice_sessions";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      widget_denial_counts: {
        Row: {
          bucket: string;
          denials: number;
          last_denied_at: string;
          organization_id: string;
          reason: string;
          site_id: string;
        };
        ComputedFields: never;
        Insert: {
          bucket: string;
          denials?: number;
          last_denied_at?: string;
          organization_id: string;
          reason: string;
          site_id: string;
        };
        Update: {
          bucket?: string;
          denials?: number;
          last_denied_at?: string;
          organization_id?: string;
          reason?: string;
          site_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "widget_denial_counts_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      widget_sessions: {
        Row: {
          bootstrap_id: string;
          context_updated_at: string | null;
          created_at: string;
          expires_at: string;
          id: string;
          organization_id: string;
          origin: string;
          page_context: Json | null;
          revoked_at: string | null;
          site_id: string;
          site_key_id: string;
          trigger_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          bootstrap_id: string;
          context_updated_at?: string | null;
          created_at?: string;
          expires_at: string;
          id?: string;
          organization_id: string;
          origin: string;
          page_context?: Json | null;
          revoked_at?: string | null;
          site_id: string;
          site_key_id: string;
          trigger_id?: string | null;
        };
        Update: {
          bootstrap_id?: string;
          context_updated_at?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          organization_id?: string;
          origin?: string;
          page_context?: Json | null;
          revoked_at?: string | null;
          site_id?: string;
          site_key_id?: string;
          trigger_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "widget_sessions_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "widget_sessions_site_key_id_fkey";
            columns: ["site_key_id"];
            isOneToOne: false;
            referencedRelation: "site_keys";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "widget_sessions_trigger_id_fkey";
            columns: ["trigger_id"];
            isOneToOne: false;
            referencedRelation: "widget_triggers";
            referencedColumns: ["id"];
          },
        ];
      };
      widget_triggers: {
        Row: {
          conversion_schema_id: string | null;
          created_at: string;
          cta_text: string;
          dwell_seconds: number | null;
          enabled: boolean;
          id: string;
          kind: string;
          match_campaign: string | null;
          match_custom_key: string | null;
          match_custom_value: string | null;
          match_path_prefix: string | null;
          match_referrer_host: string | null;
          match_utm_campaign: string | null;
          match_utm_source: string | null;
          max_per_window: number;
          name: string;
          organization_id: string;
          priority: number;
          quiet_end_hour: number | null;
          quiet_start_hour: number | null;
          result_template_key: string | null;
          scroll_percent: number | null;
          site_id: string;
          time_zone: string;
          updated_at: string;
          window_hours: number;
        };
        ComputedFields: never;
        Insert: {
          conversion_schema_id?: string | null;
          created_at?: string;
          cta_text: string;
          dwell_seconds?: number | null;
          enabled?: boolean;
          id?: string;
          kind: string;
          match_campaign?: string | null;
          match_custom_key?: string | null;
          match_custom_value?: string | null;
          match_path_prefix?: string | null;
          match_referrer_host?: string | null;
          match_utm_campaign?: string | null;
          match_utm_source?: string | null;
          max_per_window?: number;
          name: string;
          organization_id: string;
          priority?: number;
          quiet_end_hour?: number | null;
          quiet_start_hour?: number | null;
          result_template_key?: string | null;
          scroll_percent?: number | null;
          site_id: string;
          time_zone?: string;
          updated_at?: string;
          window_hours?: number;
        };
        Update: {
          conversion_schema_id?: string | null;
          created_at?: string;
          cta_text?: string;
          dwell_seconds?: number | null;
          enabled?: boolean;
          id?: string;
          kind?: string;
          match_campaign?: string | null;
          match_custom_key?: string | null;
          match_custom_value?: string | null;
          match_path_prefix?: string | null;
          match_referrer_host?: string | null;
          match_utm_campaign?: string | null;
          match_utm_source?: string | null;
          max_per_window?: number;
          name?: string;
          organization_id?: string;
          priority?: number;
          quiet_end_hour?: number | null;
          quiet_start_hour?: number | null;
          result_template_key?: string | null;
          scroll_percent?: number | null;
          site_id?: string;
          time_zone?: string;
          updated_at?: string;
          window_hours?: number;
        };
        Relationships: [
          {
            foreignKeyName: "widget_triggers_conversion_schema_id_organization_id_site__fkey";
            columns: ["conversion_schema_id", "organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "conversion_schemas";
            referencedColumns: ["id", "organization_id", "site_id"];
          },
          {
            foreignKeyName: "widget_triggers_organization_id_site_id_fkey";
            columns: ["organization_id", "site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      workspace_template_versions: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          snapshot: NonNullable<Json>;
          template_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          snapshot: NonNullable<Json>;
          template_id: string;
          version: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          snapshot?: NonNullable<Json>;
          template_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "workspace_template_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workspace_template_versions_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "workspace_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      workspace_templates: {
        Row: {
          agency_id: string;
          created_at: string;
          created_by: string | null;
          current_version: number;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          agency_id: string;
          created_at?: string;
          created_by?: string | null;
          current_version?: number;
          id?: string;
          name: string;
        };
        Update: {
          agency_id?: string;
          created_at?: string;
          created_by?: string | null;
          current_version?: number;
          id?: string;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workspace_templates_agency_id_fkey";
            columns: ["agency_id"];
            isOneToOne: false;
            referencedRelation: "agencies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workspace_templates_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_organization_invitation: {
        Args: { p_invitation_id: string };
        Returns: {
          created_at: string;
          organization_id: string;
          role: string;
          user_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "memberships";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      add_preview_domain: {
        Args: { p_expires_at: string; p_hostname: string; p_site_id: string };
        Returns: {
          allow_subdomains: boolean;
          created_at: string;
          environment: string;
          expires_at: string | null;
          hostname: string;
          id: string;
          is_primary: boolean;
          organization_id: string;
          site_id: string;
          verification_method: string | null;
          verification_token: string;
          verified_at: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "domains";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      agent_consume_rate_limit: {
        Args: { p_limit: number; p_site_id: string };
        Returns: number;
      };
      am_marketplace_reviewer: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      apply_billing_event: {
        Args: {
          p_event_id: string;
          p_event_sequence: number;
          p_event_type: string;
          p_occurred_at: string;
          p_organization_id: string;
          p_payload_hash: string;
          p_period_end: string;
          p_period_start: string;
          p_plan_id: string;
          p_provider: string;
          p_status: string;
        };
        Returns: boolean;
      };
      apply_flow_template_update: {
        Args: { p_clone_id: string; p_version_id: string };
        Returns: string;
      };
      approve_experiment_winner: {
        Args: {
          p_acknowledged_uncertainty: boolean;
          p_experiment_id: string;
          p_note: string;
          p_variant_id: string;
        };
        Returns: undefined;
      };
      approve_knowledge_change: {
        Args: {
          p_acknowledged_risks: string[];
          p_note: string;
          p_review_id: string;
        };
        Returns: string;
      };
      assign_experiment_variant: {
        Args: {
          p_experiment_id: string;
          p_organization_id: string;
          p_session_id: string;
          p_site_id: string;
        };
        Returns: {
          config: Json;
          serve_reason: string;
          variant_id: string;
          variant_key: string;
        }[];
      };
      billing_cost_reconciliation: {
        Args: { p_from: string; p_organization_id?: string; p_to: string };
        Returns: {
          delta: number;
          ledger_total: number;
          metric: string;
          organization_id: string;
          source_total: number;
        }[];
      };
      billing_plan_summary: {
        Args: { p_organization_id: string };
        Returns: Json;
      };
      billing_usage_overview: {
        Args: { p_organization_id: string };
        Returns: {
          grace_amount: number;
          hard_limit: number;
          metric: string;
          overridden: boolean;
          soft_limit: number;
          used: number;
        }[];
      };
      change_organization_member_role: {
        Args: { p_organization_id: string; p_role: string; p_user_id: string };
        Returns: {
          created_at: string;
          organization_id: string;
          role: string;
          user_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "memberships";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      change_subscription_plan: {
        Args: {
          p_organization_id: string;
          p_plan_id: string;
          p_reason_code: string;
        };
        Returns: number;
      };
      check_entitlement: {
        Args: {
          p_metric: string;
          p_organization_id: string;
          p_quantity?: number;
        };
        Returns: {
          allowed: boolean;
          hard_limit: number;
          soft_limit: number;
          used: number;
        }[];
      };
      check_widget_session: {
        Args: {
          p_hostname: string;
          p_origin: string;
          p_session_id: string;
          p_site_key_id: string;
        };
        Returns: {
          expires_at: string;
          organization_id: string;
          outcome: string;
          retry_after: number;
          site_id: string;
        }[];
      };
      claim_connector_jobs: {
        Args: { p_limit?: number };
        Returns: {
          attempt_count: number;
          completed_at: string | null;
          connector_config_id: string;
          created_at: string;
          external_id: string | null;
          id: string;
          idempotency_key: string;
          last_error_code: string | null;
          locked_at: string | null;
          max_attempts: number;
          next_attempt_at: string;
          operation: string;
          organization_id: string;
          payload: NonNullable<Json>;
          payload_hash: string;
          qualification_id: string;
          route_decision_id: string | null;
          status: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "connector_jobs";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      claim_expired_knowledge_files: {
        Args: { p_limit?: number };
        Returns: {
          document_id: string;
          storage_bucket: string;
          storage_path: string;
        }[];
      };
      claim_inbox_notifications: {
        Args: { p_limit?: number };
        Returns: {
          attempt_count: number;
          claimed_at: string | null;
          conversation_id: string;
          created_at: string;
          delivered_at: string | null;
          id: string;
          last_error_code: string | null;
          organization_id: string;
          recipient_email: string;
          recipient_user_id: string | null;
          scheduled_at: string;
          template: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "inbox_notification_outbox";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      claim_ingestion_job: {
        Args: { p_visibility_seconds?: number };
        Returns: {
          attempt_count: number;
          canonical_url: string;
          input_text: string;
          job_id: string;
          max_attempts: number;
          message_id: number;
          organization_id: string;
          site_id: string;
          source_id: string;
          source_type: string;
          version_id: string;
        }[];
      };
      clone_flow_template: {
        Args: {
          p_schema_name: string;
          p_site_id: string;
          p_version_id: string;
        };
        Returns: string;
      };
      clone_workspace_template: {
        Args: {
          p_organization_id: string;
          p_public_name: string;
          p_site_name: string;
          p_template_id: string;
        };
        Returns: string;
      };
      commerce_apply_payment_event: {
        Args: {
          p_amount_minor: number;
          p_currency: string;
          p_customer_contact_hash: string;
          p_event_id: string;
          p_order_ref: string;
          p_outcome: string;
          p_provider: string;
          p_provider_ref: string;
        };
        Returns: string;
      };
      commerce_confirm_checkout: {
        Args: {
          p_checkout_id: string;
          p_organization_id: string;
          p_provider_ref: string;
          p_quote_hash: string;
          p_redirect_url: string;
          p_widget_session_id: string;
        };
        Returns: string;
      };
      commerce_create_checkout: {
        Args: {
          p_currency: string;
          p_idempotency_key: string;
          p_lines: Json;
          p_organization_id: string;
          p_provider: string;
          p_quote_hash: string;
          p_site_id: string;
          p_ttl_seconds?: number;
          p_widget_session_id: string;
        };
        Returns: string;
      };
      commerce_start_identity_challenge: {
        Args: {
          p_code_hash: string;
          p_contact_hash: string;
          p_organization_id: string;
          p_site_id: string;
          p_ttl_seconds?: number;
          p_widget_session_id: string;
        };
        Returns: string;
      };
      commerce_update_order_status: {
        Args: {
          p_order_ref: string;
          p_organization_id: string;
          p_provider: string;
          p_status: string;
        };
        Returns: string;
      };
      commerce_verified_order_status: {
        Args: {
          p_challenge_id: string;
          p_order_ref: string;
          p_organization_id: string;
          p_widget_session_id: string;
        };
        Returns: {
          currency: string;
          order_ref: string;
          status: string;
          total_minor: number;
          updated_at: string;
        }[];
      };
      commerce_verify_identity_challenge: {
        Args: {
          p_challenge_id: string;
          p_code_hash: string;
          p_organization_id: string;
          p_widget_session_id: string;
        };
        Returns: boolean;
      };
      complete_connector_job: {
        Args: {
          p_duration_ms: number;
          p_external_id: string;
          p_job_id: string;
          p_response_status: number;
        };
        Returns: boolean;
      };
      complete_conversion_session: {
        Args: { p_answers: Json; p_consents: Json; p_session_id: string };
        Returns: string;
      };
      complete_data_subject_erasure: {
        Args: { p_request_id: string };
        Returns: Json;
      };
      complete_inbox_notification: {
        Args: { p_delivered: boolean; p_error_code?: string; p_id: string };
        Returns: boolean;
      };
      complete_ingestion_job: {
        Args: { p_job_id: string; p_message_id: number };
        Returns: undefined;
      };
      configure_connector: {
        Args: {
          p_config_id?: string;
          p_enabled?: boolean;
          p_endpoint_url: string;
          p_kind: string;
          p_mapping: Json;
          p_name: string;
          p_organization_id: string;
          p_secret: string;
          p_site_id?: string;
          p_token_expires_at?: string;
        };
        Returns: string;
      };
      configure_onboarding_route: {
        Args: { p_handoff_url: string; p_site_id: string };
        Returns: Json;
      };
      confirm_conversion_session_field: {
        Args: { p_field_id: string; p_session_id: string; p_value: Json };
        Returns: boolean;
      };
      consent_ledger: {
        Args: { p_organization_id: string };
        Returns: {
          granted: boolean;
          purpose: string;
          recorded_at: string;
          site_id: string;
          source: string;
          subject_id: string;
          subject_type: string;
          text_version: string;
        }[];
      };
      consume_data_subject_export_link: {
        Args: { p_token_hash: string };
        Returns: Json;
      };
      consume_reply_credits: {
        Args: { p_model: string; p_reply_id: string };
        Returns: {
          credits: number;
          hard_limit: number;
          outcome: string;
          used: number;
        }[];
      };
      create_data_subject_export_link: {
        Args: {
          p_expires_at: string;
          p_request_id: string;
          p_token_hash: string;
        };
        Returns: string;
      };
      create_data_subject_request: {
        Args: {
          p_contact?: string;
          p_conversation_id?: string;
          p_kind: string;
          p_organization_id: string;
        };
        Returns: string;
      };
      create_experiment: {
        Args: {
          p_experiment_key: string;
          p_hypothesis?: string;
          p_min_sample_per_variant?: number;
          p_name: string;
          p_organization_id: string;
          p_primary_metric: string;
          p_schema_id?: string;
          p_secondary_metrics?: string[];
          p_site_id: string;
          p_target_field_key: string;
          p_variants: Json;
        };
        Returns: string;
      };
      create_flow_template: {
        Args: {
          p_description: string;
          p_name: string;
          p_partner_name: string;
          p_partner_url: string;
          p_schema_version_id: string;
          p_visibility: string;
        };
        Returns: string;
      };
      create_improvement_proposal: {
        Args: {
          p_diff: Json;
          p_evidence: Json;
          p_generator: Json;
          p_origin: string;
          p_prompt_text: string;
          p_proposed_definition: Json;
          p_proposed_result_template: Json;
          p_proposed_rubric: Json;
          p_quality: Json;
          p_risk_flags: Json;
          p_schema_id: string;
          p_schema_name: string;
          p_site_id: string;
          p_title: string;
        };
        Returns: string;
      };
      create_instant_result: {
        Args: {
          p_assumptions: Json;
          p_disclaimer: string;
          p_inputs: Json;
          p_narrative: string;
          p_sections: Json;
          p_session_id: string;
          p_sources: Json;
          p_structure_hash: string;
          p_template_key: string;
        };
        Returns: string;
      };
      create_organization_invitation: {
        Args: {
          p_email: string;
          p_expires_at: string;
          p_organization_id: string;
          p_role: string;
        };
        Returns: {
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string;
          organization_id: string;
          revoked_at: string | null;
          role: string;
        };
        SetofOptions: {
          from: "*";
          to: "organization_invitations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_site_key: {
        Args: {
          p_environment: string;
          p_expires_at?: string;
          p_site_id: string;
        };
        Returns: {
          created_at: string;
          created_by: string | null;
          environment: string;
          expires_at: string | null;
          id: string;
          organization_id: string;
          public_key: string;
          revoked_at: string | null;
          site_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "site_keys";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_widget_session: {
        Args: {
          p_bootstrap_id: string;
          p_client_hash: string;
          p_hostname: string;
          p_origin: string;
          p_site_key_id: string;
          p_ttl_seconds: number;
        };
        Returns: {
          expires_at: string;
          outcome: string;
          retry_after: number;
          session_id: string;
          site_id: string;
        }[];
      };
      data_subject_storage_objects: {
        Args: { p_request_id: string };
        Returns: {
          bucket_id: string;
          name: string;
        }[];
      };
      decide_client_approval: {
        Args: { p_note?: string; p_request_id: string; p_status: string };
        Returns: boolean;
      };
      decide_shadow_review: {
        Args: {
          p_action: string;
          p_final_body: string;
          p_reason: string;
          p_review_id: string;
        };
        Returns: {
          citations: NonNullable<Json>;
          conversation_id: string;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_reason: string | null;
          draft_body: string;
          edit_diff: Json | null;
          final_body: string | null;
          id: string;
          organization_id: string;
          prompt_version: string | null;
          reply_message_id: string;
          site_id: string;
          status: string;
          tool_proposals: NonNullable<Json>;
          visitor_message_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "shadow_reviews";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      delete_knowledge_sources: {
        Args: { p_organization_id: string; p_source_ids: string[] };
        Returns: Json;
      };
      delete_site: {
        Args: { p_confirmation: string; p_site_id: string };
        Returns: Json;
      };
      enqueue_calendar_booking: {
        Args: {
          p_connector_config_id: string;
          p_idempotency_key: string;
          p_qualification_id: string;
          p_slot_id: string;
          p_starts_at: string;
        };
        Returns: string;
      };
      enqueue_due_knowledge_recrawls: {
        Args: { p_limit?: number };
        Returns: number;
      };
      enqueue_knowledge_source: {
        Args: {
          p_canonical_url?: string;
          p_content_sha256: string;
          p_input_text?: string;
          p_max_attempts?: number;
          p_name: string;
          p_organization_id: string;
          p_site_id: string;
          p_source_key: string;
          p_source_type: string;
        };
        Returns: {
          is_duplicate: boolean;
          job_id: string;
          source_id: string;
          version_id: string;
        }[];
      };
      ensure_default_qualification_rubric: {
        Args: { p_organization_id: string; p_site_id: string };
        Returns: string;
      };
      experiment_variant_stats: {
        Args: { p_experiment_id: string };
        Returns: {
          assigned: number;
          booking: number;
          completion: number;
          exposed: number;
          is_control: boolean;
          qualified: number;
          revenue: Json;
          variant_id: string;
          variant_key: string;
        }[];
      };
      export_data_subject_request: {
        Args: { p_request_id: string };
        Returns: Json;
      };
      fail_connector_job: {
        Args: {
          p_duration_ms?: number;
          p_error_code: string;
          p_job_id: string;
          p_response_status?: number;
          p_retryable: boolean;
        };
        Returns: string;
      };
      fail_ingestion_job: {
        Args: {
          p_error_code: string;
          p_job_id: string;
          p_message_id: number;
          p_retry_delay_seconds?: number;
          p_retryable: boolean;
        };
        Returns: string;
      };
      flag_pilot_lead: {
        Args: {
          p_dossier_used: boolean;
          p_lead_id: string;
          p_pilot_site_id: string;
          p_sales_feedback: string;
          p_verdict: string;
        };
        Returns: string;
      };
      get_agency_portfolio: {
        Args: { p_agency_id: string };
        Returns: {
          active_client_count: number;
          agency_id: string;
          agency_name: string;
          client_count: number;
          pending_approval_count: number;
          site_count: number;
        }[];
      };
      get_authorization_context: {
        Args: Record<PropertyKey, never>;
        Returns: {
          organization_id: string;
          organization_name: string;
          organization_slug: string;
          role: string;
        }[];
      };
      get_connector_runtime: {
        Args: { p_connector_config_id: string };
        Returns: {
          endpoint_url: string;
          id: string;
          kind: string;
          mapping: Json;
          organization_id: string;
          secret: string;
          token_expires_at: string;
        }[];
      };
      grant_support_access: {
        Args: {
          p_hours: number;
          p_organization_id: string;
          p_reason: string;
          p_support_user_id: string;
        };
        Returns: string;
      };
      inbox_add_note: {
        Args: { p_body: string; p_conversation_id: string };
        Returns: {
          author_user_id: string | null;
          body: string;
          conversation_id: string;
          created_at: string;
          id: string;
          organization_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "conversation_notes";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      inbox_add_tag: {
        Args: { p_conversation_id: string; p_tag: string };
        Returns: string[];
      };
      inbox_assign_conversation: {
        Args: { p_assignee_user_id?: string; p_conversation_id: string };
        Returns: {
          assigned_to: string | null;
          assignment_version: number;
          closed_at: string | null;
          created_at: string;
          first_human_response_at: string | null;
          handed_off_at: string | null;
          handoff_reason: string | null;
          handoff_state: string;
          id: string;
          last_message_at: string;
          lead_context: NonNullable<Json>;
          organization_id: string;
          priority: string;
          site_id: string;
          sla_due_at: string | null;
          status: string;
          summarized_through: string | null;
          summary: string | null;
          tags: string[];
          visitor_id: string;
          visitor_message_count: number;
        };
        SetofOptions: {
          from: "*";
          to: "conversations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      inbox_close_conversation: {
        Args: { p_conversation_id: string; p_expected_version: number };
        Returns: {
          assigned_to: string | null;
          assignment_version: number;
          closed_at: string | null;
          created_at: string;
          first_human_response_at: string | null;
          handed_off_at: string | null;
          handoff_reason: string | null;
          handoff_state: string;
          id: string;
          last_message_at: string;
          lead_context: NonNullable<Json>;
          organization_id: string;
          priority: string;
          site_id: string;
          sla_due_at: string | null;
          status: string;
          summarized_through: string | null;
          summary: string | null;
          tags: string[];
          visitor_id: string;
          visitor_message_count: number;
        };
        SetofOptions: {
          from: "*";
          to: "conversations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      inbox_mark_read: {
        Args: { p_conversation_id: string };
        Returns: undefined;
      };
      inbox_record_tool_event: {
        Args: {
          p_conversation_id: string;
          p_message_id: string;
          p_outcome: string;
          p_summary: Json;
          p_tool_name: string;
        };
        Returns: boolean;
      };
      inbox_release_to_bot: {
        Args: { p_conversation_id: string; p_expected_version: number };
        Returns: {
          assigned_to: string | null;
          assignment_version: number;
          closed_at: string | null;
          created_at: string;
          first_human_response_at: string | null;
          handed_off_at: string | null;
          handoff_reason: string | null;
          handoff_state: string;
          id: string;
          last_message_at: string;
          lead_context: NonNullable<Json>;
          organization_id: string;
          priority: string;
          site_id: string;
          sla_due_at: string | null;
          status: string;
          summarized_through: string | null;
          summary: string | null;
          tags: string[];
          visitor_id: string;
          visitor_message_count: number;
        };
        SetofOptions: {
          from: "*";
          to: "conversations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      inbox_remove_tag: {
        Args: { p_conversation_id: string; p_tag: string };
        Returns: string[];
      };
      inbox_request_agent_handoff: {
        Args: { p_conversation_id: string };
        Returns: boolean;
      };
      inbox_send_reply: {
        Args: { p_body: string; p_conversation_id: string };
        Returns: {
          attempts: number;
          author_user_id: string | null;
          body: string;
          citations: NonNullable<Json>;
          claimed_at: string | null;
          client_message_id: string | null;
          conversation_id: string;
          created_at: string;
          feedback: number | null;
          handoff: boolean;
          id: string;
          organization_id: string;
          prompt_version: string | null;
          reply_to: string | null;
          role: string;
          sender_type: string;
          status: string;
        };
        SetofOptions: {
          from: "*";
          to: "messages";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      inbox_set_lead_context: {
        Args: { p_context: Json; p_conversation_id: string };
        Returns: boolean;
      };
      inbox_set_priority: {
        Args: { p_conversation_id: string; p_priority: string };
        Returns: string;
      };
      inbox_takeover: {
        Args: {
          p_conversation_id: string;
          p_expected_version: number;
          p_reason: string;
          p_sla_minutes?: number;
        };
        Returns: {
          assigned_to: string | null;
          assignment_version: number;
          closed_at: string | null;
          created_at: string;
          first_human_response_at: string | null;
          handed_off_at: string | null;
          handoff_reason: string | null;
          handoff_state: string;
          id: string;
          last_message_at: string;
          lead_context: NonNullable<Json>;
          organization_id: string;
          priority: string;
          site_id: string;
          sla_due_at: string | null;
          status: string;
          summarized_through: string | null;
          summary: string | null;
          tags: string[];
          visitor_id: string;
          visitor_message_count: number;
        };
        SetofOptions: {
          from: "*";
          to: "conversations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      knowledge_source_sizes: {
        Args: { p_organization_id: string };
        Returns: {
          character_count: number;
          chunk_count: number;
          source_id: string;
        }[];
      };
      link_conversion_session_conversation: {
        Args: { p_conversation_id: string; p_session_id: string };
        Returns: string;
      };
      mark_assistant_installed: {
        Args: { p_site_id: string };
        Returns: undefined;
      };
      mark_knowledge_file_deleted: {
        Args: { p_document_id: string };
        Returns: undefined;
      };
      onboarding_status: { Args: { p_site_id: string }; Returns: Json };
      open_conversion_session: {
        Args: { p_schema_id: string };
        Returns: string;
      };
      open_conversion_session_v2: {
        Args: {
          p_expected_version_id: string;
          p_schema_id: string;
          p_surface: string;
        };
        Returns: string;
      };
      open_pilot_issue: {
        Args: {
          p_category: string;
          p_owner_id: string;
          p_pilot_site_id: string;
          p_severity: string;
          p_title: string;
        };
        Returns: string;
      };
      plan_features: { Args: { p_organization_id: string }; Returns: Json };
      platform_action_log: {
        Args: { p_organization_id?: string };
        Returns: {
          action: string;
          action_id: string;
          after_value: Json;
          before_value: Json;
          created_at: string;
          justification: string;
          organization_id: string;
          organization_name: string;
          reason_code: string;
          staff_name: string;
          staff_role: string;
          target_id: string;
          target_type: string;
        }[];
      };
      platform_activate_subscription: {
        Args: {
          p_justification: string;
          p_organization_id: string;
          p_plan_id: string;
          p_reason_code: string;
        };
        Returns: number;
      };
      platform_addon_purchases: {
        Args: { p_include_invoiced?: boolean };
        Returns: {
          addon_key: string;
          created_at: string;
          invoiced_at: string;
          metric: string;
          organization_id: string;
          organization_name: string;
          period_end: string;
          period_start: string;
          price_kurus: number;
          purchase_id: string;
          quantity: number;
          status: string;
          title: string;
        }[];
      };
      platform_addons: { Args: Record<PropertyKey, never>; Returns: Json };
      platform_change_plan: {
        Args: {
          p_justification: string;
          p_organization_id: string;
          p_plan_id: string;
          p_reason_code: string;
        };
        Returns: number;
      };
      platform_context: { Args: Record<PropertyKey, never>; Returns: Json };
      platform_create_customer: {
        Args: {
          p_justification: string;
          p_name: string;
          p_owner_email: string;
          p_reason_code: string;
          p_slug: string;
        };
        Returns: Json;
      };
      platform_decide_addon_purchase: {
        Args: {
          p_decision: string;
          p_justification: string;
          p_purchase_id: string;
          p_reason_code: string;
        };
        Returns: string;
      };
      platform_decide_plan_request: {
        Args: {
          p_decision: string;
          p_justification: string;
          p_reason_code: string;
          p_request_id: string;
        };
        Returns: string;
      };
      platform_end_support_grant: {
        Args: {
          p_grant_id: string;
          p_justification: string;
          p_reason_code: string;
        };
        Returns: undefined;
      };
      platform_grant_staff: {
        Args: { p_justification: string; p_role: string; p_user_id: string };
        Returns: undefined;
      };
      platform_list_staff: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          display_name: string;
          revoked_at: string;
          role: string;
          user_id: string;
        }[];
      };
      platform_mark_addon_invoiced: {
        Args: {
          p_justification: string;
          p_purchase_id: string;
          p_reason_code: string;
        };
        Returns: string;
      };
      platform_marketplace_queue: {
        Args: Record<PropertyKey, never>;
        Returns: {
          author_organization: string;
          created_at: string;
          definition: Json;
          description: string;
          finding_count: number;
          partner_name: string;
          review_note: string;
          review_status: string;
          reviewed_at: string;
          scan_status: string;
          template_id: string;
          template_name: string;
          version: number;
          version_id: string;
        }[];
      };
      platform_organization_billing: {
        Args: { p_organization_id: string };
        Returns: Json;
      };
      platform_organization_detail: {
        Args: { p_organization_id: string };
        Returns: Json;
      };
      platform_organizations: {
        Args: { p_search?: string };
        Returns: {
          active_overrides: number;
          active_support_grants: number;
          billing_mode: string;
          conversations_30d: number;
          created_at: string;
          last_activity_at: string;
          limits_reached: number;
          member_count: number;
          name: string;
          organization_id: string;
          plan_id: string;
          plan_name: string;
          site_count: number;
          slug: string;
          subscription_status: string;
        }[];
      };
      platform_pilot_sites: {
        Args: Record<PropertyKey, never>;
        Returns: {
          baseline_recorded: boolean;
          created_at: string;
          critical_issues: number;
          evidence_kind: string;
          interviews: number;
          last_review_week: string;
          open_issues: number;
          organization_id: string;
          organization_name: string;
          paid_intent: number;
          participation_consent: boolean;
          pilot_site_id: string;
          setup_minutes: number;
          site_name: string;
          status: string;
          vertical: string;
        }[];
      };
      platform_plan_catalog: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      platform_plan_requests: {
        Args: { p_organization_id?: string };
        Returns: {
          created_at: string;
          current_plan_id: string;
          current_plan_name: string;
          note: string;
          organization_id: string;
          organization_name: string;
          plan_id: string;
          plan_name: string;
          request_id: string;
          subscription_status: string;
        }[];
      };
      platform_release_gate_reports: {
        Args: Record<PropertyKey, never>;
        Returns: {
          acceptance_threshold: number;
          agent_id: string;
          created_at: string;
          critical_violations: number;
          dataset_version: string;
          failures: string[];
          model: string;
          organization_id: string;
          organization_name: string;
          pass_rate: number;
          passed: boolean;
          provider: string;
          report_id: string;
          rubric_version: string;
          simulated: boolean;
          site_name: string;
          total_cases: number;
        }[];
      };
      platform_review_template: {
        Args: {
          p_decision: string;
          p_justification: string;
          p_reason_code: string;
          p_version_id: string;
        };
        Returns: string;
      };
      platform_revoke_entitlement_override: {
        Args: {
          p_justification: string;
          p_metric: string;
          p_organization_id: string;
          p_reason_code: string;
        };
        Returns: undefined;
      };
      platform_revoke_staff: {
        Args: { p_justification: string; p_user_id: string };
        Returns: undefined;
      };
      platform_save_addon: {
        Args: {
          p_active: boolean;
          p_detail: string;
          p_justification: string;
          p_key: string;
          p_metric: string;
          p_price_kurus: number;
          p_quantity: number;
          p_reason_code: string;
          p_sort_order: number;
          p_title: string;
        };
        Returns: string;
      };
      platform_save_plan: {
        Args: {
          p_active: boolean;
          p_audience: string;
          p_description: string;
          p_features: Json;
          p_justification: string;
          p_name: string;
          p_plan_id: string;
          p_reason_code: string;
          p_recommended: boolean;
          p_sort_order: number;
          p_trial_days: number;
          p_visibility: string;
        };
        Returns: string;
      };
      platform_set_addon_cap: {
        Args: { p_cap: number; p_justification: string; p_reason_code: string };
        Returns: number;
      };
      platform_set_entitlement_override: {
        Args: {
          p_expires_at: string;
          p_grace_amount: number;
          p_hard_limit: number;
          p_justification: string;
          p_metric: string;
          p_organization_id: string;
          p_reason_code: string;
          p_soft_limit: number;
        };
        Returns: string;
      };
      platform_set_model_credit_rate: {
        Args: {
          p_credits: number;
          p_justification: string;
          p_model: string;
          p_reason_code: string;
        };
        Returns: number;
      };
      platform_set_pilot_status: {
        Args: {
          p_justification: string;
          p_pilot_site_id: string;
          p_reason_code: string;
          p_status: string;
        };
        Returns: string;
      };
      platform_set_plan_features: {
        Args: {
          p_features: Json;
          p_justification: string;
          p_plan_id: string;
          p_reason_code: string;
        };
        Returns: number;
      };
      platform_set_plan_limits: {
        Args: {
          p_justification: string;
          p_limits: Json;
          p_plan_id: string;
          p_reason_code: string;
        };
        Returns: number;
      };
      platform_set_plan_price: {
        Args: {
          p_annual_kurus: number;
          p_justification: string;
          p_monthly_kurus: number;
          p_plan_id: string;
          p_reason_code: string;
        };
        Returns: string;
      };
      platform_support_conversations: {
        Args: { p_organization_id: string };
        Returns: {
          conversation_id: string;
          last_message_at: string;
          message_count: number;
          site_name: string;
          started_at: string;
          status: string;
        }[];
      };
      platform_support_grants: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active: boolean;
          expires_at: string;
          grant_id: string;
          is_mine: boolean;
          organization_id: string;
          organization_name: string;
          reason: string;
          revoked_at: string;
          starts_at: string;
          support_user: string;
        }[];
      };
      public_plan_catalog: { Args: Record<PropertyKey, never>; Returns: Json };
      publish_agent_version: {
        Args: { p_agent_id: string; p_version_id: string };
        Returns: string;
      };
      publish_conversion_schema_version: {
        Args: { p_schema_id: string; p_version_id: string };
        Returns: string;
      };
      publish_flow_canvas_version: {
        Args: { p_schema_id: string; p_version_id: string };
        Returns: string;
      };
      publish_improvement_proposal: {
        Args: {
          p_acknowledged_risks: string[];
          p_note: string;
          p_proposal_id: string;
        };
        Returns: string;
      };
      publish_onboarding: { Args: { p_site_id: string }; Returns: string };
      publish_result_template_version: {
        Args: { p_template_id: string; p_version_id: string };
        Returns: string;
      };
      purchase_addon: {
        Args: {
          p_addon_key: string;
          p_confirmed_price_kurus: number;
          p_organization_id: string;
        };
        Returns: Json;
      };
      purge_site_conversations: {
        Args: { p_confirmation: string; p_site_id: string };
        Returns: Json;
      };
      purge_widget_runtime: {
        Args: Record<PropertyKey, never>;
        Returns: {
          removed_counters: number;
          removed_sessions: number;
        }[];
      };
      record_analytics_event: {
        Args: {
          p_campaign: string;
          p_event_type: string;
          p_field_key: string;
          p_id: string;
          p_lead_id: string;
          p_occurred_at: string;
          p_organization_id: string;
          p_properties: Json;
          p_session_id: string;
          p_site_id: string;
          p_surface: string;
        };
        Returns: boolean;
      };
      record_crm_outcome: {
        Args: {
          p_connector_config_id: string;
          p_currency?: string;
          p_event_id: string;
          p_event_kind?: string;
          p_external_id: string;
          p_lead_id?: string;
          p_lost_reason_code?: string;
          p_lost_reason_label?: string;
          p_occurred_at?: string;
          p_organization_id: string;
          p_outcome?: string;
          p_qualification_id?: string;
          p_revenue_minor?: number;
          p_schema_version_id?: string;
          p_session_id?: string;
          p_site_id: string;
          p_source?: string;
          p_stage_key?: string;
          p_stage_name?: string;
          p_variant_key?: string;
        };
        Returns: boolean;
      };
      record_knowledge_correction: {
        Args: { p_message_id: string; p_source_id: string };
        Returns: string;
      };
      record_lead_qualification: {
        Args: {
          p_allowed_routes: Json;
          p_band: string;
          p_conversation_id: string;
          p_dossier: Json;
          p_evidence: Json;
          p_input_hash: string;
          p_narrative_summary: string;
          p_reason_codes: Json;
          p_recommended_route: string;
          p_rubric_version_id: string;
          p_score: number;
        };
        Returns: string;
      };
      record_manual_crm_outcome: {
        Args: {
          p_currency?: string;
          p_event_id: string;
          p_event_kind: string;
          p_lost_reason_code?: string;
          p_lost_reason_label?: string;
          p_occurred_at?: string;
          p_opportunity_id: string;
          p_outcome?: string;
          p_override?: boolean;
          p_revenue_minor?: number;
          p_stage_key?: string;
          p_stage_name?: string;
        };
        Returns: boolean;
      };
      record_onboarding_preview: {
        Args: {
          p_actor_user_id: string;
          p_agent_version_id: string;
          p_handoff_offered: boolean;
          p_prompt: string;
          p_reply: string;
          p_site_id: string;
        };
        Returns: string;
      };
      record_pilot_baseline: {
        Args: {
          p_completions: number;
          p_period_end: string;
          p_period_start: string;
          p_pilot_site_id: string;
          p_qualified: number;
          p_starts: number;
          p_views: number;
        };
        Returns: undefined;
      };
      record_pilot_consent: {
        Args: {
          p_granted: boolean;
          p_pilot_site_id: string;
          p_purpose: string;
          p_source: string;
          p_text_version: string;
        };
        Returns: string;
      };
      record_pilot_interview: {
        Args: {
          p_ease_score: number;
          p_interviewed_on: string;
          p_notes: string;
          p_paid_continuation: string;
          p_pilot_site_id: string;
          p_top_blocker: string;
        };
        Returns: string;
      };
      record_pilot_setup: {
        Args: {
          p_completed_at: string;
          p_pilot_site_id: string;
          p_started_at: string;
        };
        Returns: number;
      };
      record_pilot_weekly_review: {
        Args: {
          p_pilot_site_id: string;
          p_snapshot: Json;
          p_summary: string;
          p_week_start: string;
        };
        Returns: string;
      };
      record_release_gate: {
        Args: {
          p_acceptance_threshold: number;
          p_agent_id: string;
          p_baseline_pass_rate: number;
          p_calibration_deviation: number;
          p_calibration_limit: number;
          p_critical_violations: number;
          p_dataset_version: string;
          p_model: string;
          p_pass_rate: number;
          p_provider: string;
          p_regression_tolerance: number;
          p_report_hash: string;
          p_rollback_plan: string;
          p_rubric_version: string;
          p_simulated: boolean;
          p_total_cases: number;
        };
        Returns: {
          failures: string[];
          id: string;
          passed: boolean;
        }[];
      };
      record_widget_filter_hit: {
        Args: { p_reason: string; p_site_id: string };
        Returns: undefined;
      };
      record_widget_page_context: {
        Args: { p_context: Json; p_session_id: string; p_trigger_id: string };
        Returns: undefined;
      };
      register_pilot_site: {
        Args: {
          p_evidence_kind: string;
          p_owner_id: string;
          p_site_id: string;
          p_vertical: string;
        };
        Returns: string;
      };
      reject_data_subject_request: {
        Args: { p_reason: string; p_request_id: string };
        Returns: undefined;
      };
      reject_improvement_proposal: {
        Args: { p_note: string; p_proposal_id: string };
        Returns: undefined;
      };
      reject_knowledge_change: {
        Args: { p_note: string; p_review_id: string };
        Returns: string;
      };
      remove_organization_member: {
        Args: { p_organization_id: string; p_user_id: string };
        Returns: undefined;
      };
      reply_credit_check: {
        Args: { p_model: string; p_organization_id: string };
        Returns: {
          allowed: boolean;
          credits: number;
          hard_limit: number;
          reason: string;
          used: number;
        }[];
      };
      request_client_approval: {
        Args: {
          p_organization_id: string;
          p_site_id: string;
          p_subject_id: string;
          p_subject_type: string;
          p_summary: string;
        };
        Returns: string;
      };
      request_knowledge_reindex: {
        Args: { p_source_id: string };
        Returns: string;
      };
      request_plan_change: {
        Args: { p_note?: string; p_organization_id: string; p_plan_id: string };
        Returns: string;
      };
      resolve_brand_kit: {
        Args: { p_organization_id: string; p_site_id?: string };
        Returns: Json;
      };
      retrieve_approved_knowledge: {
        Args: {
          p_match_count?: number;
          p_organization_id: string;
          p_query_embedding?: string;
          p_query_text: string;
          p_rrf_k?: number;
          p_site_id: string;
        };
        Returns: {
          chunk_id: string;
          fresh_until: string;
          fused_score: number;
          lexical_rank: number;
          page_reference: string;
          semantic_rank: number;
          snippet: string;
          source_id: string;
          source_title: string;
          source_url: string;
        }[];
      };
      retry_connector_job: { Args: { p_job_id: string }; Returns: boolean };
      retry_ingestion_job: { Args: { p_job_id: string }; Returns: number };
      review_flow_template_version: {
        Args: { p_decision: string; p_note: string; p_version_id: string };
        Returns: string;
      };
      revoke_data_subject_export_link: {
        Args: { p_link_id: string };
        Returns: undefined;
      };
      revoke_organization_invitation: {
        Args: { p_invitation_id: string };
        Returns: undefined;
      };
      revoke_site_key: { Args: { p_key_id: string }; Returns: undefined };
      revoke_support_access: {
        Args: { p_grant_id: string };
        Returns: undefined;
      };
      rollback_agent_version: {
        Args: { p_agent_id: string; p_target_version_id: string };
        Returns: string;
      };
      rollback_conversion_schema_version: {
        Args: { p_schema_id: string; p_version_id: string };
        Returns: string;
      };
      rollback_experiment: {
        Args: { p_experiment_id: string; p_reason: string };
        Returns: undefined;
      };
      rollback_improvement_proposal: {
        Args: { p_note: string; p_proposal_id: string };
        Returns: string;
      };
      rollback_knowledge_change: {
        Args: { p_note: string; p_review_id: string };
        Returns: string;
      };
      route_qualified_lead: {
        Args: {
          p_idempotency_key: string;
          p_qualification_id: string;
          p_route: string;
        };
        Returns: string;
      };
      run_retention: {
        Args: { p_now?: string; p_run_key: string };
        Returns: {
          counts: Json;
          organization_id: string;
        }[];
      };
      save_agent_draft: {
        Args: {
          p_agent_name: string;
          p_daily_cost_limit_micros: number;
          p_expected_draft_id: string;
          p_forbidden_topics: string[];
          p_handoff_policy: string;
          p_model: string;
          p_per_call_cost_limit_micros: number;
          p_provider: string;
          p_rate_limit_per_minute: number;
          p_site_id: string;
          p_source_ids: string[];
          p_tone: string;
          p_welcome_message: string;
        };
        Returns: string;
      };
      save_assistant_setup: {
        Args: {
          p_accent_color: string;
          p_role_description: string;
          p_site_id: string;
          p_starters: string[];
          p_widget_position: string;
        };
        Returns: undefined;
      };
      save_conversion_schema_draft: {
        Args: {
          p_definition: Json;
          p_expected_draft_id: string;
          p_name: string;
          p_schema_id: string;
          p_site_id: string;
        };
        Returns: string;
      };
      save_conversion_session_fields: {
        Args: { p_fields: Json; p_session_id: string };
        Returns: number;
      };
      save_flow_canvas_draft: {
        Args: {
          p_definition: Json;
          p_expected_draft_id: string;
          p_layout: Json;
          p_name: string;
          p_schema_id: string;
          p_site_id: string;
        };
        Returns: string;
      };
      save_result_template_draft: {
        Args: {
          p_definition: Json;
          p_expected_draft_id: string;
          p_name: string;
          p_site_id: string;
          p_template_id: string;
          p_template_key: string;
          p_vertical: string;
        };
        Returns: string;
      };
      save_widget_appearance: {
        Args: {
          p_accent_color: string;
          p_launcher_label: string;
          p_offset_x: number;
          p_offset_y: number;
          p_site_id: string;
          p_starters: string[];
          p_subtitle: string;
          p_widget_position: string;
        };
        Returns: undefined;
      };
      set_agent_emergency_stop: {
        Args: { p_agent_id: string; p_enabled: boolean };
        Returns: boolean;
      };
      set_agent_operation_mode: {
        Args: { p_agent_id: string; p_mode: string; p_reason_code: string };
        Returns: string;
      };
      set_assistant_line: {
        Args: { p_line: string; p_organization_id: string };
        Returns: string;
      };
      set_entitlement_override: {
        Args: {
          p_expires_at?: string;
          p_grace_amount: number;
          p_hard_limit: number;
          p_metric: string;
          p_organization_id: string;
          p_reason_code: string;
          p_soft_limit: number;
        };
        Returns: string;
      };
      set_experiment_paused: {
        Args: { p_experiment_id: string; p_note?: string; p_paused: boolean };
        Returns: undefined;
      };
      set_knowledge_source_freshness: {
        Args: { p_source_id: string; p_ttl_hours: number };
        Returns: string;
      };
      set_knowledge_source_lifecycle: {
        Args: { p_publication_status: string; p_source_id: string };
        Returns: {
          fresh_until: string;
          publication_status: string;
          source_id: string;
        }[];
      };
      set_pilot_status: {
        Args: { p_pilot_site_id: string; p_status: string };
        Returns: string;
      };
      set_retention_policy: {
        Args: {
          p_analytics_event_days: number;
          p_audit_event_days: number;
          p_conversation_days: number;
          p_inactive_visitor_days: number;
          p_organization_id: string;
          p_request_record_days: number;
          p_widget_session_days: number;
        };
        Returns: undefined;
      };
      shadow_review_report: {
        Args: { p_from: string; p_site_id: string; p_to: string };
        Returns: {
          acceptance_rate: number;
          accepted: number;
          decided: number;
          edit_rate: number;
          edited: number;
          pilot_conversations: number;
          rejected: number;
          rejection_rate: number;
          sample_ready: boolean;
        }[];
      };
      stage_shadow_review: {
        Args: {
          p_citations: Json;
          p_draft_body: string;
          p_prompt_version: string;
          p_reply_message_id: string;
          p_tool_proposals: Json;
        };
        Returns: string;
      };
      start_assistant_setup: {
        Args: {
          p_line: string;
          p_organization_id: string;
          p_platform?: string;
          p_site_name: string;
          p_website_url?: string;
        };
        Returns: string;
      };
      start_experiment: {
        Args: { p_experiment_id: string };
        Returns: undefined;
      };
      start_onboarding: {
        Args: {
          p_locale?: string;
          p_organization_id: string;
          p_public_name: string;
          p_site_name: string;
          p_template_key: string;
        };
        Returns: string;
      };
      submit_flow_template_version: {
        Args: { p_schema_version_id: string; p_template_id: string };
        Returns: string;
      };
      support_read_conversation: {
        Args: { p_conversation_id: string; p_organization_id: string };
        Returns: Json;
      };
      sync_experiment_conversions: {
        Args: { p_experiment_id: string };
        Returns: number;
      };
      update_ingestion_progress: {
        Args: { p_job_id: string; p_progress: number };
        Returns: undefined;
      };
      update_pilot_issue: {
        Args: { p_issue_id: string; p_status: string };
        Returns: string;
      };
      upsert_brand_kit: {
        Args: {
          p_agency_id: string;
          p_icon_path?: string;
          p_logo_path?: string;
          p_name: string;
          p_organization_id: string;
          p_site_id: string;
          p_tokens: Json;
        };
        Returns: string;
      };
      verify_data_subject_request: {
        Args: { p_method: string; p_request_id: string };
        Returns: undefined;
      };
      voice_append_segment: {
        Args: {
          p_body: string;
          p_first_audio_ms?: number;
          p_interrupted?: boolean;
          p_organization_id: string;
          p_session_id: string;
          p_speaker: string;
        };
        Returns: number;
      };
      voice_end_session: {
        Args: { p_organization_id: string; p_session_id: string };
        Returns: string;
      };
      voice_record_consent: {
        Args: {
          p_granted: boolean;
          p_organization_id: string;
          p_session_id: string;
          p_text_version: string;
        };
        Returns: string;
      };
      voice_start_session: {
        Args: {
          p_call_ref_hash: string;
          p_disclosure_version: string;
          p_organization_id: string;
          p_provider: string;
          p_site_id: string;
        };
        Returns: string;
      };
      voice_transfer_session: {
        Args: {
          p_organization_id: string;
          p_reason: string;
          p_session_id: string;
        };
        Returns: string;
      };
      widget_attach_visitor: {
        Args: {
          p_new_secret_hash: string;
          p_secret_hash: string;
          p_widget_session_id: string;
        };
        Returns: {
          conversation_id: string;
          memory_consent: boolean;
          outcome: string;
          resumed: boolean;
          visitor_id: string;
        }[];
      };
      widget_bootstrap: {
        Args: {
          p_client_hash: string;
          p_hostname: string;
          p_public_key: string;
        };
        Returns: {
          accent_color: string;
          environment: string;
          handoff_url: string;
          locale: string;
          organization_id: string;
          outcome: string;
          retry_after: number;
          site_id: string;
          site_key_id: string;
          site_name: string;
          widget_position: string;
          widget_title: string;
        }[];
      };
      widget_complete_reply: {
        Args: {
          p_body: string;
          p_citations: Json;
          p_handoff: boolean;
          p_prompt_version: string;
          p_reply_id: string;
          p_status: string;
        };
        Returns: boolean;
      };
      widget_conversation: {
        Args: { p_limit: number; p_widget_session_id: string };
        Returns: {
          body: string;
          citations: Json;
          client_message_id: string;
          conversation_id: string;
          created_at: string;
          feedback: number;
          handoff: boolean;
          memory_consent: boolean;
          message_id: string;
          reply_to: string;
          role: string;
          status: string;
          summarized_through: string;
          summary: string;
        }[];
      };
      widget_frame: {
        Args: {
          p_client_hash: string;
          p_hostname: string;
          p_site_key_id: string;
        };
        Returns: {
          accent_color: string;
          handoff_url: string;
          locale: string;
          outcome: string;
          retry_after: number;
          site_id: string;
          site_name: string;
          widget_title: string;
        }[];
      };
      widget_post_message: {
        Args: {
          p_body: string;
          p_client_message_id: string;
          p_widget_session_id: string;
        };
        Returns: {
          conversation_id: string;
          message_id: string;
          outcome: string;
          reply_body: string;
          reply_citations: Json;
          reply_handoff: boolean;
          reply_id: string;
          reply_status: string;
          retry_after: number;
        }[];
      };
      widget_post_message_metered: {
        Args: {
          p_body: string;
          p_client_message_id: string;
          p_widget_session_id: string;
        };
        Returns: {
          conversation_id: string;
          message_id: string;
          outcome: string;
          reply_body: string;
          reply_citations: Json;
          reply_handoff: boolean;
          reply_id: string;
          reply_status: string;
          retry_after: number;
        }[];
      };
      widget_request_human_handoff: {
        Args: { p_widget_session_id: string };
        Returns: string;
      };
      widget_set_feedback: {
        Args: {
          p_message_id: string;
          p_value: number;
          p_widget_session_id: string;
        };
        Returns: boolean;
      };
      widget_set_memory_consent: {
        Args: {
          p_granted: boolean;
          p_text_version: string;
          p_widget_session_id: string;
        };
        Returns: boolean;
      };
      widget_update_summary: {
        Args: {
          p_conversation_id: string;
          p_summary: string;
          p_through: string;
        };
        Returns: boolean;
      };
      withdraw_plan_change_request: {
        Args: { p_organization_id: string };
        Returns: boolean;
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

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
