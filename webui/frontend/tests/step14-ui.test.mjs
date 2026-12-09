// Build8 Step 14：仪表盘、站点状态与 Dry Run 三种 200 结果的可区分展示。
import assert from 'node:assert/strict'
import test from 'node:test'
import { deferred, mount } from './helpers/compiled-component.mjs'

const baseStatus = extra => ({
  running: true, enabled: true, last_sync: null, last_success: null, last_round: null,
  round_started_at: null, process_started_at: '2026-11-14T00:00:00Z',
  dns: { enabled: true, effective: true, next_due_at: '2026-11-14T00:05:00Z' },
  edgeone: { enabled: true, effective: true, next_due_at: '2026-11-17T00:00:00Z' },
  address_preflight: { state: 'clear', dns_complete: true, edgeone_complete: true, known_conflict: false, protected_cidrs: [] },
  ...extra,
})
const site = extra => ({
  zone_id: 'zone-a', target_ids: [1], current_version: 'v1', pending_version: '',
  planned_active_at: null, last_query_at: null, last_query_request_id: '', last_query_error: '',
  coverage: [], confirmation_state: 'not_attempted', confirmation_request_id: '',
  last_confirmation_error: '', actual_effective: false, actual_active_at: null, actual_confirmed: null,
  protected_cidrs: [], transition_base_version: 'v1', transition_pending_version: '',
  transition_updated_at: null, transition_error: '', ...extra,
})

function dashboardRequest(preflight, sites = []) {
  return async url => {
    if (url === '/api/sync/status') return baseStatus({ address_preflight: preflight })
    if (url === '/api/edgeone/status') return { enabled: true, effective: true, next_due_at: null, sites }
    if (url === '/api/targets' || url === '/api/rules') return []
    return {}
  }
}

for (const tc of [
  ['clear', { state: 'clear', dns_complete: true, edgeone_complete: true, known_conflict: false, protected_cidrs: [] }, 'success', /完整，未发现地址重叠/],
  ['overlap', { state: 'overlap', dns_complete: true, edgeone_complete: true, known_conflict: true, protected_cidrs: [], conflict: { dns_name: 'home.example', dns_address: '203.0.113.7', edgeone_prefix: '203.0.113.0/24', zone_id: 'zone-a' } }, 'error', /地址重叠/],
  ['data_unavailable', { state: 'data_unavailable', dns_complete: false, edgeone_complete: true, known_conflict: false, protected_cidrs: ['198.51.100.0/24'] }, 'warning', /数据不足：DNS 侧输入不完整.*单侧继续/],
  ['single_source', { state: 'single_source', dns_complete: true, edgeone_complete: true, known_conflict: false, protected_cidrs: [] }, 'info', /仅单项来源启用/],
]) {
  test(`B8S14 仪表盘预检 ${tc[0]} 使用独立提示`, async () => {
    const e = mount('views/Dashboard.vue', dashboardRequest(tc[1]))
    await e.mounted()
    await e.s.fetchStatus()
    const node = e.inspect().nodes.find(n => n.props?.['data-testid'] === 'preflight-hint')
    assert.ok(node, '必须渲染预检提示')
    assert.equal(node.props.type, tc[2])
    assert.match(e.inspect().text, tc[3])
  })
}

test('B8S14 仪表盘展示两侧启用/到期和四类站点确认状态', async () => {
  const sites = [
    site({ zone_id: 'zone-pending', pending_version: 'v2', last_query_at: '2026-11-14T01:02:03Z' }),
    site({ zone_id: 'zone-unknown', confirmation_state: 'unknown' }),
    site({ zone_id: 'zone-accepted', confirmation_state: 'accepted' }),
    site({ zone_id: 'zone-effective', actual_effective: true }),
  ]
  const e = mount('views/Dashboard.vue', dashboardRequest(baseStatus({}).address_preflight, sites))
  await e.mounted()
  await e.s.fetchStatus()
  await e.s.fetchEdgeStatus()
  const text = e.inspect().text
  assert.match(text, /DNS：已启用并生效；下次到期：/)
  assert.match(text, /EdgeOne：已启用并生效；下次到期：/)
  assert.match(text, /有新版本待确认/)
  assert.match(text, /确认结果未知/)
  assert.match(text, /已确认，等待生效/)
  assert.match(text, /已生效/)
  assert.match(text, /暂无可显示的目标覆盖记录/)
  assert.match(text, /最近成功查询 暂无记录/)
})

