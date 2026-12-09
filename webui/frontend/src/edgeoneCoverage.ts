import type { EdgeOneSiteStatus } from './types'

type TargetCoverage = EdgeOneSiteStatus['coverage'][number]

const reasonLabels = new Map([
  ['snapshot_unavailable', '站点回源地址快照不可用'],
  ['address_family_missing', '缺少站点所需的地址族'],
  ['edgeone_unavailable', '站点回源数据不可用'],
  ['conflict', '目标规则存在冲突'],
  ['unsupported', '云平台不支持所需规则'],
  ['s1_uncovered', '防火墙回读未覆盖全部所需权限'],
  ['compression_blocked', '压缩方案受阻'],
  ['compression_unverified', '压缩规则尚未回读核实'],
  ['compression_incomplete', '压缩规则回读覆盖不完整'],
  ['compression_risk_unknown', '无法确认压缩产生的额外放行范围'],
  ['compression_risk', '压缩产生的额外放行超出允许范围'],
])

function hasNoEvidence(item: TargetCoverage): boolean {
  return item.reasons.includes('no_coverage')
}

export function coverageSummary(site: EdgeOneSiteStatus): string {
  const coverage = site.coverage
  if (!coverage?.length) return '暂无可显示的目标覆盖记录'

  const complete = coverage.filter(item => item.complete).length
  const missing = coverage.filter(hasNoEvidence).length
  let summary = `最近一次可用覆盖 ${complete}/${coverage.length}`
  if (missing) summary += ` · ${missing} 个目标暂无回读证据`
  if (site.pending_version) summary += ' · 无法判断该覆盖是否对应待更新版本'
  return summary
}

export function targetCoverageLabel(item: TargetCoverage): string {
  if (hasNoEvidence(item)) return '暂无该目标的回读证据'
  return item.complete ? '最近一次可用覆盖完整' : '覆盖不完整'
}

export function targetCoverageReasons(item: TargetCoverage): string[] {
  return item.reasons
    .filter(reason => reason !== 'no_coverage')
    .map(reason => reasonLabels.get(reason) ?? `其他原因（${reason}）`)
}
