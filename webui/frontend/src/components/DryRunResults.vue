<script setup lang="ts">
// Dry Run 结果展示（Issue7 §7.5）：每个已配置目标一张卡片，target_id 作为稳定 key。
//
// 固定口径：
//   - 清理候选只是预览：标题必须写「满足安全门后可清理」，不得表述为确定删除；
//   - cleanup_deferred / unsupported / conflicts 显示稳定原因文案；
//   - 无适用规则目标只显示未调度提示，不渲染空规划表格；
//   - 所有数组在 DTO 层恒为 []，这里只做空态展示。
import { NCard, NDataTable, NAlert, NSpace, NStatistic, NGrid, NGi, NTag, NButton } from 'naive-ui'
import CompressionPreview from './CompressionPreview.vue'
import { computed } from 'vue'
import type { DryRunExecutionUnit, DryRunPreflight, DryRunResult, DryRunSimulation, DryRunSite, PlannedRule, PlanIssue, PlanMatch } from '../types'
import { cloudLabelMap } from '../constants'

const props = defineProps<{
  results: DryRunResult[]
  warnings: string[]
  preflight?: DryRunPreflight | null
  executionUnits?: DryRunExecutionUnit[]
  simulation?: DryRunSimulation | null
  status: 'idle' | 'running' | 'completed' | 'failed'
  error: string
}>()

const units = computed(() => props.executionUnits || [])
const unitsByKey = computed(() => new Map(units.value.map(unit => [unit.target_key, unit])))
const assumedEdgeOne = computed(() => props.simulation?.mode === 'assumed_edgeone')
const skippedEdgeOne = computed(() => props.simulation?.mode === 'skipped_no_valid_binding')
const incompleteEdgeOnePreview = computed(() => units.value.some(unit => unit.sites.length > 0 && !unit.data_complete))

// 目标是否有任何适用来源：DNS 规则或 EdgeOne 站点。DNS 关闭或仅 EdgeOne
// 站点时 domains 为空，不能把它误判为「无适用规则」而隐藏真实计划。
function hasTargetPlan(item: DryRunResult): boolean {
  return Boolean(item.domains?.length || item.edgeone_sites?.length)
}

const plannedTargetKeys = computed(() =>
  new Set(props.results.filter(hasTargetPlan).map(item => item.execution_target_key)),
)

function sharedTargetKey(item: DryRunResult): string | undefined {
  const key = item.execution_target_key
  if (key && !hasTargetPlan(item) && plannedTargetKeys.value.has(key)) return key
}

function scrollToExecutionUnit(key: string | undefined) {
  const id = key ? unitsByKey.value.get(key)?.target_ids[0] : undefined
  if (id !== undefined) {
    document.getElementById(`dryrun-unit-${id}`)?.scrollIntoView({ block: 'start' })
  }
}

const preflightHint = computed(() => {
  const p = props.preflight
  if (!p) return null
  if (p.error && p.state !== 'overlap') {
    return { type: 'error' as const, text: '本次预检阻断 DNS 与 EdgeOne：全局预检未能完成。以下规划明细仅供参考。' }
  }
  switch (p.state) {
    case 'overlap': {
      const c = p.conflict
      const detail = c ? `${c.dns_name} ${c.dns_address} 落入 ${c.edgeone_prefix}（${c.zone_id}）` : '已知地址冲突尚待复查'
      return { type: 'error' as const, text: `本次预检阻断 DNS 与 EdgeOne：${detail}。以下规划明细仅供参考。` }
    }
    case 'data_unavailable': {
      if (!p.dns_complete && !p.edgeone_complete) {
        return { type: 'warning' as const, text: '本次预检阻断 DNS 与 EdgeOne：两侧数据均不完整。以下规划明细仅供参考。' }
      }
      const failed = !p.dns_complete ? 'DNS' : 'EdgeOne'
      return { type: 'warning' as const, text: `本次预检阻断 ${failed}：该来源数据不完整。完整来源仍按自身安全门评估；以下规划明细仅供参考。` }
    }
    case 'clear':
      return { type: 'success' as const, text: '全局预检完整，未发现地址重叠；以下仍只是预览，不会写入云端' }
    default:
      return {
        type: 'info' as const,
        text: p.known_conflict
          ? '存在历史地址冲突记录。本次未同时模拟 DNS 和 EdgeOne，两项均参与时会复查。'
          : '本次未同时模拟 DNS 和 EdgeOne，未检查两者的地址重叠',
      }
  }
})