test('B8S14 仪表盘 EdgeOne 状态乱序响应只接受最新请求', async () => {
  const a = deferred(), b = deferred()
  let calls = 0
  const e = mount('views/Dashboard.vue', async url => {
    if (url === '/api/edgeone/status') return ++calls === 1 ? a.promise : b.promise
    if (url === '/api/sync/status') return baseStatus({})
    return []
  })
  await e.mounted()
  const old = e.s.fetchEdgeStatus(), latest = e.s.fetchEdgeStatus()
  b.resolve({ enabled: true, effective: true, next_due_at: null, sites: [site({ zone_id: 'newest' })] })
  await latest
  a.resolve({ enabled: true, effective: true, next_due_at: null, sites: [site({ zone_id: 'stale' })] })
  await old
  const text = e.inspect().text
  assert.match(text, /newest/)
  assert.doesNotMatch(text, /stale/)
})

test('B8S14 EdgeOne 页面状态区区分覆盖/确认/查询记录并展示保护', async () => {
  const sites = [
    site({
      zone_id: 'zone-e', confirmation_state: 'accepted', actual_effective: true,
      last_query_at: '2026-11-14T01:02:03Z', protected_cidrs: ['198.51.100.0/24'],
      coverage: [{ target_id: 1, target_key: 'tc_cvm\u0000ap-guangzhou\u0000sg-a', complete: true, reasons: [] }],
    }),
  ]
  const e = mount('views/EdgeOne.vue', async url => {
    if (url === '/api/settings') return { edgeone_enabled: 'true' }
    if (url === '/api/targets') return [{ id: 1, cloud_type: 'tc_cvm', region: 'ap-guangzhou', resource_id: 'sg-a' }]
    if (url === '/api/edgeone/sites') return { sites: [{ zone_id: 'zone-e', target_ids: [1], protocol: 'TCP', ports: '443', address_family: 'ipv4' }] }
    if (url === '/api/edgeone/status') return { enabled: true, effective: true, next_due_at: null, sites }
    return {}
  })
  await e.mounted()
  await e.s.loadStatus()
  const text = e.inspect().text
  assert.match(text, /当前版本.*v1/)
  assert.match(text, /覆盖 1\/1/)
  assert.match(text, /已生效/)
  assert.match(text, /过渡保护：198\.51\.100\.0\/24/)
})

