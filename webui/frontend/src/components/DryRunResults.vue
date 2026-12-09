<script setup lang="ts">
import { NCard, NDataTable, NAlert, NSpace, NStatistic, NGrid, NGi, NTag, NButton } from 'naive-ui'
import CompressionPreview from './CompressionPreview.vue'
import { computed, ref, watch } from 'vue'
import type { DryRunExecutionUnit, DryRunPreflight, DryRunResult, DryRunSimulation, DryRunSite, PlannedRule, PlanIssue, PlanMatch } from '../types'
import { buildDryRunView, hasTargetPlan, resourceStates } from '../dryRunView'
import type { DryRunResource } from '../dryRunView'

const props = defineProps<{
  results: DryRunResult[]
  warnings: string[]
  preflight?: DryRunPreflight | null
  executionUnits?: DryRunExecutionUnit[]
  simulation?: DryRunSimulation | null
  status: 'idle' | 'running' | 'completed' | 'failed'
  error: string
}>()

const view = computed(() => buildDryRunView(props.executionUnits ?? [], props.results, props.preflight))
const stats = computed(() => view.value.stats)
const assumedEdgeOne = computed(() => props.simulation?.mode === 'assumed_edgeone')
const skippedEdgeOne = computed(() => props.simulation?.mode === 'skipped_no_valid_binding')
const incompleteEdgeOnePreview = computed(() => view.value.resources.some(resource => resource.incomplete && resource.unit?.sites.length))
const openResources = ref(new Map<string, boolean>())
const openRecords = ref(new Set<number>())

watch(() => props.results, () => {
  openResources.value.clear()
  openRecords.value.clear()
})

function resourceOpen(resource: DryRunResource) {
  return openResources.value.get(resource.key) ?? resource.problem
}

function toggleResource(resource: DryRunResource) {
  openResources.value.set(resource.key, !resourceOpen(resource))
}

function toggleRecord(id: number) {
  if (openRecords.value.has(id)) openRecords.value.delete(id)
  else openRecords.value.add(id)
}

function knownCount(count: number, incomplete: number) {
  if (!incomplete) return count
  return count ? `${count}（已知）` : '未知'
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
  { title: '来源', key: 'sources' },
]