function versionLabel(value: string): string {
  return value || '未知'
}

const siteReasonLabels: Record<string, string> = {
  snapshot_unavailable: '无法读取回源网段',
  snapshot_incomplete: '回源网段快照不完整',
  transition_unavailable: '无法读取过渡保护记录',
  address_family_missing: '缺少站点要求的 IPv4 或 IPv6 网段',
}

function siteDataLabel(site: DryRunSite): string {
  if (site.data_complete) return '数据完整'
  const details = site.reasons.map(reason => siteReasonLabels[reason]).filter(Boolean)
  return `数据不完整（${details.join('、') || '原因未知'}）`
}

function limitLabel(unit: DryRunExecutionUnit): string {
  if (unit.limit === null || unit.limit === undefined) return '未知'
  return `${unit.limit}（${unit.limit_source}）`
}

// ─── 顶部统计条（目标级口径） ───
const stats = computed(() => {
  let desired = 0
  let owned = 0
  let external = 0
  let toAdd = 0
  let candidates = 0
  let unsupported = 0
  let errors = 0
  for (const r of props.results) {
    desired += r.desired?.length || 0
    owned += r.satisfied_by_owned?.length || 0
    external += r.satisfied_by_external?.length || 0
    toAdd += r.to_add?.length || 0
    candidates += r.cleanup_candidates?.length || 0
    unsupported += r.unsupported?.length || 0
    if (r.error) errors++
  }
  if (units.value.length) {
    toAdd = units.value.reduce((total, unit) => total + unit.planned_add, 0)
    candidates = units.value.reduce((total, unit) => total + unit.cleanup_candidates.length, 0)
  }
  return { targets: props.results.length, desired, owned, external, toAdd, candidates, unsupported, errors }
})

// 规则明细列（待新增 / 清理候选共用）
const changeColumns = [
  { title: '协议', key: 'protocol' },
  { title: '端口', key: 'port' },
  { title: '动作', key: 'action' },
  { title: 'CIDR', key: 'cidr' },
  { title: '描述', key: 'desc' },
]

// 期望功能列
const desiredColumns = [
  { title: '地址族', key: 'family' },
  { title: 'CIDR', key: 'cidr' },
  { title: '协议', key: 'protocol' },
  { title: '端口', key: 'port' },
  { title: '动作', key: 'action' },
  { title: '来源域名', key: 'domains' },
]

function providerLabel(name: string): string {
  const ct = name.split('(')[0]
  return cloudLabelMap[ct] || name
}

function resourceID(name: string): string {
  const start = name.indexOf('(')
  const end = name.indexOf(')')
  return start >= 0 && end > start ? name.slice(start + 1, end) : name
}

function desiredRows(rules: PlannedRule[]) {
  return (rules || []).map((r) => ({
    family: r.key.family,
    cidr: r.key.cidr,
    protocol: r.key.protocol,
    port: r.key.port,
    action: r.key.action,
    domains: (r.domains || []).join(', ') + (r.implementable ? '' : '（平台无法实施）'),
  }))
}

function matchRows(matches: PlanMatch[]) {
  return (matches || []).map((m) => ({
    family: m.key.family,
    cidr: m.key.cidr,
    protocol: m.key.protocol,
    port: m.key.port,
    action: m.key.action,
    desc: m.description,
  }))
}

function incompleteInputs(item: DryRunResult, unit: DryRunExecutionUnit | undefined): string {
  const reasons: string[] = []
  if (item.dns_errors?.length) reasons.push('DNS 数据不完整')
  if (item.cleanup_deferred?.some(issue => issue.code === 'edgeone_unavailable') ||
    unit?.sites.some(site => !site.data_complete && item.edgeone_sites?.includes(site.zone_id))) {
    reasons.push('EdgeOne 站点数据不完整')
  }
  return reasons.join('、')
}