test('I11-03 两页按同一证据区分版本查询、确认、过渡及生效', async () => {
  const complete = { target_id: 1, target_key: 'tc_cvm\u0000ap-guangzhou\u0000sg-a', complete: true, reasons: [] }
  const incomplete = { ...complete, complete: false, reasons: ['s1_uncovered'] }
  const previous = { last_query_at: '2026-12-08T05:00:00Z', coverage: [complete] }
  const pending = { ...previous, pending_version: 'v2', transition_pending_version: 'v2' }
  const accepted = { confirmation_state: 'accepted', confirmation_request_id: 'req-v2' }
  const unknown = { confirmation_state: 'unknown' }
  const localOnly = { current_version: '', transition_base_version: 'v1', transition_pending_version: 'v2' }
  const queryError = { last_query_error: 'EdgeOne 查询失败' }
  const cases = [
    ['new-process', { current_version: '' }, '尚未查询'],
    ['no-pending', previous, '无待更新版本'],
    ['first-query-failed', { current_version: '', ...queryError }, '查询失败，暂无可用版本信息'],
    ['stale-observation', { ...pending, ...queryError }, '查询失败，显示上次结果'],
    ['incomplete', { ...pending, coverage: [incomplete] }, '有新版本待确认'],
    ['complete-from-unknown-version', pending, '有新版本待确认'],
    ['accepted', { ...pending, ...accepted }, '已确认，等待生效'],
    ['changed-on-recheck', { ...pending, pending_version: 'v3', last_confirmation_error: '发送前重查发现变化，本轮未发送' }, '有新版本待确认'],
    ['unknown', { ...pending, ...unknown }, '确认结果未知'],
    ['restarted-unknown', { ...localOnly, ...unknown }, '确认结果未知'],
    ['rejected', { ...pending, last_confirmation_error: '确认未执行或服务端明确拒绝，允许下一轮重试' }, '有新版本待确认'],
    ['not-sent', { ...pending, last_confirmation_error: '确认未发送' }, '有新版本待确认'],
    ['restarted-tracking', localOnly, '正在追踪版本 v2'],
    ['effective', { ...previous, current_version: 'v2', actual_effective: true }, '已生效'],
    ['restarted-after-effect', { ...previous, current_version: 'v2' }, '无待更新版本'],
    ['waiting-without-diagnostic', { ...previous, pending_version: 'v2' }, '有新版本待确认'],
    ['pending-disappeared', { ...previous, ...accepted, transition_pending_version: 'v2' }, '已确认，等待生效'],
    ['old-accepted', { ...pending, ...accepted, pending_version: 'v3' }, '有新版本待确认'],
    ['old-unknown', { ...pending, ...unknown, pending_version: 'v3' }, '有新版本待确认'],
    ['accepted-with-query-failure', { ...pending, ...accepted, ...queryError }, '已确认，等待生效'],
  ]
  const sites = cases.map(([zone_id, extra]) => site({ zone_id, ...extra }))
  const request = dashboardRequest(baseStatus({}).address_preflight, sites)
  const edge = mount('views/EdgeOne.vue', request)
  const dash = mount('views/Dashboard.vue', request)
  await edge.mounted()
  await dash.mounted()
  await dash.s.fetchEdgeStatus()
  const edgeView = edge.inspect(), dashView = dash.inspect()
  const content = (view, id) => view.nodes.filter(n => n.props?.['data-testid'] === id).map(n => n.children)
  const expected = cases.map(([, , label]) => label)
  assert.deepEqual(content(edgeView, 'edge-site-status'), expected)
  assert.deepEqual(content(dashView, 'edge-site-status'), expected)
  assert.deepEqual(content(dashView, 'edge-site-observation'), content(edgeView, 'edge-site-observation'))
  assert.deepEqual(content(dashView, 'edge-coverage-summary'), content(edgeView, 'edge-coverage-summary'))
  assert.equal(content(edgeView, 'edge-coverage-summary')[1], '最近一次可用覆盖 1/1')
  assert.match(content(edgeView, 'edge-coverage-summary')[5], /1\/1.*无法判断该覆盖是否对应待更新版本/)
  for (const { text } of [edgeView, dashView]) {
    assert.match(text, /old-accepted 有新版本待确认.*待更新版本 v3.*v2 的本机确认记录：已确认，等待生效/)
    assert.match(text, /old-unknown 有新版本待确认.*待更新版本 v3.*v2 的本机确认记录：确认结果未知/)
    assert.match(text, /accepted-with-query-failure 已确认，等待生效.*最近成功查询.*查询失败，显示上次结果/)
    assert.doesNotMatch(text, /查询错误：\s*无|待更新版本 未知|即将确认/)
  }
})

test('I11-03 查询与确认证据只在 EdgeOne 的折叠区提供，轮询继续使用现有 GET', async () => {
  const observed = { last_query_at: '2026-12-08T05:00:00Z', last_query_request_id: 'req-query', pending_version: 'v3' }
  const sites = [
    site({ ...observed, actual_confirmed: true, last_confirmation_error: '发送前重查发现变化，本轮未发送',
      confirmation_state: 'accepted', confirmation_request_id: 'req-confirm-v2', transition_pending_version: 'v2',
      transition_updated_at: observed.last_query_at, protected_cidrs: ['198.51.100.0/24'], transition_error: '读取过渡保护失败' }),
    site({ ...observed, zone_id: 'zone-b', actual_confirmed: false, last_query_error: '读取版本失败' }),
    site({ ...observed, zone_id: 'zone-c', actual_confirmed: null }),
  ]
  const request = dashboardRequest(baseStatus({}).address_preflight, sites)
  const edge = mount('views/EdgeOne.vue', request)
  const dash = mount('views/Dashboard.vue', request)
  await edge.mounted()
  await dash.mounted()
  await dash.s.fetchStatus()
  const edgeView = edge.inspect(), dashView = dash.inspect()
  const details = edgeView.nodes.filter(n => n.props?.['data-testid'] === 'edge-site-details')
  assert.equal(details.length, 3)
  assert.ok(details.every(n => n.type === 'details' && !Object.hasOwn(n.props || {}, 'open')))
  assert.ok(details.every(n => n.children[0].type === 'summary' && !n.children[0].props?.onClick))
  assert.match(edgeView.text, /最近确认诊断：发送前重查发现变化，本轮未发送/)
  assert.match(edgeView.text, /查询错误：读取版本失败/)
  assert.match(edgeView.text, /查询请求 ID：req-query/)
  assert.match(edgeView.text, /本机确认请求 ID\s*（v2）\s*：req-confirm-v2/)
  assert.match(edgeView.text, /过渡记录更新时间：\s*\d.*过渡保护：198\.51\.100\.0\/24.*过渡记录错误：读取过渡保护失败/)
  assert.deepEqual([...edgeView.text.matchAll(/当前版本生效前确认（云端标记）：(是|否|暂无可用值)/g)].map(m => m[1]), ['是', '否', '暂无可用值'])
  assert.match(dashView.text, /有新版本待确认/)
  assert.doesNotMatch(dashView.text, /查询与确认说明|最近确认诊断|云端标记|req-confirm|198\.51\.100/)
  assert.equal(dashView.nodes.find(n => n.props?.href === '#/edgeone')?.props.tag, 'a')

  for (const page of [edge, dash]) {
    assert.ok(page.calls.every(([, options]) => !options?.method || options.method === 'GET'))
    const requestCount = page.calls.filter(([url]) => url === '/api/edgeone/status').length
    assert.equal(requestCount, 1)
    const [timer] = page.intervals.values()
    assert.equal(timer.ms, 5000)
    await timer.fn()
    assert.deepEqual(page.calls.filter(([url]) => url === '/api/edgeone/status'), [['/api/edgeone/status'], ['/api/edgeone/status']])
  }
})

