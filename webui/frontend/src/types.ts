// API 响应类型定义

export interface TargetConfig {
  id: number
  cloud_type: string
  region: string
  resource_id: string
}

// ZoneRegion 地域及其可用区（GET /api/zones，地域自动补全数据源）
export interface ZoneRegion {
  id: string
  name: string
  zones: string[]
}

// ScannedResource 扫描到的云资源（GET /api/scanned-resources，资源 ID 自动补全数据源）
export interface ScannedResource {
  id: number
  cloud_type: string
  region: string
  resource_id: string
  resource_name: string
}

// EdgeOneSite 是一个 ZoneId 的站点配置（GET/POST/PUT /api/edgeone/sites）。
export interface EdgeOneSite {
  zone_id: string
  target_ids: number[]
  protocol: string
  ports: string
  address_family: 'ipv4' | 'ipv6' | 'dual'
}

export interface DomainRule {
  id: number
  host: string
  protocol: string
  ports: string
  action: string
  targets: number[]
  comment: string
  enable_ipv6: boolean
}

// RoundSummary 一轮同步的整轮汇总（Issue7 §5.4：统计单元为**有适用规则的目标**）
//
// 不变量：total === ok + changed + failed + skipped
//   - ok      目标 success 且零增删（允许存在 cleanup_deferred）
//   - changed 目标 success 且确认发生增删
//   - failed  目标最终 failed
//   - skipped 目标未失败但存在 unsupported（部分实施目标数，字段名保留以兼容）
// 目标事件新增的可空观察对象，旧整数仍为兼容投影。
export interface CleanupObservation {
  attempt: number
  candidates: number
  candidates_at: string
  deferred: number
  deferred_at: string
  basis: 's1' | 's2' | 'delete_progress'
  desired_complete: boolean
  historical: boolean
}

export interface PlanObservation {
  attempt: number
  stage: 's0' | 's1'
  observed_at: string
  complete: boolean
  issues: PlanIssue[]
  historical: boolean
}

export interface UnsupportedObservation {
  latest: PlanObservation
  last_complete: PlanObservation | null
}

export interface CleanupObservationSummary {
  observed_targets: number
  estimated_targets: number
  historical_targets: number
  unknown_targets: number
  observed_candidates: number
  observed_deferred: number
  complete: boolean
}

export interface RoundSummary {
  finished_at: string
  total: number
  ok: number
  changed: number
  failed: number
  skipped: number
  added: number
  deleted: number
  // 候选/残留整数为最近观察的兼容投影；完整当前数量只读观察汇总。
  cleanup_observation_summary: CleanupObservationSummary
  cleanup_candidates: number
  cleanup_deleted: number
  cleanup_deferred: number
  duration_ms: number
  outcome: 'success' | 'failed' | 'partial' | 'idle'
}

export interface SourceStatus {
  enabled: boolean
  effective: boolean
  next_due_at: string | null
  last_started_at?: string | null
  last_completed_at?: string | null
  last_outcome?: 'success' | 'partial' | 'failed' | 'idle' | 'blocked' | 'incomplete' | ''
  interval_seconds?: number
}

export interface AddressConflictStatus {
  dns_name: string
  dns_address: string
  edgeone_prefix: string
  zone_id: string
}

export interface AddressPreflightStatus {
  state: 'single_source' | 'clear' | 'overlap' | 'data_unavailable'
  conflict?: AddressConflictStatus
  dns_complete: boolean
  edgeone_complete: boolean
  known_conflict: boolean
  protected_cidrs: string[]
  observed_at?: string | null
  error?: string
}

