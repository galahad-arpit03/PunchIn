
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "companies": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"name": string,"required_minutes": number,"time_zone": string,"weekly_off": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"name": string,"required_minutes"?: number,"time_zone"?: string,"weekly_off"?: (number)[]
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"name"?: string,"required_minutes"?: number,"time_zone"?: string,"weekly_off"?: (number)[]
                  }
                  Relationships: [
                    
                  ]
                },"corrections": {
                  Row: {
                    "at": string,"company_id": string,"created_at": string,"day": string,"decided_at": string | null,"decided_by": string | null,"id": string,"member_id": string,"reason": string,"status": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at": string,"company_id": string,"created_at"?: string,"day": string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"member_id": string,"reason": string,"status"?: string,"type": string
                  }
                  Update: {
                    "at"?: string,"company_id"?: string,"created_at"?: string,"day"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"member_id"?: string,"reason"?: string,"status"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "corrections_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "corrections_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "corrections_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"devices": {
                  Row: {
                    "android_id": string | null,"company_id": string,"created_at": string,"id": string,"key_hash": string,"label": string,"last_seen_at": string | null,"member_id": string,"punch_hash": string | null,"same_phone": boolean,"shared_with": string | null,"status": string,"unlock": string
                  }
                  ComputedFields: never
                  Insert: {
                    "android_id"?: string | null,"company_id": string,"created_at"?: string,"id"?: string,"key_hash": string,"label"?: string,"last_seen_at"?: string | null,"member_id": string,"punch_hash"?: string | null,"same_phone"?: boolean,"shared_with"?: string | null,"status": string,"unlock"?: string
                  }
                  Update: {
                    "android_id"?: string | null,"company_id"?: string,"created_at"?: string,"id"?: string,"key_hash"?: string,"label"?: string,"last_seen_at"?: string | null,"member_id"?: string,"punch_hash"?: string | null,"same_phone"?: boolean,"shared_with"?: string | null,"status"?: string,"unlock"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "devices_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devices_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devices_shared_with_fkey"
      columns: ["shared_with"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"members": {
                  Row: {
                    "company_id": string,"created_at": string,"email": string,"id": string,"name": string,"pin_allowed": boolean,"role": string,"status": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"email": string,"id": string,"name": string,"pin_allowed"?: boolean,"role": string,"status": string,"title"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"email"?: string,"id"?: string,"name"?: string,"pin_allowed"?: boolean,"role"?: string,"status"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "members_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"offices": {
                  Row: {
                    "company_id": string,"exit_radius": number,"id": string,"latitude": number,"longitude": number,"name": string,"punch_radius": number
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"exit_radius": number,"id"?: string,"latitude": number,"longitude": number,"name": string,"punch_radius": number
                  }
                  Update: {
                    "company_id"?: string,"exit_radius"?: number,"id"?: string,"latitude"?: number,"longitude"?: number,"name"?: string,"punch_radius"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "offices_company_id_fkey"
      columns: ["company_id"]
isOneToOne: true
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"punches": {
                  Row: {
                    "accuracy_m": number | null,"at": string,"company_id": string,"confirm_by": string | null,"day": string,"device_id": string | null,"distance_m": number | null,"id": string,"member_id": string,"review": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"source": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accuracy_m"?: number | null,"at"?: string,"company_id": string,"confirm_by"?: string | null,"day": string,"device_id"?: string | null,"distance_m"?: number | null,"id"?: string,"member_id": string,"review"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"source": string,"type": string
                  }
                  Update: {
                    "accuracy_m"?: number | null,"at"?: string,"company_id"?: string,"confirm_by"?: string | null,"day"?: string,"device_id"?: string | null,"distance_m"?: number | null,"id"?: string,"member_id"?: string,"review"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"source"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "punches_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "punches_device_id_fkey"
      columns: ["device_id"]
isOneToOne: false
      referencedRelation: "devices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "punches_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "punches_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"wfh_days": {
                  Row: {
                    "company_id": string,"created_at": string,"day": string,"decided_at": string | null,"decided_by": string | null,"member_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"day": string,"decided_at"?: string | null,"decided_by"?: string | null,"member_id": string,"status"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"day"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"member_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wfh_days_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wfh_days_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wfh_days_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "auto_punch":
{ Args: { "accuracy": number,"device_key": string,"lat": number,"lng": number,"mocked": boolean,"punch_type": string,"seconds_ago": number }; Returns: string
                           },
"cancel_join":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"confirm_arrival":
{ Args: { "punch_key": string }; Returns: undefined
                           },
"create_company":
{ Args: { "company_name": string,"person_name": string }; Returns: undefined
                           },
"decide_arrival":
{ Args: { "approve": boolean,"arrival": string }; Returns: undefined
                           },
"decide_correction":
{ Args: { "approve": boolean,"correction": string }; Returns: undefined
                           },
"decide_join":
{ Args: { "approve": boolean,"member": string }; Returns: undefined
                           },
"decide_phone":
{ Args: { "approve": boolean,"phone": string }; Returns: undefined
                           },
"decide_wfh":
{ Args: { "approve": boolean,"member": string,"on_day": string }; Returns: undefined
                           },
"join_company":
{ Args: { "company_code": string,"job_title": string,"person_name": string }; Returns: undefined
                           },
"punch":
{ Args: { "accuracy": number,"lat": number,"lng": number,"mocked": boolean,"punch_key": string,"punch_type": string }; Returns: {
              "accuracy_m": number | null,
"at": string,
"company_id": string,
"confirm_by": string | null,
"day": string,
"device_id": string | null,
"distance_m": number | null,
"id": string,
"member_id": string,
"review": string | null,
"reviewed_at": string | null,
"reviewed_by": string | null,
"source": string,
"type": string
            }
                          SetofOptions: {
        from: "*"
        to: "punches"
        isOneToOne: true
        isSetofReturn: false
      } },
"register_phone":
{ Args: { "auto_key": string,"phone_id": string,"phone_label": string,"phone_unlock": string,"punch_key": string }; Returns: string
                           },
"request_correction":
{ Args: { "at_time": string,"on_day": string,"punch_type": string,"why": string }; Returns: undefined
                           },
"save_office":
{ Args: { "exit_m": number,"lat": number,"lng": number,"office_name": string,"punch_m": number }; Returns: undefined
                           },
"save_rules":
{ Args: { "full_day_minutes": number,"off_days": (number)[] }; Returns: undefined
                           },
"server_time":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"set_pin_allowed":
{ Args: { "allowed": boolean,"member": string }; Returns: undefined
                           },
"set_wfh":
{ Args: { "marked": boolean,"on_day": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