function desiredRows(rules: PlannedRule[]) {
  return (rules || []).map((r) => ({
    family: r.key.family,
    cidr: r.key.cidr,
    protocol: r.key.protocol,
    port: r.key.port,
    action: r.key.action,
    sources: [...(r.domains ?? []), ...(r.site_ids ?? []).map(site => `EdgeOne ${site}`)].join('、') +
      (r.implementable ? '' : '（平台不支持）'),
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

function emptyAddText(item: DryRunResult, resource: DryRunResource, inputIssue: string): string {
  const unit = resource.unit
  const blocked = resource.unknownAdd || resource.unknownBlockedAdd || resource.blockedAdd > 0 ||
    resource.state === 'blocked' || resource.state === 'limited'
  if (resource.plannedAdd > 0) {
    const count = `本记录明细无新增行。云资源规划新增 ${resource.plannedAdd} 条`
    return blocked ? `${count}（仅供参考），见资源摘要。` : `${count}，见资源摘要。`
  }
  if (inputIssue) return `${inputIssue}，无法确认是否需要新增。`
  if (item.conflicts?.length || unit?.conflicts.length) return '未计划新增，存在规则冲突。'
  if (item.unsupported?.length) return '暂无新增行，部分所需功能平台无法实施。'
  if (resource.incomplete) return '资源数据不足，无法确认是否需要新增。'
  if (blocked) return '本目标明细无新增行，请查看上方的阻断或容量提示。'
  if (!item.desired?.length) return '本目标明细未生成所需功能，暂无新增行。'
  if (item.coverage_ready && unit?.coverage_ready) return '无需新增，现有规则已覆盖本次所需功能。'
  return '本目标明细无新增行，仍缺少完整的覆盖证据。'
}

function emptyCleanupText(item: DryRunResult, unit: DryRunExecutionUnit | undefined, inputIssue: string): string {
  if (unit?.cleanup_candidates.length) {
    return `本目标明细无候选行。云资源有 ${unit.cleanup_candidates.length} 条清理候选，见资源摘要。`
  }
  if (unit?.cleanup_protected.length) return '云资源有受过渡保护的规则，见资源摘要。'
  if (inputIssue) return `${inputIssue}，无法确认是否有清理候选。`
  if (!unit?.data_complete) return '资源数据不足，无法确认是否有清理候选。'
  if (item.cleanup_deferred?.length) return '本次快照未发现 TAG 清理候选，清理延后原因见下方。'
  return '本次快照未发现清理候选。'
}

function targetRuleSections(item: DryRunResult, resource: DryRunResource) {
  const unit = resource.unit
  const snapshotFailed = Boolean(item.error || unit?.error)
  const inputIssue = incompleteInputs(item, unit)
  const desired = desiredRows(item.desired)
  return [
    {
      key: 'desired',
      title: '本次需要的规则',
      columns: desiredColumns,
      rows: desired,
      emptyText: snapshotFailed
        ? '云快照读取失败，无法显示所需功能。'
        : inputIssue || '本目标明细未生成所需功能。',
    },
    {
      key: 'owned',
      title: '已有本工具管理的规则覆盖',
      columns: changeColumns,
      rows: matchRows(item.satisfied_by_owned),
      emptyText: snapshotFailed ? '云快照读取失败，无法判断 TAG 规则匹配。' : emptyMatchText('TAG 规则', desired.length > 0, inputIssue),
    },
    {
      key: 'external',
      title: '已有外部规则覆盖',
      columns: changeColumns,
      rows: matchRows(item.satisfied_by_external),
      emptyText: snapshotFailed ? '云快照读取失败，无法判断外部规则匹配。' : emptyMatchText('外部规则', desired.length > 0, inputIssue),
    },
    {
      key: 'to-add',
      title: '预计新增',
      columns: changeColumns,
      rows: item.to_add || [],
      emptyText: snapshotFailed ? '云快照读取失败，无法判断是否需要新增。' : emptyAddText(item, resource, inputIssue),
    },
    {
      key: 'cleanup',
      title: '可能清理的规则',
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

      <NAlert v-if="!stats.total" type="info" :show-icon="false">
        本次未返回目标预览，请检查目标配置及页面提示
      </NAlert>
      <template v-else>
        <NGrid cols="2 s:3 l:6" responsive="screen" :x-gap="16" :y-gap="12" class="dryrun-stats" data-testid="dryrun-stats">
          <NGi>
            <NStatistic label="云资源" :value="stats.total" />
            <template v-for="(count, state) in stats.counts" :key="state">
              <div v-if="count">{{ resourceStates[state] }} {{ count }}</div>
            </template>
          </NGi>
          <NGi>
            <NStatistic label="预计新增" :value="knownCount(stats.allowed + stats.blocked, stats.unknown + stats.unknownBlocked)" />
            <div>可执行 {{ knownCount(stats.allowed, stats.unknown) }} · 受阻 {{ knownCount(stats.blocked, stats.unknownBlocked) }}</div>
            <div v-if="stats.unknownBlocked">受阻数量未确定</div>
            <div v-if="stats.unknown">{{ stats.unknown }} 个资源的新增数量待确认</div>
          </NGi>
          <NGi>
            <NStatistic label="可能清理" :value="knownCount(stats.candidates, stats.unknownCleanup)" />
            <div>当前可清理 {{ stats.cleanable }} 条<span v-if="stats.unknownCleanup">（已知）</span></div>
            <div v-if="stats.unknownCleanup">{{ stats.unknownCleanup }} 个资源的候选数量待确认</div>
          </NGi>
          <NGi><NStatistic label="数据不足" :value="stats.counts.incomplete" /></NGi>
          <NGi>
            <NStatistic label="平台不支持" :value="knownCount(stats.unsupported, stats.unknownUnsupported)" />
            <div v-if="stats.unknownUnsupported">{{ stats.unknownUnsupported }} 个资源尚未完整评估</div>
          </NGi>
          <NGi><NStatistic label="读取失败" :value="stats.counts.readFailed" /></NGi>
        </NGrid>

        <NSpace vertical size="medium">
          <NCard v-for="resource in view.resources" :key="resource.key" size="small" data-testid="dryrun-resource" :data-state="resource.state">
            <template #header>
              <div class="dryrun-resource-header">
                <strong>{{ resource.title }}</strong>
                <NTag :type="resource.problem ? 'warning' : 'default'" size="small" :bordered="false">{{ resourceStates[resource.state] }}</NTag>
              </div>
            </template>
            <div v-if="resource.ids.length">目标记录 {{ resource.ids.map(id => `#${id}`).join('、') }}</div>
            <p v-if="resource.state === 'skipped'" class="dryrun-resource-result">
              {{ skippedEdgeOne ? '此资源未参与本次模拟，请查看上方的 EdgeOne 绑定提示。' : '无适用规则，本次不会处理此资源。' }}
            </p>
            <template v-else>
              <p v-if="resource.state === 'unchanged'" class="dryrun-resource-result">现有规则已满足，没有预计变更。</p>
              <ul v-if="resource.reasons.length" class="dryrun-reasons">
                <li v-for="reason in resource.reasons" :key="reason">{{ reason }}</li>
              </ul>
              <p v-if="resource.sites.length" class="dryrun-resource-result">
                EdgeOne 站点：{{ resource.sites.join('、') }}
              </p>
              <p v-if="resource.allowedAdd || resource.blockedAdd || resource.unknownAdd || resource.unknownBlockedAdd" class="dryrun-resource-result">
                <span v-if="resource.allowedAdd">预计可新增 {{ resource.allowedAdd }} 条。 </span>
                <span v-if="resource.blockedAdd">预计新增 {{ resource.blockedAdd }} 条受阻。 </span>
                <span v-if="resource.unknownBlockedAdd">受阻数量未确定。 </span>
                <span v-if="resource.unknownAdd && resource.plannedAdd > resource.allowedAdd + resource.blockedAdd">规划新增 {{ resource.plannedAdd }} 条，仅供参考。</span>
                <span v-else-if="resource.unknownAdd && !resource.plannedAdd">新增数量未知。</span>
              </p>
              <p v-if="resource.candidates || resource.cleanupUncertain || resource.protectedCount" class="dryrun-resource-result">
                <template v-if="resource.candidates">
                  {{ resource.candidates }} 条清理候选<span v-if="resource.cleanupReference">（仅供参考）</span>，当前可清理 {{ resource.cleanable }} 条。
                </template>
                <span v-else-if="resource.cleanupUncertain">清理候选数量未知。</span>
                <span v-if="resource.protectedCount"> {{ resource.protectedCount }} 条受过渡保护。</span>
              </p>
            </template>
            <NButton text type="primary" data-testid="dryrun-resource-toggle" :aria-expanded="resourceOpen(resource)"
              :aria-controls="`dryrun-resource-details-${resource.ids[0]}`" @click="toggleResource(resource)">
              {{ resourceOpen(resource) ? '收起资源详情' : '展开资源详情' }}
            </NButton>
            <div v-if="resourceOpen(resource)" :id="`dryrun-resource-details-${resource.ids[0]}`" class="dryrun-resource-details" data-testid="dryrun-resource-details">
              <template v-if="resource.unit && !resource.readError && resource.state !== 'skipped'">
                <div>当前规则 {{ resource.unit.current_rule_count }} 条，预计占用 {{ resource.incomplete ? '未知' : resource.unit.transition_peak }}，规则上限 {{ resource.limit ?? '未知' }}。</div>
                <div>现有规则覆盖：{{ resource.incomplete ? '未知' : (resource.unit.coverage_ready ? '完整' : '未完整') }}。</div>
                <p v-if="resource.state === 'cleanupDeferred' && !resource.protectedCount">
                  {{ resource.unit.coverage_ready ? '当前快照尚未提供可清理的证据。' : '仍需确认现有规则已覆盖本次需要。' }}
                </p>
                <div v-for="site in resource.unit.sites" :key="site.zone_id">
                  站点 <b>{{ site.zone_id }}</b>：当前 {{ site.current_version || '未知' }}，
                  {{ site.pending_version ? `待更新 ${site.pending_version}` : site.data_complete ? '无待更新版本' : '待更新版本未知' }}，
                  {{ siteDataLabel(site) }}
                  <span v-if="site.data_source">；{{ site.data_source === 'cache' ? '正式缓存' : '本次查询' }}</span>
                  <span v-if="site.observed_at">；观测于 {{ new Date(site.observed_at).toLocaleString() }}</span>
                  <span v-if="site.error">；{{ site.error }}</span>
                  <span v-if="site.protected_cidrs.length">；保护 {{ site.protected_cidrs.join(', ') }}</span>
                </div>
                <NAlert v-for="(issue, index) in resource.unit.conflicts" :key="index" type="error" :show-icon="false">{{ issueText(issue) }}</NAlert>
                <CompressionPreview v-if="resource.unit.compression?.applicable" :compression="resource.unit.compression" :data-complete="resource.unit.data_complete" />
                <div v-if="resource.unit.cleanup_candidates.length && (resource.records.length > 1 || resource.unit.compression?.applicable)" class="dryrun-rule-section">
                  <div class="dryrun-rule-title dryrun-rule-title--cleanup">此资源的清理候选</div>
                  <NDataTable :columns="changeColumns" :data="resource.unit.cleanup_candidates" size="small" :max-height="200" :scroll-x="560" />
                </div>
              </template>
              <div v-for="item in resource.records" :key="item.target_id" class="dryrun-target-record">
                <strong>目标记录 #{{ item.target_id }}</strong>
                <div v-if="!hasTargetPlan(item)">{{ resource.state === 'skipped' ? '无适用规则' : '无直接绑定，使用同一云资源' }}</div>
                <div v-if="item.domains?.length">来源域名：{{ item.domains.join('、') }}</div>
                <div v-if="item.edgeone_sites?.length">绑定站点：{{ item.edgeone_sites.join('、') }}</div>
                <div v-if="item.error">{{ item.error }}</div>
                <template v-if="hasTargetPlan(item)">
                  <div v-for="(issues, heading) in { '清理暂缓原因': item.cleanup_deferred, '平台不支持': item.unsupported, '规则冲突': item.conflicts, 'DNS 解析失败': item.dns_errors }" :key="heading">
                    <template v-if="issues?.length">
                      {{ heading }}
                      <ul class="dryrun-reasons"><li v-for="(issue, index) in issues" :key="index">{{ issueText(issue) }}</li></ul>
                    </template>
                  </div>
                </template>
                <NButton v-if="resource.state !== 'skipped'" text type="primary" :data-testid="`dryrun-record-${item.target_id}`"
                  :aria-expanded="openRecords.has(item.target_id)" :aria-controls="`dryrun-record-details-${item.target_id}`" @click="toggleRecord(item.target_id)">
                  {{ openRecords.has(item.target_id) ? '收起规则明细' : '查看规则明细' }}
                </NButton>
                <div v-if="openRecords.has(item.target_id)" :id="`dryrun-record-details-${item.target_id}`" class="dryrun-record-details">
                  <p v-if="resource.records.length > 1">以下是这条目标记录的规划，增删汇总以资源摘要为准。</p>
                  <p v-if="hasTargetPlan(item)">
                    本记录所需规则覆盖：{{ item.error || resource.readError || incompleteInputs(item, resource.unit) ? '未知' : (item.coverage_ready ? '完整' : '未确认') }}。
                  </p>
                  <div v-for="section in targetRuleSections(item, resource)" :key="section.key" class="dryrun-rule-section">
                    <div class="dryrun-rule-title" :class="`dryrun-rule-title--${section.key}`">{{ section.title }}</div>
                    <NDataTable v-if="section.rows.length" :columns="section.columns" :data="section.rows" :bordered="true"
                      size="small" :max-height="200" :scroll-x="section.columns.length === 6 ? 660 : 560" />
                    <p v-else class="dryrun-rule-empty" :data-testid="`dryrun-empty-${section.key}`">{{ section.emptyText }}</p>
                  </div>
                </div>
              </div>
            </div>
          </NCard>
        </NSpace>
      </template>
      <p class="dryrun-resource-result">模拟不会写入云端，实际执行结果请查看同步日志或仪表盘。</p>
    </template>
  </div>
</template>

<style scoped>
.dryrun-stats {
  margin-bottom: 18px;
  font-size: 13px;
}

.dryrun-resource-header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  overflow-wrap: anywhere;
}

.dryrun-resource-result {
  margin: 6px 0;
  overflow-wrap: anywhere;
}

.dryrun-resource-details,
.dryrun-record-details {
  margin-top: 10px;
  overflow-wrap: anywhere;
}

.dryrun-target-record {
  margin-top: 12px;
  padding-top: 8px;
  border-top: 1px solid var(--n-border-color);
}

.dryrun-reasons {
  margin: 4px 0;
  padding-inline-start: 20px;
  overflow-wrap: anywhere;
}

.dryrun-rule-section + .dryrun-rule-section {
  margin-top: 12px;
}

.dryrun-rule-title {
  margin-bottom: 4px;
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
