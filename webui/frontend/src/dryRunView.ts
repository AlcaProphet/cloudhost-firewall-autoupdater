import { cloudLabelMap } from './constants'
import type { DryRunExecutionUnit, DryRunPreflight, DryRunResult } from './types'

export const resourceStates = {
  readFailed: '读取失败',
  incomplete: '数据不足',
  blocked: '阻断',
  limited: '部分受限',
  changing: '预计有变更',
  cleanupDeferred: '清理暂缓',
  unconfirmed: '未确认',
  unchanged: '无变更',
  skipped: '未参与',
}
type ResourceState = keyof typeof resourceStates
const stateOrder = Object.keys(resourceStates) as ResourceState[]

export function hasTargetPlan(record: DryRunResult): boolean {
  return Boolean(record.domains?.length || record.edgeone_sites?.length)
}

function resourceLabel(key: string, provider: string): string {
  const [cloud, region, resourceID] = key.split('\u0000')
  if (cloud && region && resourceID) {
    return [cloudLabelMap[cloud] || cloud, region, resourceID].join(' · ')
  }
  const match = /^([^()]+)\((.*)\)$/.exec(provider)
  return match ? `${cloudLabelMap[match[1]] || match[1]} · ${match[2]}` : provider || '云资源'
}

function sourceGate(hasDNS: boolean, hasEdgeOne: boolean, preflight?: DryRunPreflight | null) {
  if (preflight?.state === 'overlap' || preflight?.error) {
    return { allBlocked: true, mixed: false, reason: preflight.state === 'overlap' ? '地址重叠，参与的来源均受阻' : '全局地址检查失败，参与的来源均受阻' }
  }
  if (preflight?.state !== 'data_unavailable') return { allBlocked: false, mixed: false, reason: '' }
  const dnsBlocked = hasDNS && !preflight.dns_complete
  const edgeBlocked = hasEdgeOne && !preflight.edgeone_complete
  const affected = dnsBlocked || edgeBlocked
  const mixed = affected && ((hasDNS && !dnsBlocked) || (hasEdgeOne && !edgeBlocked))
  const names = [dnsBlocked ? 'DNS' : '', edgeBlocked ? 'EdgeOne' : ''].filter(Boolean)
  const reason = affected ? `${names.join(' 与 ')} 数据不足，${mixed ? '完整来源仍可按自身条件评估' : '本资源的来源均受阻'}` : ''
  return { allBlocked: affected && !mixed, mixed, reason }
}