test('I11-02 两页共用物理目标覆盖摘要，EdgeOne 明细分别展示每个目标的状态与原因', async () => {
  const targets = [
    { id: 11, cloud_type: 'tc_cvm', region: 'ap-guangzhou', resource_id: 'sg-a' },
    { id: 12, cloud_type: 'tc_lighthouse', region: 'ap-guangzhou', resource_id: 'lhins-b' },
    { id: 13, cloud_type: 'ali_swas', region: 'cn-hangzhou', resource_id: 'swas-c' },
    { id: 14, cloud_type: 'tc_cvm', region: 'ap-guangzhou', resource_id: 'sg-a' },
  ]
  const complete = { target_id: 11, target_key: 'tc_cvm\u0000ap-guangzhou\u0000sg-a', complete: true, reasons: [] }
  const incomplete = {
    target_id: 12, target_key: 'tc_lighthouse\u0000ap-guangzhou\u0000lhins-b', complete: false,
    reasons: ['s1_uncovered', 'compression_unverified', 'future_reason'],
  }
  const missing = { target_id: 13, target_key: 'ali_swas\u0000cn-hangzhou\u0000swas-c', complete: false, reasons: ['no_coverage'] }
  const sites = [
    site({ target_ids: [11, 12, 13], pending_version: 'v2', coverage: [complete, incomplete, missing] }),
    site({ zone_id: 'zone-b', target_ids: [14], coverage: [{ ...complete, target_id: 14 }] }),
    site({ zone_id: 'zone-empty', target_ids: [12] }),
    site({ zone_id: 'zone-missing', target_ids: [13], coverage: [missing] }),
  ]
  const request = async url => {
    if (url === '/api/settings') return { edgeone_enabled: 'true' }
    if (url === '/api/targets') return targets
    if (url === '/api/edgeone/sites') return { sites: [] }
    return dashboardRequest(baseStatus({}).address_preflight, sites)(url)
  }
  const edge = mount('views/EdgeOne.vue', request)
  const dash = mount('views/Dashboard.vue', request)
  await edge.mounted()
  await dash.mounted()
  await dash.s.fetchEdgeStatus()

  const summary = view => view.nodes
    .filter(n => n.props?.['data-testid'] === 'edge-coverage-summary')
    .map(n => n.children)
  const edgeView = edge.inspect()
  const dashView = dash.inspect()
  assert.deepEqual(summary(edgeView), [
    '最近一次可用覆盖 1/3 · 1 个目标暂无回读证据 · 无法判断该覆盖是否对应待更新版本',
    '最近一次可用覆盖 1/1',
    '暂无可显示的目标覆盖记录',
    '最近一次可用覆盖 0/1 · 1 个目标暂无回读证据',
  ])
  assert.deepEqual(summary(dashView), summary(edgeView))
  assert.doesNotMatch(dashView.text, /逐目标覆盖|sg-a|future_reason/)
  const details = edgeView.nodes.filter(n => n.props?.['data-testid'] === 'edge-target-coverage')
  assert.equal(details.length, 3, '只有接口返回目标行的站点有展开入口')
  assert.ok(details.every(n => !Object.hasOwn(n.props || {}, 'open')), '各站点的明细默认折叠')
  const rows = edgeView.nodes.filter(n => n.props?.['data-testid'] === 'edge-target-coverage-row')
  assert.deepEqual(rows.map(n => n.children[0].children), [
    '腾讯云CVM · ap-guangzhou · sg-a · 目标记录 #11 · 安全组，规则影响组内关联实例',
    '腾讯云轻量云 · ap-guangzhou · lhins-b · 目标记录 #12 · 实例',
    '阿里云轻量云 · cn-hangzhou · swas-c · 目标记录 #13 · 实例',
    '腾讯云CVM · ap-guangzhou · sg-a · 目标记录 #14 · 安全组，规则影响组内关联实例',
    '阿里云轻量云 · cn-hangzhou · swas-c · 目标记录 #13 · 实例',
  ])
  assert.deepEqual(rows.map(n => n.children[1].children[0].children), [
    '最近一次可用覆盖完整', '覆盖不完整', '暂无该目标的回读证据',
    '最近一次可用覆盖完整', '暂无该目标的回读证据',
  ])
  assert.deepEqual(rows[1].children[1].children[1].children.map(n => n.children), [
    ' · 防火墙回读未覆盖全部所需权限', ' · 压缩规则尚未回读核实', ' · 其他原因（future_reason）',
  ])
  assert.doesNotMatch(edgeView.text, /no_coverage|s1_uncovered|同步失败|上次成功时间/)
  assert.ok([...edge.calls, ...dash.calls].every(([, options]) => !options?.method || options.method === 'GET'))
})