function emptyMatchText(source: string, hasDesired: boolean, inputIssue: string): string {
  if (!hasDesired) {
    return inputIssue ? `${inputIssue}，无法判断${source}匹配。` : `本目标明细没有所需功能可供${source}匹配。`
  }
  const result = `未发现${source}精确匹配本次所需功能`
  return inputIssue ? `${result}（${inputIssue}）。` : `${result}。`
}

function emptyAddText(item: DryRunResult, unit: DryRunExecutionUnit | undefined, inputIssue: string): string {
  const compression = unit?.compression
  const compressionBlocked = compression?.applicable && !compression.assumed &&
    (compression.mode === 'blocked' || compression.blockers.length > 0)
  const preflightType = preflightHint.value?.type
  const blocked = preflightType === 'error' || preflightType === 'warning' || compressionBlocked || unit?.limit_exceeded
  if (unit && unit.planned_add > 0) {
    const count = `本目标明细无新增行。物理目标预计新增 ${unit.planned_add} 条`
    return blocked || !unit.data_complete ? `${count}（仅供参考），见上方执行单元。` : `${count}，见上方执行单元。`
  }
  if (inputIssue) return `${inputIssue}，无法确认是否需要新增。`
  if (item.conflicts?.length || unit?.conflicts.length) return '未计划新增，存在规则冲突。'
  if (item.unsupported?.length) return '暂无新增行，部分所需功能平台无法实施。'
  if (blocked) return '本目标明细无新增行，请查看上方的阻断或容量提示。'
  if (!unit?.data_complete) return '执行单元数据不足，无法确认是否需要新增。'
  if (!item.desired?.length) return '本目标明细未生成所需功能，暂无新增行。'
  if (item.coverage_ready && unit.coverage_ready) return '无需新增，现有规则已覆盖本次所需功能。'
  return '本目标明细无新增行，仍缺少完整的覆盖证据。'
}

function emptyCleanupText(item: DryRunResult, unit: DryRunExecutionUnit | undefined, inputIssue: string): string {
  if (unit?.cleanup_candidates.length) {
    return `本目标明细无候选行。物理目标有 ${unit.cleanup_candidates.length} 条清理候选，见上方执行单元。`
  }
  if (unit?.cleanup_protected.length) return '物理目标有受过渡保护的规则，见上方执行单元。'
  if (inputIssue) return `${inputIssue}，无法确认是否有清理候选。`
  if (!unit?.data_complete) return '执行单元数据不足，无法确认是否有清理候选。'
  if (item.cleanup_deferred?.length) return '本次快照未发现 TAG 清理候选，清理延后原因见下方。'
  return '本次快照未发现清理候选。'
}

function targetRuleSections(item: DryRunResult) {
  const unit = unitsByKey.value.get(item.execution_target_key)
  const snapshotFailed = Boolean(item.error || unit?.error)
  const inputIssue = incompleteInputs(item, unit)
  const desired = desiredRows(item.desired)
  return [
    {
      key: 'desired',
      title: '所需功能（完整期望集）',
      columns: desiredColumns,
      rows: desired,
      emptyText: snapshotFailed
        ? '云快照读取失败，无法显示所需功能。'
        : inputIssue || '本目标明细未生成所需功能。',
    },
    {
      key: 'owned',
      title: '已由 TAG 规则满足',
      columns: changeColumns,
      rows: matchRows(item.satisfied_by_owned),
      emptyText: snapshotFailed ? '云快照读取失败，无法判断 TAG 规则匹配。' : emptyMatchText('TAG 规则', desired.length > 0, inputIssue),
    },
    {
      key: 'external',
      title: '已由外部规则满足（只读，永不改动）',
      columns: changeColumns,
      rows: matchRows(item.satisfied_by_external),
      emptyText: snapshotFailed ? '云快照读取失败，无法判断外部规则匹配。' : emptyMatchText('外部规则', desired.length > 0, inputIssue),
    },
    {
      key: 'to-add',
      title: '待新增',
      columns: changeColumns,
      rows: item.to_add || [],
      emptyText: snapshotFailed ? '云快照读取失败，无法判断是否需要新增。' : emptyAddText(item, unit, inputIssue),
    },
    {
      key: 'cleanup',
      title: '清理候选（满足安全门后可清理，非确定删除）',
      columns: changeColumns,
      rows: item.cleanup_candidates || [],
      emptyText: snapshotFailed ? '云快照读取失败，无法判断清理候选。' : emptyCleanupText(item, unit, inputIssue),
    },
  ]
}