export interface SyncStatus {
  running: boolean
  last_sync: string | null
  enabled: boolean // 同步开关（Step 11 起后端必返回）
  // 同步健康（Issue6 A3/A18，向后兼容追加）：
  // 两者都是内存态，后端重启后为 null（不得表述为「从未成功」）
  last_success: string | null
  last_round: RoundSummary | null
  // Build7 Step 4：唯一运行健康计算源使用的内存态时间戳
  // round_started_at 无在途轮次时为 null；process_started_at 为 Syncer 构造时间
  round_started_at: string | null
  process_started_at: string
  // Build8 Step 8/11 追加：独立来源调度与全局预检摘要。
  dns?: SourceStatus
  edgeone?: SourceStatus
  address_preflight?: AddressPreflightStatus
}

// RuleChange 规则变更摘要（Dry Run 明细化）
export interface RuleChange {
  protocol: string
  port: string
  action: string
  cidr: string // IPv4 或 IPv6 的 CIDR
  desc: string // 规则描述（含 [TAG]）
  // skip_reason 只在 skipped 列表中出现（Issue6 A11，向后兼容追加）
  skip_reason?: string
}

// FunctionalKey 功能身份：address-family + canonical CIDR + 协议 + 端口 + action
export interface FunctionalKey {
  family: string
  cidr: string
  protocol: string
  port: string
  action: string
}

// PlannedRule 目标级期望功能的一项
export interface PlannedRule {
  key: FunctionalKey
  comment: string
  description: string
  rule_ids: number[]
  domains: string[]
  site_ids?: string[]
  implementable: boolean
}

// CloudRule 云端规则摘要（匹配结果里回显实际命中的规则）
export interface CloudRule {
  protocol: string
  port: string
  cidr_block?: string
  ipv6_cidr_block?: string
  action: string
  description: string
  policy_index?: string
  rule_id?: string
}

// PlanMatch 一条期望功能被云端规则精确满足
export interface PlanMatch {
  key: FunctionalKey
  description: string
  rules: CloudRule[]
}

// PlanIssue 稳定、可分类、可展示的规划问题
export interface PlanIssue {
  code: string
  message: string
  key?: FunctionalKey
  domain?: string
  rule_id?: number
}

// DryRunResult 目标级试运行结果（Issue7 §7.1）：每个已配置目标一项，数组恒为 []，绝不为 null
export interface DryRunResult {
  target_id: number
  execution_target_key: string
  provider: string
  domains: string[]
  // EdgeOneSites 是本目标绑定的 EdgeOne ZoneId；DNS 关闭或目标只有 EdgeOne
  // 站点时 domains 为空，不能据此判定「无适用规则」。
  edgeone_sites: string[]
  desired: PlannedRule[]
  satisfied_by_owned: PlanMatch[]
  satisfied_by_external: PlanMatch[]
  to_add: RuleChange[]
  // cleanup_candidates 只是预览：正式流程还要在 S1 上重新过一遍安全门才可能删除
  cleanup_candidates: RuleChange[]
  cleanup_deferred: PlanIssue[]
  dns_errors: PlanIssue[]
  unsupported: PlanIssue[]
  conflicts: PlanIssue[]
  coverage_ready: boolean
  error: string
}

// DryRunResponse Dry Run 响应包装（空状态语义化）
export interface DryRunPreflight {
  state: 'single_source' | 'clear' | 'overlap' | 'data_unavailable'
  conflict?: AddressConflictStatus
  dns_complete: boolean
  edgeone_complete: boolean
  known_conflict: boolean
  protected_cidrs: string[]
  error: string
}

export interface DryRunSite {
  zone_id: string
  target_ids: number[]
  current_version: string
  pending_version: string
  planned_active_at: string | null
  address_family: string
  data_complete: boolean
  reasons: string[]
  protected_cidrs: string[]
  error?: string
  observed_at?: string | null
  data_source?: '' | 'cache' | 'query'
  reused?: boolean
}

