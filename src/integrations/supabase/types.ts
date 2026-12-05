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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_chat_messages: {
        Row: {
          created_at: string
          id: string
          metadata: NonNullable<Json>
          role_context: string
          speaker: string
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          role_context?: string
          speaker: string
          text: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          role_context?: string
          speaker?: string
          text?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_operations: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          idempotency_key: string
          input_revision: number | null
          operation_type: string
          owner_id: string
          result: Json | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          idempotency_key: string
          input_revision?: number | null
          operation_type: string
          owner_id: string
          result?: Json | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          idempotency_key?: string
          input_revision?: number | null
          operation_type?: string
          owner_id?: string
          result?: Json | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_product_assets: {
        Row: {
          batch_id: string
          byte_size: number
          checksum_sha256: string
          created_at: string
          id: string
          ignored: boolean
          mime_type: string
          original_filename: string
          owner_id: string
          rights_confirmed: boolean
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          byte_size: number
          checksum_sha256: string
          created_at?: string
          id?: string
          ignored?: boolean
          mime_type: string
          original_filename: string
          owner_id: string
          rights_confirmed?: boolean
          storage_path: string
        }
        Update: {
          batch_id?: string
          byte_size?: number
          checksum_sha256?: string
          created_at?: string
          id?: string
          ignored?: boolean
          mime_type?: string
          original_filename?: string
          owner_id?: string
          rights_confirmed?: boolean
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_product_assets_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "ai_product_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_product_batches: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          owner_id: string
          status: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          owner_id: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          owner_id?: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      ai_product_drafts: {
        Row: {
          batch_id: string
          created_at: string
          description: string | null
          facts: NonNullable<Json>
          id: string
          image_ids: string[]
          name: string | null
          owner_id: string
          price_pkr: number | null
          primary_category_id: string | null
          published_product_id: string | null
          revision: number
          secondary_category_ids: string[]
          seo: NonNullable<Json>
          slug: string | null
          sources: NonNullable<Json>
          status: string
          stock: number | null
          updated_at: string
          variants: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          created_at?: string
          description?: string | null
          facts?: NonNullable<Json>
          id?: string
          image_ids?: string[]
          name?: string | null
          owner_id: string
          price_pkr?: number | null
          primary_category_id?: string | null
          published_product_id?: string | null
          revision?: number
          secondary_category_ids?: string[]
          seo?: NonNullable<Json>
          slug?: string | null
          sources?: NonNullable<Json>
          status?: string
          stock?: number | null
          updated_at?: string
          variants?: NonNullable<Json>
        }
        Update: {
          batch_id?: string
          created_at?: string
          description?: string | null
          facts?: NonNullable<Json>
          id?: string
          image_ids?: string[]
          name?: string | null
          owner_id?: string
          price_pkr?: number | null
          primary_category_id?: string | null
          published_product_id?: string | null
          revision?: number
          secondary_category_ids?: string[]
          seo?: NonNullable<Json>
          slug?: string | null
          sources?: NonNullable<Json>
          status?: string
          stock?: number | null
          updated_at?: string
          variants?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "ai_product_drafts_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "ai_product_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_product_drafts_primary_category_id_fkey"
            columns: ["primary_category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_product_drafts_published_product_id_fkey"
            columns: ["published_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      custom_orders: {
        Row: {
          admin_notes: string | null
          budget: number | null
          color: string | null
          contact_name: string
          contact_phone: string
          created_at: string
          customer_decision_notes: string | null
          description: string
          id: string
          quote_notes: string | null
          quoted_price: number | null
          reference_images: string[]
          request_number: string
          size: string | null
          status: Database["public"]["Enums"]["custom_order_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          budget?: number | null
          color?: string | null
          contact_name: string
          contact_phone: string
          created_at?: string
          customer_decision_notes?: string | null
          description: string
          id?: string
          quote_notes?: string | null
          quoted_price?: number | null
          reference_images?: string[]
          request_number?: string
          size?: string | null
          status?: Database["public"]["Enums"]["custom_order_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          budget?: number | null
          color?: string | null
          contact_name?: string
          contact_phone?: string
          created_at?: string
          customer_decision_notes?: string | null
          description?: string
          id?: string
          quote_notes?: string | null
          quoted_price?: number | null
          reference_images?: string[]
          request_number?: string
          size?: string | null
          status?: Database["public"]["Enums"]["custom_order_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          custom_order_id: string | null
          id: string
          order_id: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          custom_order_id?: string | null
          id?: string
          order_id?: string | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          custom_order_id?: string | null
          id?: string
          order_id?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_custom_order_id_fkey"
            columns: ["custom_order_id"]
            isOneToOne: false
            referencedRelation: "custom_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          image_snapshot: string | null
          name_snapshot: string
          order_id: string
          price_snapshot: number
          product_id: string | null
          quantity: number
          variant_id: string | null
          variant_snapshot: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_snapshot?: string | null
          name_snapshot: string
          order_id: string
          price_snapshot: number
          product_id?: string | null
          quantity: number
          variant_id?: string | null
          variant_snapshot?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          image_snapshot?: string | null
          name_snapshot?: string
          order_id?: string
          price_snapshot?: number
          product_id?: string | null
          quantity?: number
          variant_id?: string | null
          variant_snapshot?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_events: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          order_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          order_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          order_id?: string
          status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "order_status_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          admin_notes: string | null
          created_at: string
          id: string
          notes: string | null
          order_number: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_reference: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          shipping_address: string
          shipping_city: string
          shipping_fee: number
          shipping_name: string
          shipping_phone: string
          status: Database["public"]["Enums"]["order_status"]
          subtotal: number
          total: number
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          order_number?: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_reference?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          shipping_address: string
          shipping_city: string
          shipping_fee?: number
          shipping_name: string
          shipping_phone: string
          status?: Database["public"]["Enums"]["order_status"]
          subtotal: number
          total: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          admin_notes?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          order_number?: string
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_reference?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          shipping_address?: string
          shipping_city?: string
          shipping_fee?: number
          shipping_name?: string
          shipping_phone?: string
          status?: Database["public"]["Enums"]["order_status"]
          subtotal?: number
          total?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      product_categories: {
        Row: {
          category_id: string
          created_at: string
          is_primary: boolean
          product_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          is_primary?: boolean
          product_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          is_primary?: boolean
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_categories_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          color: string | null
          created_at: string
          id: string
          price_adjustment: number
          product_id: string
          size: string | null
          stock: number
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          price_adjustment?: number
          product_id: string
          size?: string | null
          stock?: number
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          price_adjustment?: number
          product_id?: string
          size?: string | null
          stock?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category_id: string | null
          created_at: string
          description: string | null
          embedding: string | null
          id: string
          image_alt_by_url: NonNullable<Json>
          images: string[]
          is_active: boolean
          is_featured: boolean
          name: string
          price: number
          seo_description: string | null
          seo_tags: string[]
          seo_title: string | null
          slug: string
          stock: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          embedding?: string | null
          id?: string
          image_alt_by_url?: NonNullable<Json>
          images?: string[]
          is_active?: boolean
          is_featured?: boolean
          name: string
          price: number
          seo_description?: string | null
          seo_tags?: string[]
          seo_title?: string | null
          slug: string
          stock?: number
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          embedding?: string | null
          id?: string
          image_alt_by_url?: NonNullable<Json>
          images?: string[]
          is_active?: boolean
          is_featured?: boolean
          name?: string
          price?: number
          seo_description?: string | null
          seo_tags?: string[]
          seo_title?: string | null
          slug?: string
          stock?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          bank_details: string | null
          contact_email: string | null
          contact_phone: string | null
          currency: string
          easypaisa_name: string | null
          easypaisa_number: string | null
          id: number
          shipping_fee: number
          store_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bank_details?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          currency?: string
          easypaisa_name?: string | null
          easypaisa_number?: string | null
          id?: number
          shipping_fee?: number
          store_name?: string
          updated_at?: string
        }
        Update: {
          bank_details?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          currency?: string
          easypaisa_name?: string | null
          easypaisa_number?: string | null
          id?: number
          shipping_fee?: number
          store_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      confirm_order_atomic: {
        Args: {
          p_idempotency_key: string
          p_items?: Json
          p_notes?: string
          p_payment_method: Database["public"]["Enums"]["payment_method"]
          p_payment_reference?: string
          p_shipping_address: string
          p_shipping_city: string
          p_shipping_name: string
          p_shipping_phone: string
        }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      match_products_semantic: {
        Args: { match_count?: number; query_embedding: string }
        Returns: {
          description: string
          id: string
          images: string[]
          name: string
          price: number
          similarity: number
          slug: string
          stock: number
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "customer"
      custom_order_status:
        | "pending"
        | "quoted"
        | "approved"
        | "rejected"
        | "in_progress"
        | "completed"
        | "cancelled"
      order_status:
        | "pending"
        | "confirmed"
        | "in_progress"
        | "shipped"
        | "delivered"
        | "cancelled"
      payment_method: "cod" | "easypaisa"
      payment_status: "unpaid" | "awaiting_confirmation" | "paid" | "refunded"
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
      app_role: ["admin", "customer"],
      custom_order_status: [
        "pending",
        "quoted",
        "approved",
        "rejected",
        "in_progress",
        "completed",
        "cancelled",
      ],
      order_status: [
        "pending",
        "confirmed",
        "in_progress",
        "shipped",
        "delivered",
        "cancelled",
      ],
      payment_method: ["cod", "easypaisa"],
      payment_status: ["unpaid", "awaiting_confirmation", "paid", "refunded"],
    },
  },
} as const