test('I11-02 目标列表缺项或物理身份已变更时保留证据行，按本地记录 ID 回退', async () => {
  const coverage = [11, 12].map(id => ({
    target_id: id, target_key: `tc_cvm\u0000ap-guangzhou\u0000sg-${id}`, complete: true, reasons: [],
  }))
  const e = mount('views/EdgeOne.vue', async url => {
    if (url === '/api/targets') return [{ id: 11, cloud_type: 'tc_cvm', region: 'ap-guangzhou', resource_id: 'sg-different' }]
    if (url === '/api/edgeone/status') return { sites: [site({ target_ids: [11, 12], coverage })] }
    return {}
  })
  await e.mounted()
  const { nodes, text } = e.inspect()
  assert.deepEqual(nodes.filter(n => n.props?.['data-testid'] === 'edge-target-coverage-row').map(n => n.children[0].children), [
    '目标记录 #11 · 目标未在当前云资源列表中找到',
    '目标记录 #12 · 目标未在当前云资源列表中找到',
  ])
  assert.match(text, /最近一次可用覆盖 2\/2/)
  assert.doesNotMatch(text, /sg-different|\u0000/)
})

test('I11-02 云资源管理按本地记录 ID 显示同一物理目标的两条配置', async () => {
  const targets = [11, 24].map(id => ({ id, cloud_type: 'tc_cvm', region: 'ap-guangzhou', resource_id: 'sg-a' }))
  const e = mount('views/Targets.vue', async url => url === '/api/targets' ? targets : [])
  await e.mounted()
  const table = e.inspect().nodes.find(n => n.type?.name === 'NDataTable')
  const idColumn = table.props.columns.find(column => column.title === '目标记录 ID')
  assert.deepEqual(Array.from(table.props.data, idColumn.render), ['#11', '#24'])
})

test('I11-02 状态刷新失败保留最近结果并标记，恢复后更新，离页后忽略晚到响应和旧回调', async () => {
  const late = deferred()
  let result = 'initial'
  const coverage = [{ target_id: 1, target_key: 'tc_cvm\u0000ap-guangzhou\u0000sg-a', complete: true, reasons: [] }]
  const e = mount('views/EdgeOne.vue', async url => {
    if (url !== '/api/edgeone/status') return {}
    if (result === 'late') return late.promise
    if (result === 'error') throw new Error('fixture status failed')
    return { sites: [site({ coverage: result === 'initial' ? coverage : [] })] }
  })
  await e.mounted()
  const [{ fn: poll }] = e.intervals.values()
  result = 'error'
  await poll()
  assert.match(e.inspect().text, /读取站点状态失败：fixture status failed.*以下为最近一次成功记录.*最近一次可用覆盖 1\/1/)
  result = 'empty'
  await poll()
  assert.match(e.inspect().text, /暂无可显示的目标覆盖记录/)
  assert.doesNotMatch(e.inspect().text, /读取站点状态失败|最近一次可用覆盖 1\/1/)

  result = 'late'
  const pending = poll()
  e.unmount()
  assert.equal(e.intervals.size, 0)
  late.resolve({ sites: [site({ coverage })] })
  await pending
  const requests = e.calls.length
  await poll()
  assert.equal(e.calls.length, requests)
  assert.match(e.inspect().text, /暂无可显示的目标覆盖记录/)
})