export interface DryRunExecutionUnit {
  target_key: string
  target_ids: number[]
  provider: string
  sites: DryRunSite[]
  protected_cidrs: string[]
  rules_read: number
  current_rule_count: number
  planned_add: number
  main_add_limited?: boolean | null
  unsupported_count?: number | null
  transition_peak: number
  limit: number | null
  limit_source: string
  limit_exceeded: boolean
  coverage_ready: boolean
  data_complete: boolean
  conflicts: PlanIssue[]
  cleanup_candidates: RuleChange[]
  cleanup_deletable: RuleChange[]
  cleanup_protected: RuleChange[]
  error: string
  compression?: DryRunCompression
}

export interface DryRunSimulation {
  mode: 'current' | 'assumed_edgeone' | 'skipped_no_valid_binding'
  actual_edgeone_enabled: boolean
  assumed_edgeone_enabled: boolean
  dns_source: 'current'
  reason: '' | 'configured_edgeone_binding' | 'no_valid_edgeone_binding'
  configured_sites: number
  valid_bindings: number
}

export interface DryRunResponse {
  results: DryRunResult[]
  warnings: string[]
  preflight: DryRunPreflight
  execution_units: DryRunExecutionUnit[]
  simulation?: DryRunSimulation | null
}

export interface EdgeOneSiteStatus {
  zone_id: string
  target_ids: number[]
  current_version: string
  pending_version: string
  planned_active_at: string | null
  last_query_at: string | null
  last_query_request_id: string
  last_query_error: string
  coverage: { target_id: number; target_key: string; complete: boolean; reasons: string[] }[]
  confirmation_state: 'not_attempted' | 'unknown' | 'accepted' | ''
  confirmation_request_id: string
  last_confirmation_error: string
  actual_effective: boolean
  actual_active_at: string | null
  actual_confirmed: boolean | null
  protected_cidrs: string[]
  transition_base_version: string
  transition_pending_version: string
  transition_updated_at: string | null
  transition_error: string
}

export interface EdgeOneStatus {
  config_epoch?: number
  process_started_at?: string
  enabled: boolean
  effective: boolean
  next_due_at: string | null
  sites: EdgeOneSiteStatus[]
}

export interface EdgeOneCompressionPreview {
  instance: Pick<TargetConfig, 'cloud_type' | 'region' | 'resource_id'> & { target_ids: number[] }
  simulation: DryRunSimulation
  module_enabled: boolean
  config_epoch: number
  process_started_at: string
  configured: boolean
  enabled: boolean
  assumed: boolean
  pending_review: boolean
  pending_known: boolean
  reserved_rules: number | null
  residual_rows: number | null
  computed_at: string
  s0_revision: string
  rules_read: number | null
  data_complete: boolean
  status: 'unconfigured' | 'not_applicable' | 'data_unavailable' | 'snapshot_failed' | 'blocked' | 'cleanup_only' | 'ready'
  global_preflight: 'not_evaluated'
  sites: (Pick<DryRunSite, 'zone_id' | 'current_version' | 'pending_version' | 'observed_at' | 'data_source' | 'data_complete' | 'reasons' | 'error'> & { cache_reused: boolean })[]
  rows: DryRunCompression['rows']
  blockers: DryRunCompression['blockers']
  warnings: DryRunCompression['warnings']
}

// TestConnectionResult 连接测试结果
export interface TestConnectionResult {
  success: boolean
  message?: string
  error?: string
}

export interface SyncLogEntry {
  timestamp: string
  target: string
  domain: string
  result: string
  added: number
  deleted: number
  error?: string // 失败原因，或 skipped/partial 的同步详情（复用既有持久化列）
}

// AlertPolicyConfig 告警触发策略（Build7 §4.6）：三个触发开关共用，health_timeout 为时长文本
export interface AlertPolicyConfig {
  dns_failed_enabled: boolean
  sync_error_enabled: boolean
  operational_error_enabled: boolean
  health_timeout: string
}

export type SMTPSecurity = 'auto_starttls' | 'starttls' | 'implicit_tls'

export interface AlertEmailConfig {
  enabled: boolean
  host: string
  port: string
  security: SMTPSecurity
  username: string
  password: string
  from_addr: string
  to_addr: string
  // Build7：可编辑纯文本主题与正文
  subject: string
  body: string
}