function describeResource(key: string, records: DryRunResult[], unit: DryRunExecutionUnit | undefined, preflight?: DryRunPreflight | null) {
  const hasDNS = records.some(record => record.domains?.length)
  const sites = [...new Set([
    ...records.flatMap(record => record.edgeone_sites ?? []),
    ...(unit?.sites.map(site => site.zone_id) ?? []),
  ])]
  const hasEdgeOne = sites.length > 0
  const readError = (unit ? unit.error : records.find(record => record.error)?.error) || ''
  const skipped = Boolean(unit && records.length && !hasDNS && !hasEdgeOne && !readError)
  const gate = skipped ? sourceGate(false, false) : sourceGate(hasDNS, hasEdgeOne, preflight)
  const compression = unit?.compression
  const compressionUnknown = compression?.applicable && (unit?.main_add_limited === null ||
    (unit?.main_add_limited === undefined && !compression.assumed && compression.mode === 'unknown'))
  const incomplete = !skipped && (!unit?.data_complete || Boolean(compressionUnknown))
  const addLimited = unit?.main_add_limited === undefined
    ? Boolean(compression?.applicable && !compression.assumed &&
      compression.mode !== 'unknown' && (compression.mode === 'blocked' || compression.blockers.length))
    : unit.main_add_limited === true
  // Lighthouse 的超限标记也可能来自被拒绝的压缩方案，主计划已纳入的规则仍可在上限内。
  const peakWasOnlyCompression = addLimited && unit && compression?.applicable && unit.transition_peak <= compression.hard_cap
  const limitBlocksAdd = Boolean(unit?.limit_exceeded && unit.planned_add > 0 && !peakWasOnlyCompression)
  const wholeBlock = gate.allBlocked || limitBlocksAdd
  const hasConflicts = Boolean(unit?.conflicts.length)
  const canCount = !readError && !incomplete && !wholeBlock && !gate.mixed
  const plannedAdd = unit?.planned_add ?? 0
  const candidates = unit?.cleanup_candidates.length ?? 0
  const protectedCount = unit?.cleanup_protected.length ?? 0
  const allowedAdd = canCount ? plannedAdd : 0
  const blockedAdd = !readError && !incomplete && !gate.mixed && wholeBlock ? plannedAdd : 0
  const unknownAdd = !skipped && (Boolean(readError || incomplete || gate.mixed) || (!wholeBlock && hasConflicts))
  // 压缩规划会先过滤未准入的来源，整轮预检阻断后的零行不能说明原本无需新增。
  const gatedCompression = gate.allBlocked && compression?.applicable && !unit?.coverage_ready
  const unknownBlockedAdd = addLimited || Boolean(gatedCompression) || (wholeBlock && !blockedAdd && (incomplete || Boolean(readError)))
  const cleanable = canCount ? unit?.cleanup_deletable.length ?? 0 : 0
  const unsupported = unit?.unsupported_count ?? null
  const hasUnsupported = unsupported === null ? records.some(record => record.unsupported?.length) : unsupported > 0

  let state: ResourceState
  if (readError) state = 'readFailed'
  else if (skipped) state = 'skipped'
  else if (incomplete) state = 'incomplete'
  else if (wholeBlock || (addLimited && !allowedAdd && !cleanable)) state = 'blocked'
  else if (gate.mixed || addLimited || hasConflicts) state = 'limited'
  else if (allowedAdd || cleanable) state = 'changing'
  else if (candidates) state = 'cleanupDeferred'
  else if (unit?.coverage_ready && !protectedCount && !hasUnsupported && unsupported !== null) state = 'unchanged'
  else state = 'unconfirmed'

  const limit = unit?.limit ?? (compression?.applicable ? compression.hard_cap : null)
  const reasons: string[] = []
  if (readError) reasons.push('读取云端规则失败')
  else if (incomplete) reasons.push('数据不足，无法确认本次变更')
  if (gate.reason) reasons.push(gate.reason)
  if (unit?.limit_exceeded && !peakWasOnlyCompression) {
    reasons.push(limit == null ? '预计规则数超过平台上限' : `预计占用 ${Math.max(unit.transition_peak, compression?.assumed ? 0 : compression?.peak ?? 0)} 条，超过上限 ${limit} 条`)
  }
  if (addLimited) reasons.push('当前设置下的新增计划受限')
  if (hasConflicts) reasons.push('存在规则冲突')
  if (hasUnsupported) reasons.push(unsupported == null ? '存在平台不支持的规则' : `${unsupported} 条规则平台不支持`)
  if (state === 'unconfirmed' && !reasons.length) reasons.push('尚无法确认现有规则是否已满足本次需要')

  return {
    key, title: resourceLabel(key, unit?.provider || records[0]?.provider || ''),
    ids: [...new Set([...(unit?.target_ids ?? []), ...records.map(record => record.target_id)])].sort((a, b) => a - b),
    records, unit, state, reasons, limit, sites, readError, incomplete, plannedAdd, allowedAdd, blockedAdd, unknownAdd, unknownBlockedAdd,
    candidates, protectedCount, cleanable, unsupported,
    cleanupUncertain: Boolean(readError || incomplete),
    cleanupReference: Boolean(readError || incomplete || wholeBlock || gate.mixed),
    problem: hasUnsupported || !['changing', 'unchanged', 'skipped'].includes(state),
  }
}

export type DryRunResource = ReturnType<typeof describeResource>

export function buildDryRunView(units: DryRunExecutionUnit[], records: DryRunResult[], preflight?: DryRunPreflight | null) {
  const groups = new Map<string, { unit?: DryRunExecutionUnit; records: DryRunResult[] }>()
  for (const unit of units) groups.set(unit.target_key, { unit, records: [] })
  for (const record of records) {
    const key = record.execution_target_key || String(record.target_id)
    const group = groups.get(key) ?? { records: [] }
    group.records.push(record)
    groups.set(key, group)
  }
  const resources = Array.from(groups, ([key, group]) => describeResource(key, group.records, group.unit, preflight))
    .sort((a, b) => stateOrder.indexOf(a.state) - stateOrder.indexOf(b.state) || a.title.localeCompare(b.title) || a.key.localeCompare(b.key))
  const counts = Object.fromEntries(stateOrder.map(state => [state, 0])) as Record<ResourceState, number>
  const stats = { counts, total: resources.length, allowed: 0, blocked: 0, unknown: 0, unknownBlocked: 0, candidates: 0,
    cleanable: 0, unknownCleanup: 0, unsupported: 0, unknownUnsupported: 0 }
  for (const resource of resources) {
    counts[resource.state]++
    stats.allowed += resource.allowedAdd
    stats.blocked += resource.blockedAdd
    stats.unknown += Number(resource.unknownAdd)
    stats.unknownBlocked += Number(resource.unknownBlockedAdd)
    stats.candidates += resource.candidates
    stats.cleanable += resource.cleanable
    stats.unknownCleanup += Number(resource.cleanupUncertain)
    stats.unsupported += resource.unsupported ?? 0
    stats.unknownUnsupported += Number(resource.state !== 'skipped' && (resource.unsupported === null || resource.incomplete))
  }
  return { resources, stats }
}