function preflight(state, extra = {}) {
  return { state, dns_complete: true, edgeone_complete: true, known_conflict: false, protected_cidrs: [], error: '', ...extra }
}
const unit = extra => ({
  target_key: 'tc_cvm\u0000ap-guangzhou\u0000sg-a', target_ids: [1], provider: 'tc_cvm(sg-a)',
  sites: [], protected_cidrs: [], rules_read: 2, current_rule_count: 2, planned_add: 1,
  transition_peak: 3, limit: null, limit_source: 'unknown', limit_exceeded: false,
  coverage_ready: true, data_complete: true, conflicts: [], cleanup_candidates: [], cleanup_deletable: [],
  cleanup_protected: [], error: '', unsupported_count: 0, main_add_limited: false, ...extra,
})

for (const tc of [
  ['clear', preflight('clear'), 'success', /完整，未发现地址重叠/],
  ['overlap', preflight('overlap', { known_conflict: true, conflict: { dns_name: 'a', dns_address: '203.0.113.7', edgeone_prefix: '203.0.113.0/24', zone_id: 'zone-a' } }), 'error', /本次预检阻断 DNS 与 EdgeOne.*以下规划明细仅供参考/],
  ['data_unavailable', preflight('data_unavailable', { dns_complete: false }), 'warning', /本次预检阻断 DNS.*完整来源仍按自身安全门评估/],
  ['single_source', preflight('single_source'), 'info', /未检查两者的地址重叠/],
]) {
  test(`B8S14 DryRun 同一 200 的 ${tc[0]} 结果可区分`, () => {
    const e = mount('components/DryRunResults.vue')
    const out = e.inspect({
      status: 'completed', results: [], warnings: [], preflight: tc[1], executionUnits: [unit()], error: '',
    })
    const alert = out.nodes.find(n => n.props?.['data-testid'] === 'dryrun-preflight')
    assert.ok(alert, '必须渲染 DryRun 预检提示')
    assert.equal(alert.props.type, tc[2])
    assert.match(out.text, tc[3])
  })
}

test('B8S14 DryRun 资源详情显示容量、未知限额、保护与站点版本', () => {
  const e = mount('components/DryRunResults.vue')
  const initial = e.inspect({
    status: 'completed', results: [], warnings: [],
    preflight: preflight('clear'),
    executionUnits: [unit({
      protected_cidrs: ['198.51.100.0/24'], cleanup_protected: [{ protocol: 'TCP', port: '443', cidr: '198.51.100.0/24' }],
      sites: [{ zone_id: 'zone-a', target_ids: [1], current_version: 'v1', pending_version: 'v2', planned_active_at: null, address_family: 'ipv4', data_complete: true, reasons: [], protected_cidrs: ['198.51.100.0/24'] }],
    })],
    error: '',
  })
  initial.nodes.find(n => n.props?.['data-testid'] === 'dryrun-resource-toggle').props.onClick()
  const out = e.inspect()
  assert.match(out.text, /当前规则 2 条/)
  assert.match(out.text, /规则上限 未知/)
  assert.match(out.text, /站点 zone-a.*当前 v1.*待更新 v2/)
  assert.match(out.text, /保护 198\.51\.100\.0\/24/)
  assert.match(out.text, /1 条受过渡保护/)
})

test('B8S14 总暂停时立即同步禁用，模拟页仍可独立执行', async () => {
  const e = mount('views/Dashboard.vue', async url => {
    if (url === '/api/sync/status') return baseStatus({ enabled: false })
    if (url === '/api/edgeone/status') return { enabled: true, effective: false, next_due_at: null, sites: [] }
    return []
  })
  await e.mounted()
  await e.s.fetchStatus()
  const buttons = e.inspect().nodes.filter(n => n.type?.name === 'NButton')
  assert.ok(e.inspect().text.includes('立即同步'), '必须渲染立即同步按钮')
  assert.ok(buttons.some(n => n.props?.disabled === '' || n.props?.disabled === true), '总暂停时正式触发必须禁用')
  const runTest = mount('views/RunTest.vue', async () => ({ results: [], warnings: [], preflight: preflight('single_source'), execution_units: [] }))
  await runTest.mounted()
  await runTest.s.runDryRun()
  assert.equal(runTest.calls.filter(([url]) => url === '/api/sync/dryrun').length, 1)
})