// TestEmailPayload 测试邮件请求体（Build7 §5.1）：固定 9 个发送字段。
//
// 刻意不复用 AlertEmailConfig：后者多一个 enabled，而 /api/alerts/test-email 的
// 请求 DTO（webui/api/test_email.go 的 testEmailRequest）只有这 9 个字段且使用
// 严格解码（拒绝未知字段），多带 enabled 会被 HTTP 400 拒绝。
export interface TestEmailPayload {
  host: string
  port: string
  security: SMTPSecurity
  username: string
  password: string
  from_addr: string
  to_addr: string
  subject: string
  body: string
}

export interface AlertWebhookConfig {
  enabled: boolean
  url: string
  channel: string
}

// AlertUptimeKumaPushConfig 外部运行监控（Build7 §4.6）：独立于普通 Webhook 渠道
export interface AlertUptimeKumaPushConfig {
  enabled: boolean
  url: string
  interval: string
}

export interface LighthouseCompression {
  cloud_type: string
  region: string
  resource_id: string
  enabled: boolean
  extra_ipv4_allow: number
  reserved_rules: number | null
  pending_review: boolean
  pending_since: string
  target_ids?: number[]
}
export interface DryRunCompression {
  applicable: boolean
  enabled: boolean
  assumed: boolean
  pending_review: boolean
  pending_known: boolean
  mode: string
  s0_rows: number
  other_new_rows: number
  add_rows: number
  normal_cap: number
  reserved: number
  hard_cap: number
  normal_budget: number | null
  peak: number | null
  borrowed: number | null
  expected_cleanup: number | null
  expected_after: number | null
  risk_limit: number | null
  automatic_risk: boolean
  current_extra_ipv4: number | null
  extra_ipv4: number | null
  max_extra_run: number | null
  per_port: { Protocol: string; Port: string; ExtraIPv4: number; MaxExtraRun: number; Ranges: string[] }[]
  rows: { protocol: string; port: string; cidr: string; reused: boolean; serves_current: boolean; serves_next: boolean; lossy: boolean; description: string }[]
  blockers: { Code: string; Message: string }[]
  warnings: { Code: string; Message: string }[]
  reserved_restored: boolean | null
  residual_rows: number
}
export interface ImportPreview {
  version: number
  compression_default_disabled: boolean
  compression_enabled_count: number
  lighthouse_compression: (Pick<LighthouseCompression, 'cloud_type' | 'region' | 'resource_id' | 'enabled' | 'extra_ipv4_allow' | 'reserved_rules'> & { target_count: number })[]
}
export interface CleanupPreview {
  preview_id: string
  tag: string
  scope: string
  selected_target_ids: number[]
  expires_at: string | null
  all_read: boolean
  summary: { targets: number; targets_read: number; targets_unread: number; deletable_rows: number; skipped_rows: number }
  warnings: string[]
  targets: {
    target_ids: number[]; cloud_type: string; region: string; resource_id: string
    status: string; reason?: string; revision: string; rules_read: number
    deletable_rows: number; skipped_rows: number; retained_rows: number
    sites: EdgeOneSite[]
    dns_dependency: { status: string; reason?: string }
    rows: { status: string; reason?: string; protocol: string; port: string; source: string; action: string; description: string; policy_index?: string; rule_id?: string }[]
  }[]
}
export interface CleanupOperation {
  operation_id: string; preview_id: string; tag: string
  status: string; reason_code?: string; disable_edgeone: boolean; switch_action: string
  cleared: boolean
  targets: {
    target_ids: number[]; cloud_type: string; region: string; resource_id: string
    status: string; reason_code?: string; authorized_rows: number; confirmed_deleted: number
    absent_rows: number | null; remaining_rows: number | null
    readback_verified: boolean; outcome_unknown: boolean; requests_sent: number
  }[]
}
