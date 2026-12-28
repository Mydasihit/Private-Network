
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "administrative_actions": {
                  Row: {
                    "action_type": string,"admin_user_id": string,"id": string,"performed_at": string,"reason": string | null,"target_id": string,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action_type": string,"admin_user_id": string,"id"?: string,"performed_at"?: string,"reason"?: string | null,"target_id": string,"target_type": string
                  }
                  Update: {
                    "action_type"?: string,"admin_user_id"?: string,"id"?: string,"performed_at"?: string,"reason"?: string | null,"target_id"?: string,"target_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "administrative_actions_admin_user_id_fkey"
      columns: ["admin_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"advertisers": {
                  Row: {
                    "business_name": string,"created_at": string,"id": string,"industry": string | null,"organization_id": string,"updated_at": string,"verification_status": Database["public"]['Enums']["verification_status"],"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_name": string,"created_at"?: string,"id"?: string,"industry"?: string | null,"organization_id": string,"updated_at"?: string,"verification_status"?: Database["public"]['Enums']["verification_status"],"website_url"?: string | null
                  }
                  Update: {
                    "business_name"?: string,"created_at"?: string,"id"?: string,"industry"?: string | null,"organization_id"?: string,"updated_at"?: string,"verification_status"?: Database["public"]['Enums']["verification_status"],"website_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "advertisers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"attribution_records": {
                  Row: {
                    "attributed_at": string,"attributed_value": number | null,"attribution_model": string,"attribution_weight": number,"conversion_event_id": string,"id": string,"placement_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attributed_at"?: string,"attributed_value"?: number | null,"attribution_model": string,"attribution_weight"?: number,"conversion_event_id": string,"id"?: string,"placement_id": string
                  }
                  Update: {
                    "attributed_at"?: string,"attributed_value"?: number | null,"attribution_model"?: string,"attribution_weight"?: number,"conversion_event_id"?: string,"id"?: string,"placement_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attribution_records_conversion_event_id_fkey"
      columns: ["conversion_event_id"]
isOneToOne: false
      referencedRelation: "conversion_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attribution_records_placement_id_fkey"
      columns: ["placement_id"]
isOneToOne: false
      referencedRelation: "placements"
      referencedColumns: ["id"]
    }
                  ]
                },"audience_evidence": {
                  Row: {
                    "audience_profile_id": string,"created_at": string,"evidence_path": string | null,"evidence_reference": string | null,"evidence_type": string,"id": string,"metadata": NonNullable<Json>,"social_account_id": string | null,"verification_status": Database["public"]['Enums']["verification_status"],"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audience_profile_id": string,"created_at"?: string,"evidence_path"?: string | null,"evidence_reference"?: string | null,"evidence_type": string,"id"?: string,"metadata"?: NonNullable<Json>,"social_account_id"?: string | null,"verification_status"?: Database["public"]['Enums']["verification_status"],"verified_at"?: string | null
                  }
                  Update: {
                    "audience_profile_id"?: string,"created_at"?: string,"evidence_path"?: string | null,"evidence_reference"?: string | null,"evidence_type"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"social_account_id"?: string | null,"verification_status"?: Database["public"]['Enums']["verification_status"],"verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audience_evidence_audience_profile_id_fkey"
      columns: ["audience_profile_id"]
isOneToOne: false
      referencedRelation: "audience_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audience_evidence_social_account_id_fkey"
      columns: ["social_account_id"]
isOneToOne: false
      referencedRelation: "social_accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"audience_profiles": {
                  Row: {
                    "created_at": string,"data_source": Database["public"]['Enums']["data_provenance"],"effective_from": string,"effective_to": string | null,"estimated_audience_size": number | null,"id": string,"publisher_id": string,"typical_status_views": number | null,"verification_status": Database["public"]['Enums']["verification_status"],"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data_source"?: Database["public"]['Enums']["data_provenance"],"effective_from"?: string,"effective_to"?: string | null,"estimated_audience_size"?: number | null,"id"?: string,"publisher_id": string,"typical_status_views"?: number | null,"verification_status"?: Database["public"]['Enums']["verification_status"],"version": number
                  }
                  Update: {
                    "created_at"?: string,"data_source"?: Database["public"]['Enums']["data_provenance"],"effective_from"?: string,"effective_to"?: string | null,"estimated_audience_size"?: number | null,"id"?: string,"publisher_id"?: string,"typical_status_views"?: number | null,"verification_status"?: Database["public"]['Enums']["verification_status"],"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "audience_profiles_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    }
                  ]
                },"audience_segments": {
                  Row: {
                    "audience_profile_id": string,"confidence_score": number | null,"created_at": string,"data_source": Database["public"]['Enums']["data_provenance"],"estimated_proportion": number | null,"id": string,"metadata": NonNullable<Json>,"segment_type": string,"segment_value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audience_profile_id": string,"confidence_score"?: number | null,"created_at"?: string,"data_source"?: Database["public"]['Enums']["data_provenance"],"estimated_proportion"?: number | null,"id"?: string,"metadata"?: NonNullable<Json>,"segment_type": string,"segment_value": string
                  }
                  Update: {
                    "audience_profile_id"?: string,"confidence_score"?: number | null,"created_at"?: string,"data_source"?: Database["public"]['Enums']["data_provenance"],"estimated_proportion"?: number | null,"id"?: string,"metadata"?: NonNullable<Json>,"segment_type"?: string,"segment_value"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audience_segments_audience_profile_id_fkey"
      columns: ["audience_profile_id"]
isOneToOne: false
      referencedRelation: "audience_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_user_id": string | null,"change_metadata": NonNullable<Json>,"created_at": string,"entity_id": string | null,"entity_type": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_user_id"?: string | null,"change_metadata"?: NonNullable<Json>,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"id"?: string
                  }
                  Update: {
                    "action"?: string,"actor_user_id"?: string | null,"change_metadata"?: NonNullable<Json>,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_actor_user_id_fkey"
      columns: ["actor_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_assignments": {
                  Row: {
                    "assigned_by": string | null,"campaign_id": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_by"?: string | null,"campaign_id": string,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "assigned_by"?: string | null,"campaign_id"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_assignments_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_assignments_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_assignments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_audience_requirements": {
                  Row: {
                    "campaign_id": string,"created_at": string,"id": string,"matching_priority": string,"requirement_type": string,"requirement_value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"created_at"?: string,"id"?: string,"matching_priority"?: string,"requirement_type": string,"requirement_value": string
                  }
                  Update: {
                    "campaign_id"?: string,"created_at"?: string,"id"?: string,"matching_priority"?: string,"requirement_type"?: string,"requirement_value"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_audience_requirements_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_budget_allocations": {
                  Row: {
                    "advertiser_wallet_id": string,"allocated_amount": number,"allocation_status": string,"campaign_budget_id": string,"created_at": string,"id": string,"ledger_transaction_id": string | null,"released_amount": number
                  }
                  ComputedFields: never
                  Insert: {
                    "advertiser_wallet_id": string,"allocated_amount": number,"allocation_status"?: string,"campaign_budget_id": string,"created_at"?: string,"id"?: string,"ledger_transaction_id"?: string | null,"released_amount"?: number
                  }
                  Update: {
                    "advertiser_wallet_id"?: string,"allocated_amount"?: number,"allocation_status"?: string,"campaign_budget_id"?: string,"created_at"?: string,"id"?: string,"ledger_transaction_id"?: string | null,"released_amount"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_budget_allocations_advertiser_wallet_id_fkey"
      columns: ["advertiser_wallet_id"]
isOneToOne: false
      referencedRelation: "wallets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_budget_allocations_campaign_budget_id_fkey"
      columns: ["campaign_budget_id"]
isOneToOne: false
      referencedRelation: "campaign_budgets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_budget_allocations_ledger_transaction_id_fkey"
      columns: ["ledger_transaction_id"]
isOneToOne: false
      referencedRelation: "ledger_transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_budgets": {
                  Row: {
                    "allocated_amount": number,"budget_status": string,"campaign_id": string,"click_allocated": number,"click_reserved": number,"click_spent": number,"created_at": string,"currency": string,"id": string,"reserved_amount": number,"spent_amount": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allocated_amount": number,"budget_status"?: string,"campaign_id": string,"click_allocated"?: number,"click_reserved"?: number,"click_spent"?: number,"created_at"?: string,"currency"?: string,"id"?: string,"reserved_amount"?: number,"spent_amount"?: number,"updated_at"?: string
                  }
                  Update: {
                    "allocated_amount"?: number,"budget_status"?: string,"campaign_id"?: string,"click_allocated"?: number,"click_reserved"?: number,"click_spent"?: number,"created_at"?: string,"currency"?: string,"id"?: string,"reserved_amount"?: number,"spent_amount"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_budgets_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: true
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_channels": {
                  Row: {
                    "campaign_id": string,"channel": string,"channel_requirements": NonNullable<Json>,"created_at": string,"id": string,"is_enabled": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"channel": string,"channel_requirements"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"is_enabled"?: boolean
                  }
                  Update: {
                    "campaign_id"?: string,"channel"?: string,"channel_requirements"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"is_enabled"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_channels_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_creatives": {
                  Row: {
                    "approval_status": string,"campaign_id": string,"created_at": string,"creative_asset_id": string,"id": string,"is_current": boolean,"is_primary": boolean,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approval_status"?: string,"campaign_id": string,"created_at"?: string,"creative_asset_id": string,"id"?: string,"is_current"?: boolean,"is_primary"?: boolean,"position"?: number
                  }
                  Update: {
                    "approval_status"?: string,"campaign_id"?: string,"created_at"?: string,"creative_asset_id"?: string,"id"?: string,"is_current"?: boolean,"is_primary"?: boolean,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_creatives_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_creatives_creative_asset_id_fkey"
      columns: ["creative_asset_id"]
isOneToOne: false
      referencedRelation: "creative_assets"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_edits": {
                  Row: {
                    "campaign_id": string,"changes": NonNullable<Json>,"created_at": string,"created_by": string,"decided_at": string | null,"decided_by": string | null,"edit_status": string,"id": string,"reason": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"changes": NonNullable<Json>,"created_at"?: string,"created_by": string,"decided_at"?: string | null,"decided_by"?: string | null,"edit_status"?: string,"id"?: string,"reason"?: string | null,"version"?: number
                  }
                  Update: {
                    "campaign_id"?: string,"changes"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"edit_status"?: string,"id"?: string,"reason"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_edits_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_edits_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_edits_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_objectives": {
                  Row: {
                    "campaign_id": string,"created_at": string,"id": string,"metadata": NonNullable<Json>,"objective_type": string,"success_metric": string | null,"target_value": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"created_at"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"objective_type": string,"success_metric"?: string | null,"target_value"?: number | null
                  }
                  Update: {
                    "campaign_id"?: string,"created_at"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"objective_type"?: string,"success_metric"?: string | null,"target_value"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_objectives_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_performance_summaries": {
                  Row: {
                    "campaign_id": string,"clicks": number,"conversion_value": number,"conversions": number,"created_at": string,"id": string,"reporting_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"clicks"?: number,"conversion_value"?: number,"conversions"?: number,"created_at"?: string,"id"?: string,"reporting_date": string
                  }
                  Update: {
                    "campaign_id"?: string,"clicks"?: number,"conversion_value"?: number,"conversions"?: number,"created_at"?: string,"id"?: string,"reporting_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_performance_summaries_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_reward_rules": {
                  Row: {
                    "asset_type": string | null,"campaign_id": string,"created_at": string,"currency": string,"effective_from": string,"effective_to": string | null,"id": string,"reward_amount": number,"reward_type": string,"rule_version": number,"trigger_condition": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_type"?: string | null,"campaign_id": string,"created_at"?: string,"currency"?: string,"effective_from"?: string,"effective_to"?: string | null,"id"?: string,"reward_amount": number,"reward_type": string,"rule_version"?: number,"trigger_condition"?: NonNullable<Json>
                  }
                  Update: {
                    "asset_type"?: string | null,"campaign_id"?: string,"created_at"?: string,"currency"?: string,"effective_from"?: string,"effective_to"?: string | null,"id"?: string,"reward_amount"?: number,"reward_type"?: string,"rule_version"?: number,"trigger_condition"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_reward_rules_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_status_history": {
                  Row: {
                    "campaign_id": string,"changed_at": string,"changed_by": string | null,"id": string,"new_status": Database["public"]['Enums']["campaign_status"],"previous_status": Database["public"]['Enums']["campaign_status"] | null,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"changed_at"?: string,"changed_by"?: string | null,"id"?: string,"new_status": Database["public"]['Enums']["campaign_status"],"previous_status"?: Database["public"]['Enums']["campaign_status"] | null,"reason"?: string | null
                  }
                  Update: {
                    "campaign_id"?: string,"changed_at"?: string,"changed_by"?: string | null,"id"?: string,"new_status"?: Database["public"]['Enums']["campaign_status"],"previous_status"?: Database["public"]['Enums']["campaign_status"] | null,"reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_status_history_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_status_history_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"campaigns": {
                  Row: {
                    "advertiser_id": string,"call_to_action": string | null,"campaign_status": Database["public"]['Enums']["campaign_status"],"caption": string | null,"content_format": string,"created_at": string,"created_by": string | null,"currency": string,"description": string | null,"destination_url": string | null,"dos_campaign_id": string | null,"end_date": string | null,"evidence_deadline_hours": number,"evidence_requirements": NonNullable<Json>,"id": string,"max_clicks": number | null,"max_placements": number | null,"max_placements_per_publisher": number,"name": string,"paused_by_staff": boolean,"platform_fee_rate": number,"product_or_service": string | null,"rejection_reason": string | null,"start_date": string | null,"submitted_at": string | null,"terms": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "advertiser_id": string,"call_to_action"?: string | null,"campaign_status"?: Database["public"]['Enums']["campaign_status"],"caption"?: string | null,"content_format"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"destination_url"?: string | null,"dos_campaign_id"?: string | null,"end_date"?: string | null,"evidence_deadline_hours"?: number,"evidence_requirements"?: NonNullable<Json>,"id"?: string,"max_clicks"?: number | null,"max_placements"?: number | null,"max_placements_per_publisher"?: number,"name": string,"paused_by_staff"?: boolean,"platform_fee_rate": number,"product_or_service"?: string | null,"rejection_reason"?: string | null,"start_date"?: string | null,"submitted_at"?: string | null,"terms"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "advertiser_id"?: string,"call_to_action"?: string | null,"campaign_status"?: Database["public"]['Enums']["campaign_status"],"caption"?: string | null,"content_format"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"destination_url"?: string | null,"dos_campaign_id"?: string | null,"end_date"?: string | null,"evidence_deadline_hours"?: number,"evidence_requirements"?: NonNullable<Json>,"id"?: string,"max_clicks"?: number | null,"max_placements"?: number | null,"max_placements_per_publisher"?: number,"name"?: string,"paused_by_staff"?: boolean,"platform_fee_rate"?: number,"product_or_service"?: string | null,"rejection_reason"?: string | null,"start_date"?: string | null,"submitted_at"?: string | null,"terms"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaigns_advertiser_id_fkey"
      columns: ["advertiser_id"]
isOneToOne: false
      referencedRelation: "advertisers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaigns_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"click_rewards": {
                  Row: {
                    "campaign_id": string,"click_status": string,"created_at": string,"fee": number,"id": string,"network": string | null,"placement_id": string,"reward": number,"visitor": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"click_status"?: string,"created_at"?: string,"fee": number,"id"?: string,"network"?: string | null,"placement_id": string,"reward": number,"visitor": string
                  }
                  Update: {
                    "campaign_id"?: string,"click_status"?: string,"created_at"?: string,"fee"?: number,"id"?: string,"network"?: string | null,"placement_id"?: string,"reward"?: number,"visitor"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "click_rewards_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "click_rewards_placement_id_fkey"
      columns: ["placement_id"]
isOneToOne: false
      referencedRelation: "placements"
      referencedColumns: ["id"]
    }
                  ]
                },"content_license_references": {
                  Row: {
                    "created_at": string,"creative_asset_id": string,"creator_reference_id": string | null,"id": string,"license_reference": string,"license_status": string,"permitted_usage": NonNullable<Json>,"valid_from": string | null,"valid_until": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"creative_asset_id": string,"creator_reference_id"?: string | null,"id"?: string,"license_reference": string,"license_status"?: string,"permitted_usage"?: NonNullable<Json>,"valid_from"?: string | null,"valid_until"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"creative_asset_id"?: string,"creator_reference_id"?: string | null,"id"?: string,"license_reference"?: string,"license_status"?: string,"permitted_usage"?: NonNullable<Json>,"valid_from"?: string | null,"valid_until"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "content_license_references_creative_asset_id_fkey"
      columns: ["creative_asset_id"]
isOneToOne: false
      referencedRelation: "creative_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "content_license_references_creator_reference_id_fkey"
      columns: ["creator_reference_id"]
isOneToOne: false
      referencedRelation: "creator_references"
      referencedColumns: ["id"]
    }
                  ]
                },"content_sources": {
                  Row: {
                    "created_at": string,"creative_asset_id": string,"creator_reference_id": string | null,"id": string,"source_reference": string | null,"source_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"creative_asset_id": string,"creator_reference_id"?: string | null,"id"?: string,"source_reference"?: string | null,"source_type": string
                  }
                  Update: {
                    "created_at"?: string,"creative_asset_id"?: string,"creator_reference_id"?: string | null,"id"?: string,"source_reference"?: string | null,"source_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "content_sources_creative_asset_id_fkey"
      columns: ["creative_asset_id"]
isOneToOne: false
      referencedRelation: "creative_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "content_sources_creator_reference_id_fkey"
      columns: ["creator_reference_id"]
isOneToOne: false
      referencedRelation: "creator_references"
      referencedColumns: ["id"]
    }
                  ]
                },"conversion_events": {
                  Row: {
                    "campaign_id": string,"conversion_type": string,"conversion_value": number | null,"currency": string | null,"external_reference": string | null,"id": string,"metadata": NonNullable<Json>,"occurred_at": string,"tracking_link_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"conversion_type": string,"conversion_value"?: number | null,"currency"?: string | null,"external_reference"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"occurred_at"?: string,"tracking_link_id"?: string | null
                  }
                  Update: {
                    "campaign_id"?: string,"conversion_type"?: string,"conversion_value"?: number | null,"currency"?: string | null,"external_reference"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"occurred_at"?: string,"tracking_link_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversion_events_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversion_events_tracking_link_id_fkey"
      columns: ["tracking_link_id"]
isOneToOne: false
      referencedRelation: "tracking_links"
      referencedColumns: ["id"]
    }
                  ]
                },"creative_assets": {
                  Row: {
                    "advertiser_id": string | null,"asset_type": string,"content_source": string,"created_at": string,"created_by": string | null,"description": string | null,"external_asset_url": string | null,"file_size_bytes": number | null,"id": string,"metadata": NonNullable<Json>,"mime_type": string | null,"rights_confirmed_at": string | null,"rights_confirmed_by": string | null,"storage_path": string | null,"title": string | null,"updated_at": string,"usage_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "advertiser_id"?: string | null,"asset_type": string,"content_source"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"external_asset_url"?: string | null,"file_size_bytes"?: number | null,"id"?: string,"metadata"?: NonNullable<Json>,"mime_type"?: string | null,"rights_confirmed_at"?: string | null,"rights_confirmed_by"?: string | null,"storage_path"?: string | null,"title"?: string | null,"updated_at"?: string,"usage_status"?: string
                  }
                  Update: {
                    "advertiser_id"?: string | null,"asset_type"?: string,"content_source"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"external_asset_url"?: string | null,"file_size_bytes"?: number | null,"id"?: string,"metadata"?: NonNullable<Json>,"mime_type"?: string | null,"rights_confirmed_at"?: string | null,"rights_confirmed_by"?: string | null,"storage_path"?: string | null,"title"?: string | null,"updated_at"?: string,"usage_status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "creative_assets_advertiser_id_fkey"
      columns: ["advertiser_id"]
isOneToOne: false
      referencedRelation: "advertisers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "creative_assets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "creative_assets_rights_confirmed_by_fkey"
      columns: ["rights_confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"creator_references": {
                  Row: {
                    "created_at": string,"creator_status": string,"external_creator_id": string | null,"id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"creator_status"?: string,"external_creator_id"?: string | null,"id"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"creator_status"?: string,"external_creator_id"?: string | null,"id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "creator_references_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"disputes": {
                  Row: {
                    "created_at": string,"description": string | null,"dispute_status": Database["public"]['Enums']["case_status"],"dispute_type": string,"id": string,"placement_id": string,"raised_by_user_id": string,"resolution": string | null,"resolved_at": string | null,"resolved_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"dispute_status"?: Database["public"]['Enums']["case_status"],"dispute_type": string,"id"?: string,"placement_id": string,"raised_by_user_id": string,"resolution"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"dispute_status"?: Database["public"]['Enums']["case_status"],"dispute_type"?: string,"id"?: string,"placement_id"?: string,"raised_by_user_id"?: string,"resolution"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "disputes_placement_id_fkey"
      columns: ["placement_id"]
isOneToOne: false
      referencedRelation: "placements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "disputes_raised_by_user_id_fkey"
      columns: ["raised_by_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "disputes_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"distribution_opportunities": {
                  Row: {
                    "campaign_id": string,"created_at": string,"creative_asset_id": string,"expires_at": string | null,"id": string,"opportunity_status": Database["public"]['Enums']["opportunity_status"],"target_publisher_count": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"created_at"?: string,"creative_asset_id": string,"expires_at"?: string | null,"id"?: string,"opportunity_status"?: Database["public"]['Enums']["opportunity_status"],"target_publisher_count"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "campaign_id"?: string,"created_at"?: string,"creative_asset_id"?: string,"expires_at"?: string | null,"id"?: string,"opportunity_status"?: Database["public"]['Enums']["opportunity_status"],"target_publisher_count"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "distribution_opportunities_campaign_id_creative_asset_id_fkey"
      columns: ["campaign_id","creative_asset_id"]
isOneToOne: false
      referencedRelation: "campaign_creatives"
      referencedColumns: ["campaign_id","creative_asset_id"]
    },{
      foreignKeyName: "distribution_opportunities_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    }
                  ]
                },"financial_accounts": {
                  Row: {
                    "account_code": string,"account_type": string,"campaign_id": string | null,"created_at": string,"currency": string,"id": string,"wallet_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_code": string,"account_type": string,"campaign_id"?: string | null,"created_at"?: string,"currency": string,"id"?: string,"wallet_id"?: string | null
                  }
                  Update: {
                    "account_code"?: string,"account_type"?: string,"campaign_id"?: string | null,"created_at"?: string,"currency"?: string,"id"?: string,"wallet_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "financial_accounts_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: true
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_accounts_wallet_id_fkey"
      columns: ["wallet_id"]
isOneToOne: true
      referencedRelation: "wallets"
      referencedColumns: ["id"]
    }
                  ]
                },"funding_transactions": {
                  Row: {
                    "advertiser_wallet_id": string,"amount": number,"bank_reference": string | null,"confirmed_at": string | null,"created_at": string,"currency": string,"decided_by": string | null,"decision_note": string | null,"id": string,"idempotency_key": string,"ledger_transaction_id": string | null,"payment_provider": string,"provider_reference": string,"requested_amount": number,"requested_by": string | null,"sent_at": string | null,"source": string,"transaction_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "advertiser_wallet_id": string,"amount": number,"bank_reference"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"currency": string,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"idempotency_key": string,"ledger_transaction_id"?: string | null,"payment_provider": string,"provider_reference": string,"requested_amount": number,"requested_by"?: string | null,"sent_at"?: string | null,"source"?: string,"transaction_status"?: string
                  }
                  Update: {
                    "advertiser_wallet_id"?: string,"amount"?: number,"bank_reference"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"currency"?: string,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"idempotency_key"?: string,"ledger_transaction_id"?: string | null,"payment_provider"?: string,"provider_reference"?: string,"requested_amount"?: number,"requested_by"?: string | null,"sent_at"?: string | null,"source"?: string,"transaction_status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "funding_transactions_advertiser_wallet_id_fkey"
      columns: ["advertiser_wallet_id"]
isOneToOne: false
      referencedRelation: "wallets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "funding_transactions_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "funding_transactions_ledger_transaction_id_fkey"
      columns: ["ledger_transaction_id"]
isOneToOne: false
      referencedRelation: "ledger_transactions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "funding_transactions_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ledger_entries": {
                  Row: {
                    "amount": number,"created_at": string,"currency": string,"entry_side": Database["public"]['Enums']["ledger_side"],"financial_account_id": string,"id": string,"ledger_transaction_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"currency": string,"entry_side": Database["public"]['Enums']["ledger_side"],"financial_account_id": string,"id"?: string,"ledger_transaction_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"currency"?: string,"entry_side"?: Database["public"]['Enums']["ledger_side"],"financial_account_id"?: string,"id"?: string,"ledger_transaction_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ledger_entries_financial_account_id_fkey"
      columns: ["financial_account_id"]
isOneToOne: false
      referencedRelation: "financial_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ledger_entries_ledger_transaction_id_fkey"
      columns: ["ledger_transaction_id"]
isOneToOne: false
      referencedRelation: "ledger_transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"ledger_transactions": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"idempotency_key": string,"posted_at": string,"source_id": string | null,"source_type": string | null,"transaction_reference": string,"transaction_status": string,"transaction_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"idempotency_key": string,"posted_at"?: string,"source_id"?: string | null,"source_type"?: string | null,"transaction_reference": string,"transaction_status"?: string,"transaction_type": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"idempotency_key"?: string,"posted_at"?: string,"source_id"?: string | null,"source_type"?: string | null,"transaction_reference"?: string,"transaction_status"?: string,"transaction_type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"legal_acceptances": {
                  Row: {
                    "accepted_at": string,"document": string,"user_id": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"document": string,"user_id": string,"version": string
                  }
                  Update: {
                    "accepted_at"?: string,"document"?: string,"user_id"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "legal_acceptances_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"moderation_cases": {
                  Row: {
                    "campaign_id": string | null,"case_status": Database["public"]['Enums']["case_status"],"case_type": string,"created_at": string,"decision": string | null,"id": string,"notes": string | null,"placement_id": string | null,"resolved_at": string | null,"reviewer_user_id": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id"?: string | null,"case_status"?: Database["public"]['Enums']["case_status"],"case_type": string,"created_at"?: string,"decision"?: string | null,"id"?: string,"notes"?: string | null,"placement_id"?: string | null,"resolved_at"?: string | null,"reviewer_user_id"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "campaign_id"?: string | null,"case_status"?: Database["public"]['Enums']["case_status"],"case_type"?: string,"created_at"?: string,"decision"?: string | null,"id"?: string,"notes"?: string | null,"placement_id"?: string | null,"resolved_at"?: string | null,"reviewer_user_id"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "moderation_cases_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_cases_placement_id_fkey"
      columns: ["placement_id"]
isOneToOne: false
      referencedRelation: "placements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_cases_reviewer_user_id_fkey"
      columns: ["reviewer_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_cases_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"id": string,"link_path": string | null,"notification_type": string,"read_at": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"link_path"?: string | null,"notification_type": string,"read_at"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"link_path"?: string | null,"notification_type"?: string,"read_at"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_members": {
                  Row: {
                    "created_at": string,"id": string,"membership_role": string,"membership_status": Database["public"]['Enums']["account_status"],"organization_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"membership_role"?: string,"membership_status"?: Database["public"]['Enums']["account_status"],"organization_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"membership_role"?: string,"membership_status"?: Database["public"]['Enums']["account_status"],"organization_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_members_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organization_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "city": string | null,"country_code": string,"created_at": string,"id": string,"name": string,"organization_status": Database["public"]['Enums']["account_status"],"organization_type": string,"registration_number": string | null,"state": string | null,"updated_at": string,"verification_status": Database["public"]['Enums']["verification_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string | null,"country_code"?: string,"created_at"?: string,"id"?: string,"name": string,"organization_status"?: Database["public"]['Enums']["account_status"],"organization_type": string,"registration_number"?: string | null,"state"?: string | null,"updated_at"?: string,"verification_status"?: Database["public"]['Enums']["verification_status"]
                  }
                  Update: {
                    "city"?: string | null,"country_code"?: string,"created_at"?: string,"id"?: string,"name"?: string,"organization_status"?: Database["public"]['Enums']["account_status"],"organization_type"?: string,"registration_number"?: string | null,"state"?: string | null,"updated_at"?: string,"verification_status"?: Database["public"]['Enums']["verification_status"]
                  }
                  Relationships: [
                    
                  ]
                },"outbox_events": {
                  Row: {
                    "created_at": string,"delivered_at": string | null,"entity_id": string,"entity_type": string,"event_name": string,"id": string,"payload": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"delivered_at"?: string | null,"entity_id": string,"entity_type": string,"event_name": string,"id"?: string,"payload"?: NonNullable<Json>
                  }
                  Update: {
                    "created_at"?: string,"delivered_at"?: string | null,"entity_id"?: string,"entity_type"?: string,"event_name"?: string,"id"?: string,"payload"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"payout_accounts": {
                  Row: {
                    "account_last4": string,"account_name": string,"bank_name": string,"created_at": string,"id": string,"is_active": boolean,"name_matches_profile": boolean,"payment_provider": string,"provider_recipient_code": string,"publisher_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_last4": string,"account_name": string,"bank_name": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name_matches_profile"?: boolean,"payment_provider": string,"provider_recipient_code": string,"publisher_id": string
                  }
                  Update: {
                    "account_last4"?: string,"account_name"?: string,"bank_name"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name_matches_profile"?: boolean,"payment_provider"?: string,"provider_recipient_code"?: string,"publisher_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payout_accounts_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"placement_evidence": {
                  Row: {
                    "content_fingerprint": string | null,"evidence_storage_path": string | null,"evidence_type": string,"evidence_url": string | null,"file_deleted_at": string | null,"id": string,"metadata": NonNullable<Json>,"placement_id": string,"submitted_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_fingerprint"?: string | null,"evidence_storage_path"?: string | null,"evidence_type": string,"evidence_url"?: string | null,"file_deleted_at"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"placement_id": string,"submitted_at"?: string
                  }
                  Update: {
                    "content_fingerprint"?: string | null,"evidence_storage_path"?: string | null,"evidence_type"?: string,"evidence_url"?: string | null,"file_deleted_at"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"placement_id"?: string,"submitted_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "placement_evidence_placement_id_fkey"
      columns: ["placement_id"]
isOneToOne: false
      referencedRelation: "placements"
      referencedColumns: ["id"]
    }
                  ]
                },"placement_reviews": {
                  Row: {
                    "decision": Database["public"]['Enums']["review_decision"],"id": string,"placement_id": string,"review_notes": string | null,"reviewed_at": string,"reviewer_user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "decision": Database["public"]['Enums']["review_decision"],"id"?: string,"placement_id": string,"review_notes"?: string | null,"reviewed_at"?: string,"reviewer_user_id": string
                  }
                  Update: {
                    "decision"?: Database["public"]['Enums']["review_decision"],"id"?: string,"placement_id"?: string,"review_notes"?: string | null,"reviewed_at"?: string,"reviewer_user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "placement_reviews_placement_id_fkey"
      columns: ["placement_id"]
isOneToOne: false
      referencedRelation: "placements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "placement_reviews_reviewer_user_id_fkey"
      columns: ["reviewer_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"placement_status_history": {
                  Row: {
                    "changed_at": string,"changed_by": string | null,"id": string,"new_status": Database["public"]['Enums']["placement_status"],"placement_id": string,"previous_status": Database["public"]['Enums']["placement_status"] | null,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string | null,"id"?: string,"new_status": Database["public"]['Enums']["placement_status"],"placement_id": string,"previous_status"?: Database["public"]['Enums']["placement_status"] | null,"reason"?: string | null
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string | null,"id"?: string,"new_status"?: Database["public"]['Enums']["placement_status"],"placement_id"?: string,"previous_status"?: Database["public"]['Enums']["placement_status"] | null,"reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "placement_status_history_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "placement_status_history_placement_id_fkey"
      columns: ["placement_id"]
isOneToOne: false
      referencedRelation: "placements"
      referencedColumns: ["id"]
    }
                  ]
                },"placements": {
                  Row: {
                    "agreed_click_reward": number | null,"agreed_reward": number,"campaign_channel_id": string,"campaign_id": string,"can_resubmit": boolean,"click_fee": number | null,"click_limit": number | null,"click_rule_id": string | null,"click_state": string | null,"completed_at": string | null,"created_at": string,"creative_asset_id": string,"creative_snapshot": NonNullable<Json>,"currency": string,"distribution_opportunity_id": string | null,"evidence_due_at": string | null,"id": string,"initiated_at": string,"placement_status": Database["public"]['Enums']["placement_status"],"platform_fee": number,"published_at": string | null,"publisher_id": string,"review_note": string | null,"reward_rule_id": string,"reward_rule_snapshot": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agreed_click_reward"?: number | null,"agreed_reward": number,"campaign_channel_id": string,"campaign_id": string,"can_resubmit"?: boolean,"click_fee"?: number | null,"click_limit"?: number | null,"click_rule_id"?: string | null,"click_state"?: string | null,"completed_at"?: string | null,"created_at"?: string,"creative_asset_id": string,"creative_snapshot": NonNullable<Json>,"currency"?: string,"distribution_opportunity_id"?: string | null,"evidence_due_at"?: string | null,"id"?: string,"initiated_at"?: string,"placement_status"?: Database["public"]['Enums']["placement_status"],"platform_fee": number,"published_at"?: string | null,"publisher_id": string,"review_note"?: string | null,"reward_rule_id": string,"reward_rule_snapshot": NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "agreed_click_reward"?: number | null,"agreed_reward"?: number,"campaign_channel_id"?: string,"campaign_id"?: string,"can_resubmit"?: boolean,"click_fee"?: number | null,"click_limit"?: number | null,"click_rule_id"?: string | null,"click_state"?: string | null,"completed_at"?: string | null,"created_at"?: string,"creative_asset_id"?: string,"creative_snapshot"?: NonNullable<Json>,"currency"?: string,"distribution_opportunity_id"?: string | null,"evidence_due_at"?: string | null,"id"?: string,"initiated_at"?: string,"placement_status"?: Database["public"]['Enums']["placement_status"],"platform_fee"?: number,"published_at"?: string | null,"publisher_id"?: string,"review_note"?: string | null,"reward_rule_id"?: string,"reward_rule_snapshot"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "placements_campaign_id_campaign_channel_id_fkey"
      columns: ["campaign_id","campaign_channel_id"]
isOneToOne: false
      referencedRelation: "campaign_channels"
      referencedColumns: ["campaign_id","id"]
    },{
      foreignKeyName: "placements_campaign_id_click_rule_id_fkey"
      columns: ["campaign_id","click_rule_id"]
isOneToOne: false
      referencedRelation: "campaign_reward_rules"
      referencedColumns: ["campaign_id","id"]
    },{
      foreignKeyName: "placements_campaign_id_creative_asset_id_fkey"
      columns: ["campaign_id","creative_asset_id"]
isOneToOne: false
      referencedRelation: "campaign_creatives"
      referencedColumns: ["campaign_id","creative_asset_id"]
    },{
      foreignKeyName: "placements_campaign_id_distribution_opportunity_id_fkey"
      columns: ["campaign_id","distribution_opportunity_id"]
isOneToOne: false
      referencedRelation: "distribution_opportunities"
      referencedColumns: ["campaign_id","id"]
    },{
      foreignKeyName: "placements_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "placements_campaign_id_reward_rule_id_fkey"
      columns: ["campaign_id","reward_rule_id"]
isOneToOne: false
      referencedRelation: "campaign_reward_rules"
      referencedColumns: ["campaign_id","id"]
    },{
      foreignKeyName: "placements_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_revenue": {
                  Row: {
                    "amount": number,"campaign_id": string | null,"currency": string,"id": string,"ledger_transaction_id": string | null,"placement_id": string | null,"recorded_at": string,"revenue_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"campaign_id"?: string | null,"currency": string,"id"?: string,"ledger_transaction_id"?: string | null,"placement_id"?: string | null,"recorded_at"?: string,"revenue_type": string
                  }
                  Update: {
                    "amount"?: number,"campaign_id"?: string | null,"currency"?: string,"id"?: string,"ledger_transaction_id"?: string | null,"placement_id"?: string | null,"recorded_at"?: string,"revenue_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_revenue_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "platform_revenue_ledger_transaction_id_fkey"
      columns: ["ledger_transaction_id"]
isOneToOne: false
      referencedRelation: "ledger_transactions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "platform_revenue_placement_id_fkey"
      columns: ["placement_id"]
isOneToOne: false
      referencedRelation: "placements"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_settings": {
                  Row: {
                    "description": string,"is_public": boolean,"key": string,"maximum": number | null,"minimum": number | null,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "description": string,"is_public"?: boolean,"key": string,"maximum"?: number | null,"minimum"?: number | null,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "description"?: string,"is_public"?: boolean,"key"?: string,"maximum"?: number | null,"minimum"?: number | null,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "account_status": Database["public"]['Enums']["account_status"],"avatar_path": string | null,"created_at": string,"full_name": string | null,"id": string,"phone": string | null,"updated_at": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_status"?: Database["public"]['Enums']["account_status"],"avatar_path"?: string | null,"created_at"?: string,"full_name"?: string | null,"id": string,"phone"?: string | null,"updated_at"?: string,"username"?: string | null
                  }
                  Update: {
                    "account_status"?: Database["public"]['Enums']["account_status"],"avatar_path"?: string | null,"created_at"?: string,"full_name"?: string | null,"id"?: string,"phone"?: string | null,"updated_at"?: string,"username"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"publisher_availability": {
                  Row: {
                    "availability_status": string,"created_at": string,"effective_from": string,"effective_to": string | null,"id": string,"participation_preferences": NonNullable<Json>,"publisher_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "availability_status": string,"created_at"?: string,"effective_from"?: string,"effective_to"?: string | null,"id"?: string,"participation_preferences"?: NonNullable<Json>,"publisher_id": string
                  }
                  Update: {
                    "availability_status"?: string,"created_at"?: string,"effective_from"?: string,"effective_to"?: string | null,"id"?: string,"participation_preferences"?: NonNullable<Json>,"publisher_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "publisher_availability_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    }
                  ]
                },"publisher_biodata": {
                  Row: {
                    "area": string | null,"biography": string | null,"city": string | null,"country_code": string | null,"created_at": string,"date_of_birth": string | null,"employment_status": string | null,"gender": string | null,"id": string,"industry": string | null,"institution": string | null,"interests": NonNullable<Json>,"languages": NonNullable<Json>,"occupation": string | null,"publisher_id": string,"state": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "area"?: string | null,"biography"?: string | null,"city"?: string | null,"country_code"?: string | null,"created_at"?: string,"date_of_birth"?: string | null,"employment_status"?: string | null,"gender"?: string | null,"id"?: string,"industry"?: string | null,"institution"?: string | null,"interests"?: NonNullable<Json>,"languages"?: NonNullable<Json>,"occupation"?: string | null,"publisher_id": string,"state"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "area"?: string | null,"biography"?: string | null,"city"?: string | null,"country_code"?: string | null,"created_at"?: string,"date_of_birth"?: string | null,"employment_status"?: string | null,"gender"?: string | null,"id"?: string,"industry"?: string | null,"institution"?: string | null,"interests"?: NonNullable<Json>,"languages"?: NonNullable<Json>,"occupation"?: string | null,"publisher_id"?: string,"state"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "publisher_biodata_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: true
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    }
                  ]
                },"publisher_matches": {
                  Row: {
                    "allocation_source": string,"distribution_opportunity_id": string,"id": string,"match_reason": NonNullable<Json>,"match_score": number | null,"matched_at": string,"publisher_id": string,"responded_at": string | null,"response_status": Database["public"]['Enums']["match_status"],"saved_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allocation_source"?: string,"distribution_opportunity_id": string,"id"?: string,"match_reason"?: NonNullable<Json>,"match_score"?: number | null,"matched_at"?: string,"publisher_id": string,"responded_at"?: string | null,"response_status"?: Database["public"]['Enums']["match_status"],"saved_at"?: string | null
                  }
                  Update: {
                    "allocation_source"?: string,"distribution_opportunity_id"?: string,"id"?: string,"match_reason"?: NonNullable<Json>,"match_score"?: number | null,"matched_at"?: string,"publisher_id"?: string,"responded_at"?: string | null,"response_status"?: Database["public"]['Enums']["match_status"],"saved_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "publisher_matches_distribution_opportunity_id_fkey"
      columns: ["distribution_opportunity_id"]
isOneToOne: false
      referencedRelation: "distribution_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publisher_matches_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    }
                  ]
                },"publisher_performance_summaries": {
                  Row: {
                    "clicks": number,"conversions": number,"created_at": string,"id": string,"placements": number,"publisher_id": string,"reporting_date": string,"rewards_earned": number
                  }
                  ComputedFields: never
                  Insert: {
                    "clicks"?: number,"conversions"?: number,"created_at"?: string,"id"?: string,"placements"?: number,"publisher_id": string,"reporting_date": string,"rewards_earned"?: number
                  }
                  Update: {
                    "clicks"?: number,"conversions"?: number,"created_at"?: string,"id"?: string,"placements"?: number,"publisher_id"?: string,"reporting_date"?: string,"rewards_earned"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "publisher_performance_summaries_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    }
                  ]
                },"publishers": {
                  Row: {
                    "created_at": string,"id": string,"onboarding_completed": boolean,"publisher_status": Database["public"]['Enums']["publisher_status"],"updated_at": string,"user_id": string,"verification_status": Database["public"]['Enums']["verification_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"onboarding_completed"?: boolean,"publisher_status"?: Database["public"]['Enums']["publisher_status"],"updated_at"?: string,"user_id": string,"verification_status"?: Database["public"]['Enums']["verification_status"]
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"onboarding_completed"?: boolean,"publisher_status"?: Database["public"]['Enums']["publisher_status"],"updated_at"?: string,"user_id"?: string,"verification_status"?: Database["public"]['Enums']["verification_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "publishers_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"publishing_instructions": {
                  Row: {
                    "created_at": string,"id": string,"instruction_content": string | null,"instruction_type": string,"placement_id": string,"publishing_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"instruction_content"?: string | null,"instruction_type": string,"placement_id": string,"publishing_url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"instruction_content"?: string | null,"instruction_type"?: string,"placement_id"?: string,"publishing_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "publishing_instructions_placement_id_fkey"
      columns: ["placement_id"]
isOneToOne: false
      referencedRelation: "placements"
      referencedColumns: ["id"]
    }
                  ]
                },"reconciliations": {
                  Row: {
                    "created_at": string,"difference": number | null,"id": string,"ledger_balance": number,"note": string | null,"recorded_by": string,"statement_balance": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"difference"?: never,"id"?: string,"ledger_balance": number,"note"?: string | null,"recorded_by": string,"statement_balance": number
                  }
                  Update: {
                    "created_at"?: string,"difference"?: never,"id"?: string,"ledger_balance"?: number,"note"?: string | null,"recorded_by"?: string,"statement_balance"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "reconciliations_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reward_obligations": {
                  Row: {
                    "approved_at": string | null,"created_at": string,"credited_at": string | null,"currency": string,"id": string,"ledger_transaction_id": string | null,"obligation_status": Database["public"]['Enums']["reward_status"],"placement_id": string,"publisher_wallet_id": string,"recovered_amount": number | null,"reversed_at": string | null,"reward_amount": number,"reward_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"created_at"?: string,"credited_at"?: string | null,"currency": string,"id"?: string,"ledger_transaction_id"?: string | null,"obligation_status"?: Database["public"]['Enums']["reward_status"],"placement_id": string,"publisher_wallet_id": string,"recovered_amount"?: number | null,"reversed_at"?: string | null,"reward_amount": number,"reward_type"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"created_at"?: string,"credited_at"?: string | null,"currency"?: string,"id"?: string,"ledger_transaction_id"?: string | null,"obligation_status"?: Database["public"]['Enums']["reward_status"],"placement_id"?: string,"publisher_wallet_id"?: string,"recovered_amount"?: number | null,"reversed_at"?: string | null,"reward_amount"?: number,"reward_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reward_obligations_ledger_transaction_id_fkey"
      columns: ["ledger_transaction_id"]
isOneToOne: false
      referencedRelation: "ledger_transactions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reward_obligations_placement_id_fkey"
      columns: ["placement_id"]
isOneToOne: false
      referencedRelation: "placements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reward_obligations_publisher_wallet_id_fkey"
      columns: ["publisher_wallet_id"]
isOneToOne: false
      referencedRelation: "wallets"
      referencedColumns: ["id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "id": string,"permission_id": string,"role_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"permission_id": string,"role_id": string
                  }
                  Update: {
                    "id"?: string,"permission_id"?: string,"role_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_id_fkey"
      columns: ["permission_id"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_permissions_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"social_accounts": {
                  Row: {
                    "connection_status": string,"created_at": string,"follower_count": number | null,"id": string,"last_verified_at": string | null,"metadata": NonNullable<Json>,"platform": string,"profile_url": string | null,"publisher_id": string,"updated_at": string,"username": string | null,"verification_status": Database["public"]['Enums']["verification_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "connection_status"?: string,"created_at"?: string,"follower_count"?: number | null,"id"?: string,"last_verified_at"?: string | null,"metadata"?: NonNullable<Json>,"platform": string,"profile_url"?: string | null,"publisher_id": string,"updated_at"?: string,"username"?: string | null,"verification_status"?: Database["public"]['Enums']["verification_status"]
                  }
                  Update: {
                    "connection_status"?: string,"created_at"?: string,"follower_count"?: number | null,"id"?: string,"last_verified_at"?: string | null,"metadata"?: NonNullable<Json>,"platform"?: string,"profile_url"?: string | null,"publisher_id"?: string,"updated_at"?: string,"username"?: string | null,"verification_status"?: Database["public"]['Enums']["verification_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "social_accounts_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    }
                  ]
                },"tracking_events": {
                  Row: {
                    "anonymous_visitor_id": string | null,"event_metadata": NonNullable<Json>,"event_type": string,"id": string,"occurred_at": string,"tracking_link_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "anonymous_visitor_id"?: string | null,"event_metadata"?: NonNullable<Json>,"event_type": string,"id"?: string,"occurred_at"?: string,"tracking_link_id": string
                  }
                  Update: {
                    "anonymous_visitor_id"?: string | null,"event_metadata"?: NonNullable<Json>,"event_type"?: string,"id"?: string,"occurred_at"?: string,"tracking_link_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tracking_events_tracking_link_id_fkey"
      columns: ["tracking_link_id"]
isOneToOne: false
      referencedRelation: "tracking_links"
      referencedColumns: ["id"]
    }
                  ]
                },"tracking_links": {
                  Row: {
                    "created_at": string,"destination_url": string,"expires_at": string | null,"id": string,"link_status": string,"placement_id": string,"tracking_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"destination_url": string,"expires_at"?: string | null,"id"?: string,"link_status"?: string,"placement_id": string,"tracking_code": string
                  }
                  Update: {
                    "created_at"?: string,"destination_url"?: string,"expires_at"?: string | null,"id"?: string,"link_status"?: string,"placement_id"?: string,"tracking_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tracking_links_placement_id_fkey"
      columns: ["placement_id"]
isOneToOne: false
      referencedRelation: "placements"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "assigned_by": string | null,"created_at": string,"id": string,"role_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_by"?: string | null,"created_at"?: string,"id"?: string,"role_id": string,"user_id": string
                  }
                  Update: {
                    "assigned_by"?: string | null,"created_at"?: string,"id"?: string,"role_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_roles_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"verification_cases": {
                  Row: {
                    "case_status": Database["public"]['Enums']["case_status"],"created_at": string,"decision": string | null,"decision_reason": string | null,"id": string,"organization_id": string | null,"resolved_at": string | null,"reviewer_user_id": string | null,"user_id": string | null,"verification_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "case_status"?: Database["public"]['Enums']["case_status"],"created_at"?: string,"decision"?: string | null,"decision_reason"?: string | null,"id"?: string,"organization_id"?: string | null,"resolved_at"?: string | null,"reviewer_user_id"?: string | null,"user_id"?: string | null,"verification_type": string
                  }
                  Update: {
                    "case_status"?: Database["public"]['Enums']["case_status"],"created_at"?: string,"decision"?: string | null,"decision_reason"?: string | null,"id"?: string,"organization_id"?: string | null,"resolved_at"?: string | null,"reviewer_user_id"?: string | null,"user_id"?: string | null,"verification_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "verification_cases_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "verification_cases_reviewer_user_id_fkey"
      columns: ["reviewer_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "verification_cases_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"wallets": {
                  Row: {
                    "advertiser_id": string | null,"created_at": string,"currency": string,"id": string,"publisher_id": string | null,"wallet_status": Database["public"]['Enums']["wallet_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "advertiser_id"?: string | null,"created_at"?: string,"currency"?: string,"id"?: string,"publisher_id"?: string | null,"wallet_status"?: Database["public"]['Enums']["wallet_status"]
                  }
                  Update: {
                    "advertiser_id"?: string | null,"created_at"?: string,"currency"?: string,"id"?: string,"publisher_id"?: string | null,"wallet_status"?: Database["public"]['Enums']["wallet_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "wallets_advertiser_id_fkey"
      columns: ["advertiser_id"]
isOneToOne: false
      referencedRelation: "advertisers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallets_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    }
                  ]
                },"withdrawal_requests": {
                  Row: {
                    "amount": number,"currency": string,"decided_by": string | null,"decision_reason": string | null,"id": string,"idempotency_key": string,"ledger_transaction_id": string | null,"payout_account_id": string,"payout_provider": string | null,"payout_reference": string | null,"processed_at": string | null,"provider_fee": number,"publisher_wallet_id": string,"requested_at": string,"withdrawal_status": Database["public"]['Enums']["withdrawal_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"currency": string,"decided_by"?: string | null,"decision_reason"?: string | null,"id"?: string,"idempotency_key": string,"ledger_transaction_id"?: string | null,"payout_account_id": string,"payout_provider"?: string | null,"payout_reference"?: string | null,"processed_at"?: string | null,"provider_fee"?: number,"publisher_wallet_id": string,"requested_at"?: string,"withdrawal_status"?: Database["public"]['Enums']["withdrawal_status"]
                  }
                  Update: {
                    "amount"?: number,"currency"?: string,"decided_by"?: string | null,"decision_reason"?: string | null,"id"?: string,"idempotency_key"?: string,"ledger_transaction_id"?: string | null,"payout_account_id"?: string,"payout_provider"?: string | null,"payout_reference"?: string | null,"processed_at"?: string | null,"provider_fee"?: number,"publisher_wallet_id"?: string,"requested_at"?: string,"withdrawal_status"?: Database["public"]['Enums']["withdrawal_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "withdrawal_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "withdrawal_requests_ledger_transaction_id_fkey"
      columns: ["ledger_transaction_id"]
isOneToOne: false
      referencedRelation: "ledger_transactions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "withdrawal_requests_payout_account_id_fkey"
      columns: ["payout_account_id"]
isOneToOne: false
      referencedRelation: "payout_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "withdrawal_requests_publisher_wallet_id_fkey"
      columns: ["publisher_wallet_id"]
isOneToOne: false
      referencedRelation: "wallets"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_opportunity":
{ Args: { "p_creative_asset_id"?: string,"p_expected_click_pay"?: number,"p_expected_reward": number,"p_opportunity_id": string }; Returns: string
                           },
"add_top_up":
{ Args: { "p_advertiser_id": string,"p_amount": number,"p_bank_reference": string,"p_key": string }; Returns: string
                           },
"advertiser_balance":
{ Args: { "p_advertiser_id": string }; Returns: {
              "available": number,"reserved": number
            }[]
                           },
"advertiser_overview":
{ Args: { "p_advertiser_id": string }; Returns: {
              "approved": number,"campaigns": number,"clicks": number,"finished": number,"remaining": number,"running": number,"spent": number
            }[]
                           },
"backup_saved":
{ Args: { "p_key": string,"p_rows": number }; Returns: undefined
                           },
"backup_status":
{ Args: Record<PropertyKey, never>; Returns: {
              "late": boolean,"saved_at": string
            }[]
                           },
"campaign_candidates":
{ Args: { "p_campaign_id": string,"p_search"?: string }; Returns: {
              "added_by_team": boolean,"audience_size": number,"city": string,"fits": boolean,"full_name": string,"placed": boolean,"publisher_id": string,"reasons": (string)[],"response": Database["public"]['Enums']["match_status"],"score": number,"state": string,"verified": boolean
            }[]
                           },
"campaign_posts":
{ Args: { "p_campaign_id": string }; Returns: {
              "can_resubmit": boolean,"city": string,"clicks": number,"code": string,"paid_clicks": number,"people": number,"placement_id": string,"placement_status": Database["public"]['Enums']["placement_status"],"published_at": string,"reported": boolean
            }[]
                           },
"campaign_results":
{ Args: { "p_campaign_id": string,"p_from"?: string,"p_to"?: string }; Returns: {
              "accepted": number,"approved": number,"click_cost": number,"clicks": number,"held": number,"in_review": number,"paid_clicks": number,"people": number,"posted": number,"rejected": number,"remaining": number,"spent": number
            }[]
                           },
"campaign_summary":
{ Args: { "p_campaign_id": string }; Returns: {
              "click_fee": number,"click_pay": number,"clicks": number,"clicks_offered": boolean,"clicks_total": number,"fee": number,"missing": (string)[],"placements": number,"posts_total": number,"reward": number,"set_aside": number,"total": number
            }[]
                           },
"cancel_campaign":
{ Args: { "p_campaign_id": string }; Returns: number
                           },
"cancel_funding":
{ Args: { "p_funding_id": string }; Returns: undefined
                           },
"cancel_placement":
{ Args: { "p_placement_id": string }; Returns: undefined
                           },
"cancel_withdrawal":
{ Args: { "p_withdrawal_id": string }; Returns: undefined
                           },
"change_running_budget":
{ Args: { "p_campaign_id": string,"p_click_pay"?: number,"p_clicks"?: number,"p_expected_change": number,"p_placements": number,"p_reward": number }; Returns: undefined
                           },
"change_setting":
{ Args: { "p_key": string,"p_value": number }; Returns: undefined
                           },
"confirm_funding":
{ Args: { "p_bank_reference": string,"p_funding_id": string,"p_note"?: string,"p_received": number }; Returns: undefined
                           },
"create_advertiser":
{ Args: { "p_business_name": string,"p_city": string,"p_industry": string,"p_privacy_version": string,"p_registration_number": string,"p_state": string,"p_terms_version": string,"p_website": string }; Returns: string
                           },
"decide_campaign":
{ Args: { "p_approve": boolean,"p_campaign_id": string,"p_reason"?: string }; Returns: undefined
                           },
"decide_campaign_edit":
{ Args: { "p_approve": boolean,"p_edit_id": string,"p_reason"?: string,"p_version": number }; Returns: undefined
                           },
"decide_verification":
{ Args: { "p_approve": boolean,"p_case_id": string,"p_reason"?: string }; Returns: undefined
                           },
"decide_withdrawal":
{ Args: { "p_approve": boolean,"p_reason"?: string,"p_withdrawal_id": string }; Returns: undefined
                           },
"expired_files":
{ Args: Record<PropertyKey, never>; Returns: {
              "bucket": string,"name": string
            }[]
                           },
"export_records":
{ Args: { "p_key": string }; Returns: Json
                           },
"fail_payout":
{ Args: { "p_reason": string,"p_withdrawal_id": string }; Returns: undefined
                           },
"finance_checks":
{ Args: Record<PropertyKey, never>; Returns: {
              "actual": number,"expected": number,"name": string
            }[]
                           },
"finance_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "account_type": string,"accounts": number,"balance": number
            }[]
                           },
"list_staff":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"full_name": string,"role": string,"user_id": string
            }[]
                           },
"mark_funding_sent":
{ Args: { "p_funding_id": string }; Returns: undefined
                           },
"mark_notifications_read":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"mark_posted":
{ Args: { "p_placement_id": string }; Returns: undefined
                           },
"my_permissions":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"note_deleted_files":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"open_dispute":
{ Args: { "p_description": string,"p_placement_id": string }; Returns: string
                           },
"payout_details":
{ Args: { "p_withdrawal_id": string }; Returns: {
              "account_name": string,"account_number": string,"bank_name": string
            }[]
                           },
"placement_clicks":
{ Args: { "p_placement_id": string }; Returns: {
              "amount": number,"budget_used_up": boolean,"counted": number,"ends_at": string,"most": number,"pay": number,"pays_at": string,"state": string
            }[]
                           },
"placement_flags":
{ Args: { "p_placement_id": string }; Returns: (string)[]
                           },
"placement_visits":
{ Args: { "p_placement_id": string }; Returns: {
              "clicks": number,"people": number
            }[]
                           },
"preview_running_budget":
{ Args: { "p_campaign_id": string,"p_click_pay"?: number,"p_clicks"?: number,"p_placements": number,"p_reward": number }; Returns: {
              "budget": number,"change": number,"click_budget": number,"click_fee": number,"clicks_counted": number,"fee": number,"taken": number
            }[]
                           },
"publisher_categories":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"publisher_earnings":
{ Args: Record<PropertyKey, never>; Returns: {
              "available": number,"lifetime": number,"paid_out": number,"requested": number,"waiting": number
            }[]
                           },
"publisher_feed":
{ Args: { "p_category"?: string,"p_limit"?: number,"p_offset"?: number,"p_search"?: string }; Returns: Database["public"]['CompositeTypes']["publisher_opportunity"][]
                          SetofOptions: {
        from: "*"
        to: "publisher_opportunity"
        isOneToOne: false
        isSetofReturn: true
      } },
"publisher_opportunity":
{ Args: { "p_opportunity_id": string }; Returns: Database["public"]['CompositeTypes']["publisher_opportunity"][]
                          SetofOptions: {
        from: "*"
        to: "publisher_opportunity"
        isOneToOne: false
        isSetofReturn: true
      } },
"publisher_progress":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"publisher_saved":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['CompositeTypes']["publisher_opportunity"][]
                          SetofOptions: {
        from: "*"
        to: "publisher_opportunity"
        isOneToOne: false
        isSetofReturn: true
      } },
"record_payout":
{ Args: { "p_fee"?: number,"p_reference": string,"p_withdrawal_id": string }; Returns: undefined
                           },
"record_reconciliation":
{ Args: { "p_note": string,"p_statement_balance": number }; Returns: undefined
                           },
"record_refund":
{ Args: { "p_advertiser_id": string,"p_amount": number,"p_key": string,"p_reference": string }; Returns: undefined
                           },
"register_backup_key":
{ Args: { "p_key": string }; Returns: boolean
                           },
"reject_funding":
{ Args: { "p_funding_id": string,"p_reason": string }; Returns: undefined
                           },
"remove_social_account":
{ Args: { "p_platform": string }; Returns: undefined
                           },
"request_withdrawal":
{ Args: { "p_amount": number,"p_key": string }; Returns: string
                           },
"resolve_dispute":
{ Args: { "p_agree": boolean,"p_dispute_id": string,"p_resolution": string }; Returns: undefined
                           },
"respond_to_opportunity":
{ Args: { "p_action": string,"p_opportunity_id": string }; Returns: undefined
                           },
"reverse_placement":
{ Args: { "p_placement_id": string,"p_reason": string }; Returns: number
                           },
"reverse_top_up":
{ Args: { "p_funding_id": string,"p_reason": string }; Returns: undefined
                           },
"review_clicks":
{ Args: { "p_approve": boolean,"p_note"?: string,"p_placement_id": string }; Returns: undefined
                           },
"review_placement":
{ Args: { "p_decision": Database["public"]['Enums']["review_decision"],"p_note"?: string,"p_placement_id": string }; Returns: undefined
                           },
"running_budget":
{ Args: { "p_campaign_id": string }; Returns: {
              "clicks_budget": number,"clicks_counted": number,"clicks_running": boolean,"clicks_used": number,"posts_budget": number,"posts_used": number,"taken": number
            }[]
                           },
"save_audience":
{ Args: { "p_estimated_size": number,"p_segments": Json,"p_typical_status_views": number }; Returns: undefined
                           },
"save_campaign_audience":
{ Args: { "p_campaign_id": string,"p_segments": Json }; Returns: undefined
                           },
"save_campaign_budget":
{ Args: { "p_campaign_id": string,"p_click_pay"?: number,"p_clicks"?: number,"p_placements": number,"p_reward": number }; Returns: undefined
                           },
"save_campaign_content":
{ Args: { "p_call_to_action": string,"p_campaign_id": string,"p_caption": string,"p_carousel"?: boolean,"p_destination_url": string,"p_files": (string)[],"p_instructions": string,"p_rights_confirmed": boolean }; Returns: undefined
                           },
"save_campaign_details":
{ Args: { "p_advertiser_id": string,"p_campaign_id": string,"p_description": string,"p_end_date": string,"p_name": string,"p_objective": string,"p_product": string,"p_start_date": string }; Returns: string
                           },
"save_payout_account":
{ Args: { "p_account_name": string,"p_bank": string,"p_number": string }; Returns: undefined
                           },
"save_publisher_details":
{ Args: { "p_area": string,"p_city": string,"p_date_of_birth": string,"p_employment_status": string,"p_full_name": string,"p_gender": string,"p_industry": string,"p_institution": string,"p_interests": (string)[],"p_languages": (string)[],"p_occupation": string,"p_phone": string,"p_state": string }; Returns: undefined
                           },
"save_social_account":
{ Args: { "p_platform": string,"p_profile_url"?: string,"p_username": string }; Returns: undefined
                           },
"set_account_status":
{ Args: { "p_reason": string,"p_suspend": boolean,"p_user_id": string }; Returns: undefined
                           },
"set_campaign_match":
{ Args: { "p_add": boolean,"p_campaign_id": string,"p_publisher_id": string }; Returns: undefined
                           },
"set_campaign_paused":
{ Args: { "p_campaign_id": string,"p_pause": boolean,"p_reason"?: string }; Returns: undefined
                           },
"set_organization_status":
{ Args: { "p_organization_id": string,"p_reason": string,"p_suspend": boolean }; Returns: undefined
                           },
"set_profile_photo":
{ Args: { "p_path": string }; Returns: undefined
                           },
"set_receiving_bank":
{ Args: { "p_account_name": string,"p_bank": string,"p_number": string }; Returns: undefined
                           },
"set_staff_role":
{ Args: { "p_email": string,"p_grant": boolean,"p_role": string }; Returns: undefined
                           },
"set_top_up_whatsapp":
{ Args: { "p_number": string }; Returns: undefined
                           },
"staff_activity":
{ Args: { "p_range": string }; Returns: {
              "accepted": number,"approved": number,"clicks": number,"revenue": number,"signups": number,"spend": number,"starts": string
            }[]
                           },
"staff_campaign_states":
{ Args: Record<PropertyKey, never>; Returns: {
              "campaign_status": Database["public"]['Enums']["campaign_status"],"campaigns": number
            }[]
                           },
"staff_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "active_publishers": number,"approved_posts": number,"businesses": number,"campaign_spend": number,"publishers": number,"revenue": number,"rewards": number,"running_campaigns": number,"verified_publishers": number,"waiting_campaigns": number,"waiting_disputes": number,"waiting_people": number,"waiting_proof": number,"waiting_withdrawals": number
            }[]
                           },
"start_funding":
{ Args: { "p_advertiser_id": string,"p_amount": number,"p_key": string }; Returns: string
                           },
"start_publisher":
{ Args: { "p_privacy_version": string,"p_terms_version": string }; Returns: string
                           },
"submit_campaign":
{ Args: { "p_campaign_id": string,"p_expected_total": number }; Returns: undefined
                           },
"submit_evidence":
{ Args: { "p_placement_id": string,"p_storage_path": string,"p_views": number }; Returns: undefined
                           },
"submit_publisher_for_verification":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"top_up_bank":
{ Args: { "p_funding_id": string }; Returns: {
              "account_name": string,"account_number": string,"bank_name": string
            }[]
                           },
"top_up_contact":
{ Args: { "p_advertiser_id": string }; Returns: {
              "account_name": string,"account_number": string,"bank_name": string,"whatsapp": string
            }[]
                           },
"update_advertiser":
{ Args: { "p_advertiser_id": string,"p_business_name": string,"p_city": string,"p_industry": string,"p_registration_number": string,"p_state": string,"p_website": string }; Returns: undefined
                           },
"visit_link":
{ Args: { "p_code": string,"p_count": boolean,"p_key"?: string,"p_network"?: string,"p_visitor": string }; Returns: string
                           },
"withdraw_campaign_edit":
{ Args: { "p_campaign_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "account_status": "active"|"suspended"|"deactivated","campaign_status": "draft"|"pending_review"|"approved"|"scheduled"|"active"|"paused"|"completed"|"cancelled"|"rejected","case_status": "open"|"under_review"|"resolved"|"closed"|"escalated","data_provenance": "declared"|"verified"|"inferred"|"historical","ledger_side": "debit"|"credit","match_status": "offered"|"viewed"|"accepted"|"declined"|"expired"|"withdrawn","opportunity_status": "open"|"paused"|"filled"|"expired"|"cancelled","placement_status": "initiated"|"ready_to_publish"|"awaiting_evidence"|"submitted"|"under_verification"|"approved"|"rejected"|"reward_pending"|"reward_credited"|"completed"|"cancelled"|"expired","publisher_status": "pending"|"active"|"suspended"|"deactivated","review_decision": "approved"|"rejected"|"revision_requested","reward_status": "pending"|"approved"|"credited"|"reversed"|"cancelled","verification_status": "unverified"|"pending"|"verified"|"rejected"|"expired","wallet_status": "active"|"frozen"|"closed","withdrawal_status": "requested"|"under_review"|"approved"|"processing"|"paid"|"rejected"|"cancelled"|"failed"
          }
          CompositeTypes: {
            "publisher_opportunity": {
                        "opportunity_id": string | null,"campaign_id": string | null,"name": string | null,"business_name": string | null,"description": string | null,"reward": number | null,"asset_type": string | null,"storage_path": string | null,"caption": string | null,"call_to_action": string | null,"instructions": string | null,"destination_url": string | null,"end_date": string | null,"places_left": number | null,"available": boolean | null,"fits": boolean | null,"score": number | null,"reasons": (string)[] | null,"saved_at": string | null,"response": Database["public"]['Enums']["match_status"] | null,"placement_id": string | null,"category": string | null,"city": string | null,"verified": boolean | null,"great_match": boolean | null,"audience": (string)[] | null,"match_percent": number | null,"block": string | null,"missing": (string)[] | null,"needs": (string)[] | null,"closeness": number | null,"files": Json | null,"carousel": boolean | null,"click_pay": number | null,"click_limit": number | null,"clicks_left": number | null
                      }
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
  "public": {
          Enums: {
            "account_status": ["active", "suspended", "deactivated"],"campaign_status": ["draft", "pending_review", "approved", "scheduled", "active", "paused", "completed", "cancelled", "rejected"],"case_status": ["open", "under_review", "resolved", "closed", "escalated"],"data_provenance": ["declared", "verified", "inferred", "historical"],"ledger_side": ["debit", "credit"],"match_status": ["offered", "viewed", "accepted", "declined", "expired", "withdrawn"],"opportunity_status": ["open", "paused", "filled", "expired", "cancelled"],"placement_status": ["initiated", "ready_to_publish", "awaiting_evidence", "submitted", "under_verification", "approved", "rejected", "reward_pending", "reward_credited", "completed", "cancelled", "expired"],"publisher_status": ["pending", "active", "suspended", "deactivated"],"review_decision": ["approved", "rejected", "revision_requested"],"reward_status": ["pending", "approved", "credited", "reversed", "cancelled"],"verification_status": ["unverified", "pending", "verified", "rejected", "expired"],"wallet_status": ["active", "frozen", "closed"],"withdrawal_status": ["requested", "under_review", "approved", "processing", "paid", "rejected", "cancelled", "failed"]
          }
        }
} as const