test('B8S14 仪表盘卸载后清理轮询并忽略晚到响应', async () => {
  let hold = false
  const late = deferred()
  const e = mount('views/Dashboard.vue', async url => {
    if (url === '/api/sync/status') return hold ? late.promise : baseStatus({})
    if (url === '/api/edgeone/status') return { enabled: true, effective: true, next_due_at: null, sites: [] }
    if (url === '/api/targets' || url === '/api/rules') return []
    return {}
  })
  await e.mounted()
  assert.equal(e.intervals.size, 1, '挂载后应有轮询定时器')
  hold = true
  const pending = e.s.fetchStatus()
  e.unmount()
  assert.equal(e.intervals.size, 0, '卸载后必须清理轮询定时器')
  late.resolve(baseStatus({ last_sync: '2099-01-01T00:00:00Z' }))
  await pending
  assert.equal(e.s.status.value.last_sync, null, '卸载后的晚到响应不得更新状态')
})

test('B8S14 仪表盘预检两侧均不足时阻断两侧', async () => {
  const e = mount('views/Dashboard.vue', dashboardRequest({
    state: 'data_unavailable', dns_complete: false, edgeone_complete: false,
    known_conflict: false, protected_cidrs: [], observed_at: '2026-11-14T00:01:00Z',
  }))
  await e.mounted()
  await e.s.fetchStatus()
  const node = e.inspect().nodes.find(n => n.props?.['data-testid'] === 'preflight-hint')
  assert.ok(node)
  assert.equal(node.props.type, 'warning')
  assert.match(e.inspect().text, /两侧输入均不完整.*阻断两侧/)
  assert.doesNotMatch(e.inspect().text, /单侧继续/)
})

test('B8S14 仪表盘未观察预检不误报数据不足', async () => {
  const e = mount('views/Dashboard.vue', dashboardRequest({
    state: 'data_unavailable', dns_complete: false, edgeone_complete: false,
    known_conflict: false, protected_cidrs: [],
  }))
  await e.mounted()
  await e.s.fetchStatus()
  const node = e.inspect().nodes.find(n => n.props?.['data-testid'] === 'preflight-hint')
  assert.ok(node)
  assert.equal(node.props.type, 'info')
  assert.match(e.inspect().text, /尚未完成首次全局预检/)
  assert.doesNotMatch(e.inspect().text, /数据不足：/)
})

test('B8S14 仪表盘站点状态读取失败明确提示，不冒充暂无记录', async () => {
  const e = mount('views/Dashboard.vue', async url => {
    if (url === '/api/sync/status') return baseStatus({})
    if (url === '/api/edgeone/status') throw new Error('fixture status failed')
    return []
  })
  await e.mounted()
  await e.s.fetchStatus()
  await e.s.fetchEdgeStatus()
  const node = e.inspect().nodes.find(n => n.props?.['data-testid'] === 'edge-status-error')
  assert.ok(node, '必须渲染站点状态错误提示')
  assert.match(e.inspect().text, /读取站点状态失败：fixture status failed/)
  assert.doesNotMatch(e.inspect().text, /暂无站点运行状态记录/)
})

test('B8S14 DryRun 双侧不足提示阻断两侧', () => {
  const e = mount('components/DryRunResults.vue')
  const out = e.inspect({
    status: 'completed', results: [], warnings: [],
    preflight: preflight('data_unavailable', { dns_complete: false, edgeone_complete: false }),
    executionUnits: [], error: '',
  })
  const alert = out.nodes.find(n => n.props?.['data-testid'] === 'dryrun-preflight')
  assert.ok(alert)
  assert.match(out.text, /本次预检阻断 DNS 与 EdgeOne.*两侧数据均不完整/)
  assert.doesNotMatch(out.text, /完整来源仍按自身安全门评估/)
})