function issueText(issue: PlanIssue): string {
  const where = issue.key ? `${issue.key.family} ${issue.key.cidr} ${issue.key.protocol}/${issue.key.port}` : ''
  return where ? `${issue.message}（${where}）` : issue.message
}
</script>

<template>
  <div>
    <!-- 空状态（按优先级） -->
    <NAlert v-if="status === 'idle'" type="info" :show-icon="false">
      尚未执行模拟测试，点击上方「执行模拟测试」开始
    </NAlert>

    <NAlert v-else-if="status === 'running'" type="info" :show-icon="false">
      正在执行模拟测试，请等待本次结果
    </NAlert>
    <NAlert v-else-if="status === 'failed'" type="error" :show-icon="false">
      本次模拟测试请求失败：{{ error }}
    </NAlert>
    <template v-else-if="status === 'completed'">
      <NAlert v-if="warnings.length > 0 || assumedEdgeOne" type="warning" :show-icon="false" style="margin-bottom: 12px">
        <template v-for="(w, i) in warnings" :key="i">
          <div>{{ w }}</div>
        </template>
        <div v-if="assumedEdgeOne">DNS 沿用当前设置。本次模拟只读，不会修改实际开关。</div>
      </NAlert>

      <NAlert v-if="preflightHint" :type="preflightHint.type" :show-icon="false" style="margin-bottom: 12px" data-testid="dryrun-preflight">
        {{ preflightHint.text }}
        <div v-if="props.preflight?.error" style="font-size: 13px; margin-top: 4px">{{ props.preflight.error }}</div>
        <div v-if="props.preflight?.protected_cidrs?.length" style="font-size: 13px; margin-top: 4px">
          过渡保护：{{ props.preflight.protected_cidrs.join(', ') }}
        </div>
      </NAlert>

      <NAlert v-if="incompleteEdgeOnePreview" type="warning" :show-icon="false" style="margin-bottom: 12px">
        含 EdgeOne 站点的目标数据不足。请查看下方站点和防火墙读取结果。
      </NAlert>

      <!-- 统计条（目标级口径） -->
      <NGrid :cols="8" :x-gap="12" style="margin-bottom: 16px">
        <NGi><NStatistic label="已配置目标" :value="stats.targets" /></NGi>
        <NGi><NStatistic label="所需功能" :value="stats.desired" /></NGi>
        <NGi><NStatistic label="已由 TAG 满足" :value="stats.owned" /></NGi>
        <NGi><NStatistic label="已由外部满足" :value="stats.external" /></NGi>
        <NGi><NStatistic label="待新增" :value="incompleteEdgeOnePreview && stats.toAdd === 0 ? '未知' : stats.toAdd" /></NGi>
        <NGi><NStatistic label="清理候选" :value="stats.candidates" /></NGi>
        <NGi><NStatistic label="无法实施" :value="stats.unsupported" /></NGi>
        <NGi><NStatistic label="错误" :value="stats.errors" /></NGi>
      </NGrid>

      <NSpace v-if="units.length" vertical size="large" style="margin-bottom: 16px">
        <NCard v-for="unit in units" :key="unit.target_key" :id="`dryrun-unit-${unit.target_ids[0]}`" size="small" :title="`执行单元 ${unit.provider}`">
          <div style="font-size: 14px; color: #888; margin-bottom: 6px">
            物理目标 {{ unit.target_key }}；关联本地目标 {{ unit.target_ids.join(', ') || '-' }}
          </div>
          <div style="font-size: 14px; line-height: 1.9">
            已读规则 <b>{{ unit.rules_read }}</b>；当前规则 <b>{{ unit.data_complete ? unit.current_rule_count : '未知' }}</b>；
            预计新增 <b>{{ !unit.data_complete && unit.sites.length && unit.planned_add === 0 ? '未知' : unit.planned_add }}</b>；过渡期峰值 <b>{{ unit.data_complete ? unit.transition_peak : '未知' }}</b>；
            已知限额 <b>{{ limitLabel(unit) }}</b>
          </div>
          <CompressionPreview v-if="unit.compression?.applicable" :compression="unit.compression" :data-complete="unit.data_complete" />
          <NAlert v-if="unit.limit_exceeded" type="warning" :show-icon="false" style="margin-top: 6px">
            过渡期峰值 {{ unit.transition_peak }} 超过已知限额 {{ unit.limit }}，正式同步可能被平台拒绝。
          </NAlert>
          <div style="font-size: 14px; line-height: 1.9">
            覆盖：{{ !unit.data_complete && unit.sites.length ? '未知' : (unit.coverage_ready ? '完整' : '未完整') }}；数据：{{ unit.data_complete ? '完整' : '不完整' }}；
            清理候选 {{ unit.cleanup_candidates.length }}，满足安全门后可清理 {{ unit.cleanup_deletable.length }}，
            受过渡保护 {{ unit.cleanup_protected.length }}
          </div>
          <div v-if="unit.error" style="color: #d03050; font-size: 14px">快照错误：{{ unit.error }}</div>
          <div v-if="unit.sites.length" style="margin-top: 6px">
            <div v-for="site in unit.sites" :key="site.zone_id" style="font-size: 14px; line-height: 1.8">
              站点 <b>{{ site.zone_id }}</b>：当前 {{ versionLabel(site.current_version) }}，
              待更新 {{ versionLabel(site.pending_version) }}，
              {{ siteDataLabel(site) }}
              <span v-if="site.data_source">；{{ site.data_source === 'cache' ? '正式缓存' : '本次查询' }}</span>
              <span v-if="site.observed_at">；观测于 {{ new Date(site.observed_at).toLocaleString() }}</span>
              <span v-if="site.error">；{{ site.error }}</span>
              <span v-if="site.protected_cidrs.length">；保护 {{ site.protected_cidrs.join(', ') }}</span>
            </div>
          </div>
          <template v-if="unit.conflicts.length">
            <NAlert v-for="(issue, i) in unit.conflicts" :key="`uc-${i}`" type="error" :show-icon="false" style="margin-top: 6px">
              {{ issueText(issue) }}
            </NAlert>
          </template>
        </NCard>
      </NSpace>

      <NAlert v-if="results.length === 0" type="info" :show-icon="false">
        本次未返回目标预览，请检查目标配置及页面提示
      </NAlert>

      <!-- 目标卡片：target_id 是稳定 key（同域名多规则不会再产生重复 key） -->
      <NSpace vertical size="large">
        <NCard
          v-for="item in results"
          :key="item.target_id"
          :title="providerLabel(item.provider)"
          size="small"
        >
          <template #header-extra>
            <NTag v-if="item.domains?.length" size="small" :bordered="false">{{ item.domains.length }} 个来源域名</NTag>
            <NTag v-else-if="item.edgeone_sites?.length" size="small" :bordered="false">{{ item.edgeone_sites.length }} 个 EdgeOne 站点</NTag>
            <NTag v-else-if="sharedTargetKey(item)" size="small" :bordered="false">共用物理目标</NTag>
            <NTag v-else type="default" size="small" :bordered="false">{{ skippedEdgeOne ? '未参与模拟' : '无适用规则' }}</NTag>
            <NTag size="small" :bordered="false" style="margin-left: 8px">{{ resourceID(item.provider) }}</NTag>
          </template>

          <NAlert v-if="sharedTargetKey(item)" type="info" :show-icon="false">
            此本地目标没有直接绑定，与其他本地目标共用物理目标 {{ sharedTargetKey(item) }}。
            <NButton text type="primary" @click="scrollToExecutionUnit(sharedTargetKey(item))">查看共同执行单元</NButton>
          </NAlert>
          <NAlert v-else-if="!hasTargetPlan(item)" type="info" :show-icon="false">
            <template v-if="skippedEdgeOne">此目标未参与本次模拟，请查看上方的 EdgeOne 绑定提示。</template>
            <template v-else>当前没有适用于此目标的域名规则或 EdgeOne 站点；正式同步将跳过此目标，不会读取或修改其云防火墙</template>
          </NAlert>

          <template v-else>
            <NAlert v-if="item.error" type="error" :show-icon="false" style="margin-bottom: 12px">
              {{ item.error }}
            </NAlert>

            <div v-if="item.domains?.length" style="font-size: 14px; color: #888; margin-bottom: 8px">
              来源域名：{{ item.domains.join(', ') }}
            </div>
            <div v-if="item.edgeone_sites?.length" style="font-size: 14px; color: #888; margin-bottom: 8px">
              EdgeOne 站点：{{ item.edgeone_sites.join(', ') }}
            </div>

            <div v-for="section in targetRuleSections(item)" :key="section.key" class="dryrun-rule-section">
              <div class="dryrun-rule-title" :class="`dryrun-rule-title--${section.key}`">{{ section.title }}</div>
              <NDataTable
                v-if="section.rows.length"
                :columns="section.columns"
                :data="section.rows"
                :bordered="true"
                size="small"
                :max-height="200"
              />
              <p v-else class="dryrun-rule-empty" :data-testid="`dryrun-empty-${section.key}`">{{ section.emptyText }}</p>
            </div>

            <template v-if="item.cleanup_deferred?.length">
              <div style="font-size: 14px; color: #f0a020; margin: 12px 0 4px">清理延后原因</div>
              <NAlert v-for="(issue, i) in item.cleanup_deferred" :key="`cd-${i}`" type="warning" :show-icon="false" style="margin-bottom: 4px">
                {{ issueText(issue) }}
              </NAlert>
            </template>

            <template v-if="item.unsupported?.length">
              <div style="font-size: 14px; color: #f0a020; margin: 12px 0 4px">平台无法实施（目标记为部分实施）</div>
              <NAlert v-for="(issue, i) in item.unsupported" :key="`un-${i}`" type="warning" :show-icon="false" style="margin-bottom: 4px">
                {{ issueText(issue) }}
              </NAlert>
            </template>

            <template v-if="item.conflicts?.length">
              <div style="font-size: 14px; color: #d03050; margin: 12px 0 4px">冲突（冻结清理，需人工确认）</div>
              <NAlert v-for="(issue, i) in item.conflicts" :key="`cf-${i}`" type="error" :show-icon="false" style="margin-bottom: 4px">
                {{ issueText(issue) }}
              </NAlert>
            </template>

            <template v-if="item.dns_errors?.length">
              <div style="font-size: 14px; color: #d03050; margin: 12px 0 4px">DNS 解析失败（目标记为失败，保留现有规则）</div>
              <NAlert v-for="(issue, i) in item.dns_errors" :key="`dns-${i}`" type="error" :show-icon="false" style="margin-bottom: 4px">
                {{ issueText(issue) }}
              </NAlert>
            </template>
          </template>
        </NCard>
      </NSpace>
    </template>
  </div>
</template>

<style scoped>
.dryrun-rule-section + .dryrun-rule-section {
  margin-top: 12px;
}

.dryrun-rule-title {
  margin-bottom: 4px;
  color: #666;
  font-size: 14px;
}

.dryrun-rule-title--to-add {
  color: #2080f0;
}

.dryrun-rule-title--cleanup {
  color: #f0a020;
}

.dryrun-rule-empty {
  margin: 0;
  font-size: 14px;
}
</style>
