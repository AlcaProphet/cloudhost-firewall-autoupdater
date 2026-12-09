import { coverageSummary } from './edgeoneCoverage'
import type { EdgeOneSiteStatus } from './types'

function confirmationLabel(state: EdgeOneSiteStatus['confirmation_state']): string {
  if (state === 'accepted') return '已确认，等待生效'
  if (state === 'unknown') return '确认结果未知'
  return ''
}

function versionStatus(site: EdgeOneSiteStatus): string {
  if (site.pending_version) return '有新版本待确认'
  if (site.transition_pending_version) return `正在追踪版本 ${site.transition_pending_version}`
  return site.last_query_at ? '无待更新版本' : '尚未查询'
}

export function summarizeEdgeOneSite(site: EdgeOneSiteStatus) {
  const localConfirmation = confirmationLabel(site.confirmation_state)
  const trackedVersion = site.transition_pending_version
  // 版本号不同足以识别旧记录；版本号相同也无法校验网段指纹。
  const showLocalRecord = trackedVersion && trackedVersion !== site.pending_version
  const confirmation = site.pending_version && showLocalRecord ? '' : localConfirmation
  const outcome = site.actual_effective ? '已生效' : confirmation
  const queryFailure = site.last_query_error
    ? (site.last_query_at ? '查询失败，显示上次结果' : '查询失败，暂无可用版本信息')
    : ''
  const lastSuccess = site.last_query_at ? new Date(site.last_query_at).toLocaleString() : '暂无记录'
  const versionAndQuery = [`当前版本 ${site.current_version || '未知'}`]
  if (site.pending_version) versionAndQuery.push(`待更新版本 ${site.pending_version}`)
  versionAndQuery.push(`最近成功查询 ${lastSuccess}`)

  return {
    label: outcome || queryFailure || versionStatus(site),
    versionAndQuery: versionAndQuery.join(' · '),
    queryNotice: outcome ? queryFailure : '',
    localRecord: localConfirmation && showLocalRecord
      ? `${trackedVersion} 的本机确认记录：${localConfirmation}`
      : '',
    coverage: coverageSummary(site),
  }
}