test('B8S14 DryRun 仅 EdgeOne 站点目标显示真实计划，不冒充无适用规则', () => {
  const e = mount('components/DryRunResults.vue')
  const result = {
    target_id: 1, execution_target_key: 'tc_cvm\u0000ap-guangzhou\u0000sg-a',
    provider: 'tc_cvm(sg-a)', domains: [], edgeone_sites: ['zone-a'],
    desired: [], satisfied_by_owned: [], satisfied_by_external: [],
    to_add: [{ protocol: 'TCP', port: '443', action: 'ACCEPT', cidr: '198.51.100.0/24', desc: '[edgeone]' }],
    cleanup_candidates: [], cleanup_deferred: [], dns_errors: [], unsupported: [], conflicts: [],
    coverage_ready: false, error: '',
  }
  const out = e.inspect({
    status: 'completed', results: [result], warnings: [],
    preflight: preflight('single_source'), executionUnits: [unit()], error: '',
  })
  assert.match(out.text, /EdgeOne 站点：zone-a/)
  assert.match(out.text, /预计可新增 1 条/)
  assert.doesNotMatch(out.text, /无适用规则/)
  assert.doesNotMatch(out.text, /正式同步将跳过此目标/)
})

test('B8S14 仪表盘未观察但已知冲突仍提示阻断', async () => {
  const e = mount('views/Dashboard.vue', dashboardRequest({
    state: 'data_unavailable', dns_complete: false, edgeone_complete: false,
    known_conflict: true, protected_cidrs: [],
  }))
  await e.mounted()
  await e.s.fetchStatus()
  const node = e.inspect().nodes.find(n => n.props?.['data-testid'] === 'preflight-hint')
  assert.ok(node)
  assert.equal(node.props.type, 'error')
  assert.match(e.inspect().text, /存在已查实地址重叠；正式同步保持保守阻断/)
})

test('B8S14 DryRun 复用执行单元并按物理目标统计新增和清理', () => {
  const e = mount('components/DryRunResults.vue')
  const targetKey = 'tc_cvm\u0000ap-guangzhou\u0000sg-a'
  const change = { protocol: 'TCP', port: '443', cidr: '198.51.100.0/24' }
  const result = { provider: 'tc_cvm(sg-a)', domains: [], edgeone_sites: [], execution_target_key: targetKey }
  const out = e.inspect({
    status: 'completed', warnings: [], error: '', preflight: preflight('single_source'),
    results: [
      { ...result, target_id: 1, edgeone_sites: ['zone-a'], to_add: [change, change], cleanup_candidates: [change, change] },
      { ...result, target_id: 2 },
    ],
    executionUnits: [unit({ target_key: targetKey, target_ids: [1, 2], planned_add: 1, cleanup_candidates: [change] })],
  })
  assert.equal(out.nodes.filter(n => n.props?.['data-testid'] === 'dryrun-resource').length, 1)
  assert.match(out.text, /腾讯云CVM · ap-guangzhou · sg-a/)
  assert.match(out.text, /目标记录 #1、#2/)
  assert.doesNotMatch(out.text, /查看共同执行单元|\u0000/)
  assert.doesNotMatch(out.text, /正式同步将跳过此目标/)
  for (const label of ['预计新增', '可能清理']) {
    const stat = out.nodes.find(n => n.props?.label === label)
    assert.equal(stat?.props.value, 1, label)
  }
})

test('B8S14 预检读库失败时两侧样本完整仍提示阻断', async () => {
  const blocked = preflight('data_unavailable', { error: '地址冲突记录读取失败' })
  const dry = mount('components/DryRunResults.vue').inspect({
    status: 'completed', results: [], warnings: [], preflight: blocked, executionUnits: [], error: '',
  })
  assert.match(dry.text, /本次预检阻断 DNS 与 EdgeOne.*全局预检未能完成/)
  assert.doesNotMatch(dry.text, /完整来源仍按自身安全门评估/)
  const dash = mount('views/Dashboard.vue', dashboardRequest(blocked))
  await dash.mounted()
  await dash.s.fetchStatus()
  assert.match(dash.inspect().text, /正式同步已阻断两侧/)
  assert.doesNotMatch(dash.inspect().text, /单侧继续/)
})

test('B8S14 单源运行仅提示历史冲突', async () => {
  const history = preflight('single_source', { known_conflict: true })
  const dash = mount('views/Dashboard.vue', dashboardRequest(history))
  await dash.mounted()
  await dash.s.fetchStatus()
  const node = dash.inspect().nodes.find(n => n.props?.['data-testid'] === 'preflight-hint')
  assert.equal(node?.props.type, 'info')
  assert.match(dash.inspect().text, /保留历史地址冲突记录.*重新双开后复查/)
  assert.doesNotMatch(dash.inspect().text, /正式同步.*阻断/)
})
