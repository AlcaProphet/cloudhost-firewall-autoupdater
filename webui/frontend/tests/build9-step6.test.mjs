// Build9 Step 6：执行真实 SFC 的请求、并发守卫、持久恢复与模板语义。
import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { deferred, mount } from './helpers/compiled-component.mjs'
const require = createRequire(new URL('../package.json', import.meta.url))
const { nextTick } = require('vue')
const turn = () => new Promise(resolve => setImmediate(resolve))
const target = (id = 1, resource_id = 'lh-a') => ({ id, cloud_type: 'tc_lighthouse', region: 'ap-test', resource_id })
const targets = [target(), target(2), target(3, 'lh-b'), { ...target(4), cloud_type: 'tc_cvm' }]
const cfg = (overrides = {}) => ({ ...target(), enabled: false, extra_ipv4_allow: 0, reserved_rules: 4, pending_review: false, pending_since: '', target_ids: [1, 2], ...overrides })
const site = { zone_id: 'zone-a', target_ids: [2], protocol: 'TCP', ports: '80,443', address_family: 'ipv4' }
const puts = e => e.calls.filter(([, opts]) => opts?.method === 'PUT')
const posts = e => e.calls.filter(([, opts]) => opts?.method === 'POST')
function editor(request = async url => url === '/api/edgeone/sites' ? { sites: [site] } : cfg()) {
  return mount('components/LighthouseCompressionEditor.vue', request, { props: { target: target() } })
}
function storage() {
  const data = new Map()
  return { getItem: key => data.get(key) || null, setItem: (key, value) => data.set(key, value) }
}
function preview(overrides = {}) {
  return { preview_id: 'preview-a', tag: 'edgeone', scope: 'selected', selected_target_ids: [1], all_read: false,
    expires_at: new Date(Date.now() + 600000).toISOString(), summary: { targets: 2, targets_read: 1, targets_unread: 1, deletable_rows: 1, skipped_rows: 1 }, warnings: ['部分目标未读'],
    targets: [{ target_ids: [1, 2], cloud_type: 'tc_lighthouse', region: 'ap-test', resource_id: 'lh-a', sites: [site], status: 'read', revision: '9', deletable_rows: 1, skipped_rows: 1, retained_rows: 4, dns_dependency: { status: 'confirmed', reason: '最后覆盖将被撤除' }, rows: [{ status: 'deletable', protocol: 'TCP', port: '80,443', source: '192.0.2.0/24', action: 'ACCEPT', description: '[edgeone]' }, { status: 'skipped', reason: '定位歧义', protocol: 'TCP', port: '80', source: '198.51.100.0/24' }] },
    { target_ids: [3], cloud_type: 'tc_lighthouse', region: 'ap-test', resource_id: 'lh-b', sites: [], status: 'unread', reason: '读取失败', revision: '', deletable_rows: 0, skipped_rows: 0, retained_rows: 0, dns_dependency: { status: 'unverified' }, rows: [] }], ...overrides }
}
const op = (overrides = {}) => ({ operation_id: 'op-a', preview_id: 'preview-a', tag: 'edgeone', status: 'queued', switch_action: 'unchanged', cleared: false, disable_edgeone: false, targets: [], ...overrides })
function cleanup(request, store = storage()) {
  return mount('components/EdgeOneCleanup.vue', request, { props: { targets, edgeEnabled: true }, storage: store })
}
test('B9S6 实例读取别名和全部站点；开启必须确认，取消零写入，显式 0 可保存', async () => {
  const e = editor(async (url, opts) => url === '/api/edgeone/sites' ? { sites: [site] } : cfg(opts?.method === 'PUT' ? { enabled: true, reserved_rules: 0 } : {}))
  await e.mounted()
  assert.equal(e.s.reservedRules.value, 4)
  assert.match(e.inspect().text, /此设置适用于目标记录 #1、#2/)
  assert.match(e.inspect().text, /常态上限为 96 条/)
  e.s.reservedRules.value = 0
  e.s.enabled.value = true
  e.s.requestSave()
  assert.equal(e.s.confirming.value, true)
  assert.equal(puts(e).length, 0)
  assert.match(e.inspect().text, /zone-a.*TCP \/ 80,443/)
  assert.match(e.inspect().text, /预留 0 条防火墙规则/)
  assert.match(e.inspect().text, /常态上限为 100 条/)
  assert.match(e.inspect().text, /可能绕过 EdgeOne/)
  e.s.confirming.value = false
  assert.equal(puts(e).length, 0)
  e.s.requestSave()
  await e.s.save()
  assert.deepEqual(JSON.parse(puts(e)[0][1].body), { enabled: true, reserved_rules: 0 })
  assert.equal(e.s.config.value.target_ids.join(','), '1,2')
})
test('B9S6 非法或缺失预留量不提交；读取失败不允许保存', async () => {
  const e = editor(); await e.mounted()
  for (const reserve of [null, -1, 1.5, 101]) { e.s.reservedRules.value = reserve; e.s.requestSave() }
  assert.equal(puts(e).length, 0)
  assert.match(e.s.error.value, /请输入 0～100 的整数/)
  const failed = editor(async () => { throw new Error('fixture') }); await failed.mounted(); failed.s.requestSave()
  assert.equal(puts(failed).length, 0)
})
test('B9S6 实例保存单在途、关闭后待复查可见；卸载后晚到不提示', async () => {
  const pending = deferred()
  const e = editor(async (url, opts) => opts?.method === 'PUT' ? pending.promise : url === '/api/edgeone/sites' ? { sites: [site] } : cfg({ enabled: true }))
  await e.mounted(); e.s.enabled.value = false
  const first = e.s.save(); await e.s.save()
  assert.equal(puts(e).length, 1)
  pending.resolve(cfg({ pending_review: true, pending_since: '2026-11-23' })); await first
  assert.match(e.inspect().text, /关闭后待复查/)
  assert.match(e.inspect().text, /云端旧放行可能仍有残留/)
  const late = deferred(), x = editor(() => late.promise), task = x.mounted(); x.unmount(); late.resolve(cfg()); await task
  assert.equal(x.s.config.value, null)
})
test('B9S6 新绑、改绑、多实例及别名即时提示；过时读取不能覆盖新选择', async () => {
  const old = deferred()
  const e = mount('components/LighthouseBindingHints.vue', async url => url.includes('/1/') ? old.promise : cfg({ resource_id: 'lh-b', target_ids: [3, 5], enabled: true, reserved_rules: 7 }), { props: { targets, targetIds: [1, 2, 3, 4] } })
  assert.equal(e.s.instances.value.length, 2)
  assert.match(e.inspect().text, /状态未知/)
  assert.match(e.inspect().text, /绕过 EdgeOne/)
  e.inspect({ targetIds: [3] }); await nextTick(); await turn()
  old.resolve(cfg()); await turn()
  assert.equal(e.s.states.value[1], undefined)
  assert.match(e.inspect().text, /已开启.*预留 7 条规则/)
  assert.match(e.inspect().text, /此设置适用于目标记录 #3、#5/)
  assert.doesNotMatch(e.inspect().text, /目标记录 #1/)
  assert.equal(puts(e).length, 0)
  assert.equal(posts(e).length, 0)
})
test('B9S6 已有绑定和编辑表单均接入提示；深链打开指定实例且不自动保存', async () => {
  const edge = mount('views/EdgeOne.vue', async url => url === '/api/targets' ? targets : url === '/api/edgeone/sites' ? { sites: [site] } : {})
  await edge.mounted(); edge.s.openEdit(site)
  assert.equal(edge.inspect().nodes.filter(n => n.type?.name === 'LighthouseBindingHints').length, 2)
  const e = mount('views/Targets.vue', async url => url === '/api/targets' ? targets : {}, { route: { query: { compression: '2' } } })
  await e.mounted()
  assert.equal(e.s.editingId.value, 2)
  assert.equal(e.inspect().nodes.find(n => n.type?.name === 'LighthouseCompressionEditor').props.target.id, 2)
  e.s.form.value.resource_id = 'different'
  assert.equal(e.inspect().nodes.some(n => n.type?.name === 'LighthouseCompressionEditor'), false)
  assert.equal(puts(e).length, 0)
})
const compression = (overrides = {}) => ({ applicable: true, enabled: true, assumed: false, pending_review: false, pending_known: true, mode: 'normal', s0_rows: 8, other_new_rows: 2, add_rows: 86, normal_cap: 96, reserved: 4, hard_cap: 100, normal_budget: 86, peak: 96, borrowed: 0, expected_cleanup: 0, expected_after: 96, risk_limit: 10, current_extra_ipv4: 0, extra_ipv4: 8, max_extra_run: 4, per_port: [{ Protocol: 'TCP', Port: '443', ExtraIPv4: 8, MaxExtraRun: 4, Ranges: ['192.0.2.4-192.0.2.7', '192.0.2.12-192.0.2.15'] }], rows: [], blockers: [], warnings: [], reserved_restored: null, residual_rows: 0, ...overrides })
const previewCompression = (overrides = {}) =>
  mount('components/CompressionPreview.vue', undefined, { props: { compression: compression(overrides), dataComplete: true } })
const alerts = view => view.nodes.filter(n => n.type?.name === 'NAlert').map(n => n.props.type)
const disclosure = view => view.nodes.find(n => n.props?.['data-testid'] === 'compression-risk-ranges')
const toggleRanges = (e, open) => disclosure(e.inspect()).props.onToggle({ currentTarget: { open } })
const listedRanges = view => view.nodes.filter(n => n.type === 'li').map(n => n.children)

test('B9S6 正常与关闭无试算时省略状态提示，保留压缩指标', () => {
  const e = previewCompression()
  const normal = e.inspect()
  assert.deepEqual(alerts(normal), [])
  assert.match(normal.text, /实例策略压缩：已开启/)
  assert.match(normal.text, /常态新增预算 86/)
  assert.match(normal.text, /预计清理后空位 4/)
  assert.doesNotMatch(normal.text, /有效规划|normal|S1\/S2/)
  const automatic = e.inspect({ compression: compression({ automatic_risk: true, reserved: 0, normal_cap: 100 }) }).text
  assert.match(automatic, /常态上限 100，预留 0 条/)
  assert.match(automatic, /本次额外放行 IPv4 8/)
  assert.doesNotMatch(automatic, /风险额度|峰值额外 IPv4/)
  const disabled = e.inspect({
    compression: compression({
      enabled: false, mode: 'disabled', pending_known: false,
      s0_rows: 1, other_new_rows: 0, add_rows: 0, normal_budget: 99, peak: 1, expected_after: 1,
    }),
  })
  assert.match(disabled.text, /实例策略压缩：已关闭/)
  assert.match(disabled.text, /待复查状态未知/)
  assert.match(disabled.text, /预计清理后空位 99/)
  assert.deepEqual(alerts(disabled), [])
  assert.doesNotMatch(disabled.text, /有效规划|disabled|常态新增预算/)
})
test('I11-05 假设开启、证据不足和真实阻断分别出现，原因只显示消息', () => {
  const e = previewCompression({ assumed: true, enabled: false, pending_review: true, risk_limit: 0 })
  const assumed = e.inspect()
  assert.match(assumed.text, /假设开启的试算/)
  assert.match(assumed.text, /常态新增预算 86/)
  assert.match(assumed.text, /风险额度 0/)
  assert.match(assumed.text, /关闭后待复查/)
  assert.deepEqual(alerts(assumed), ['info'])
  const unknown = e.inspect({
    dataComplete: false,
    compression: compression({
      mode: 'blocked', assumed: true, enabled: false, peak: null,
      blockers: [{ Code: 'risk_limit_exceeded', Message: '额外放行超过额度' }],
      warnings: [{ Code: 'fixture_warning', Message: '检查待更新版本' }],
    }),
  })
  assert.deepEqual(alerts(unknown), ['info', 'warning', 'error', 'error', 'warning'])
  assert.match(unknown.text, /本次试算数据不完整/)
  assert.match(unknown.text, /本次试算的压缩计划存在阻断/)
  assert.match(unknown.text, /实际占用 未知.*共存峰值 未知/)
  assert.doesNotMatch(unknown.text, /risk_limit_exceeded|fixture_warning|blocked/)
  assert.match(unknown.text, /额外放行超过额度.*检查待更新版本.*查看全部额外范围/)
  const unknownMode = e.inspect({ dataComplete: true, compression: compression({ mode: 'unknown' }) })
  assert.deepEqual(alerts(unknownMode), ['warning'])
  assert.match(unknownMode.text, /本次模拟数据不完整/)
  assert.doesNotMatch(unknownMode.text, /unknown/)
})
test('I11-05 借用展示名额和清理估计，仅清理时按实测占用和候选给提示', () => {
  const e = previewCompression({ mode: 'borrow', borrowed: 4, peak: 100, expected_cleanup: 4, expected_after: 96 })
  const borrow = e.inspect()
  assert.deepEqual(alerts(borrow), ['warning'])
  assert.match(borrow.text, /本次模拟预计借用 4 条预留规则名额，共存峰值 100\/100 条。预计清理 4 条后剩 96 条/)
  assert.doesNotMatch(borrow.text, /borrow/)
  const overCap = e.inspect({ compression: compression({ mode: 'cleanup_only', s0_rows: 97 }) })
  assert.deepEqual(alerts(overCap), ['warning'])
  assert.match(overCap.text, /仅考虑清理，暂无压缩新增.*当前 97 条，已超过常态上限 96 条/)
  assert.doesNotMatch(overCap.text, /cleanup_only|找到.*候选/)
  const underCap = e.inspect({ compression: compression({ mode: 'cleanup_only', s0_rows: 10, residual_rows: 2 }) })
  assert.match(underCap.text, /仅考虑清理.*找到 2 条残留候选/)
  assert.doesNotMatch(underCap.text, /超过常态上限/)
})
test('I11-04 每实例默认收起，展开保留端口顺序、范围顺序与跨端口重复', () => {
  const first = compression().per_port[0]
  const second = { ...first, Port: '8443', ExtraIPv4: 4, Ranges: [first.Ranges[0]] }
  const physicalRow = { protocol: 'TCP', port: '443,8443', cidr: '203.0.113.0/24' }
  const e = previewCompression({ per_port: [first, second], rows: [physicalRow], risk_limit: 0 })
  const other = previewCompression()
  const before = e.inspect()
  assert.equal(before.nodes.filter(n => n.type === 'details').length, 1)
  assert.match(before.text, /查看全部额外范围（2 个端口 \/ 3 条）/)
  assert.match(before.text, /本次额外放行 IPv4 8.*TCP \/ 443：.*额外 8，最大连续 4。.*共 2 条范围.*TCP \/ 8443：.*额外 4/)
  assert.doesNotMatch(before.text, /192\.0\.2\.|超过额度/)
  assert.deepEqual(alerts(before), [])
  assert.equal(before.nodes.some(n => n.type?.name === 'NDataTable'), false)
  assert.doesNotMatch(before.text, /203\.0\.113\.0\/24/)
  assert.equal(before.nodes.find(n => n.type?.name === 'RouterLink').props.to, '/edgeone')
  toggleRanges(e, true)
  assert.deepEqual(listedRanges(e.inspect()), [...first.Ranges, ...second.Ranges])
  assert.deepEqual(listedRanges(other.inspect()), [])
  toggleRanges(e, false)
  assert.equal(e.inspect().text, before.text)
  assert.deepEqual(e.calls, [])

  const adjacent = e.inspect({ compression: compression({
    extra_ipv4: 256, max_extra_run: 256, per_port: [
      { Protocol: 'TCP', Port: '80', ExtraIPv4: 128, MaxExtraRun: 128, Ranges: ['198.51.100.0-198.51.100.127'] },
      { Protocol: 'TCP', Port: '443', ExtraIPv4: 128, MaxExtraRun: 128, Ranges: ['198.51.100.128-198.51.100.255'] },
    ],
  }) })
  assert.match(adjacent.text, /本次额外放行 IPv4 256；最大连续额外地址数 256/)
  assert.match(adjacent.text, /TCP \/ 80：.*额外 128，最大连续 128.*TCP \/ 443：.*额外 128，最大连续 128/)
})
test('I11-04 大量范围按需渲染，单端口 20 条与 40 个端口共 480 条完整可查', () => {
  for (const [ports, rangesPerPort] of [[1, 20], [40, 12]]) {
    const per_port = Array.from({ length: ports }, (_, group) => ({
      Protocol: 'TCP', Port: String(10000 + group), ExtraIPv4: rangesPerPort, MaxExtraRun: 1,
      Ranges: Array.from({ length: rangesPerPort }, (_, n) => `198.51.${group}.${n * 2}-198.51.${group}.${n * 2}`),
    }))
    const e = previewCompression({ per_port, extra_ipv4: ports * rangesPerPort, max_extra_run: 1 })
    assert.ok(e.inspect().text.includes(`查看全部额外范围（${ports} 个端口 / ${ports * rangesPerPort} 条）`))
    assert.doesNotMatch(e.inspect().text, /198\.51\./)
    toggleRanges(e, true)
    assert.deepEqual(listedRanges(e.inspect()), per_port.flatMap(port => port.Ranges))
    toggleRanges(e, false)
    assert.doesNotMatch(e.inspect().text, /198\.51\./)
  }
})
test('I11-04 正确区分未知、确认零和部分范围缺失', () => {
  const e = previewCompression({ extra_ipv4: null, max_extra_run: null, per_port: [] })
  const unknown = e.inspect()
  assert.match(unknown.text, /本次额外放行 IPv4 未知.*范围明细未知/)
  assert.doesNotMatch(unknown.text, /无额外范围/)
  assert.equal(disclosure(unknown), undefined)
  const zero = e.inspect({ compression: compression({
    extra_ipv4: 0, max_extra_run: 0,
    per_port: [{ Protocol: 'TCP', Port: '80', ExtraIPv4: 0, MaxExtraRun: 0, Ranges: [] }],
  }) })
  assert.match(zero.text, /本次额外放行 IPv4 0.*无额外范围.*TCP \/ 80：\s*无额外地址/)
  assert.equal(disclosure(zero), undefined)
  const known = compression().per_port[0]
  for (const Ranges of [undefined, null, []]) {
    const missing = { ...known, Port: '80', Ranges }
    const partial = e.inspect({ compression: compression({ per_port: [missing, known] }) })
    assert.match(partial.text, /查看已知额外范围（1 个端口 \/ 2 条）.*TCP \/ 80：.*范围明细未知/)
    assert.doesNotMatch(partial.text, /查看全部额外范围|无额外地址/)
    const unavailable = e.inspect({ compression: compression({ per_port: [missing] }) })
    assert.match(unavailable.text, /范围明细未知/)
    assert.equal(disclosure(unavailable), undefined)
  }
  const noPorts = e.inspect({ compression: compression({ extra_ipv4: 0, per_port: [] }) })
  assert.match(noPorts.text, /无额外范围/)
  assert.equal(disclosure(noPorts), undefined)
})
test('B9S6 DryRun 物理执行单元接线保留压缩原 DTO', () => {
  const c = compression(), e = mount('components/DryRunResults.vue')
  const result = e.inspect({ status: 'completed', results: [], warnings: [], error: '', executionUnits: [{ target_key: 'lh', target_ids: [1, 2], provider: 'lh', sites: [], protected_cidrs: [], conflicts: [], cleanup_candidates: [], cleanup_deletable: [], cleanup_protected: [], compression: c, data_complete: false }] })
  assert.deepEqual(JSON.parse(JSON.stringify(result.nodes.find(n => n.type?.name === 'CompressionPreview').props.compression)), c)
  assert.match(result.text, /预计占用 未知/)
})
test('B9S6 清理空选择零请求、显式全部、物理别名合并且保留解绑目标', async () => {
  const e = cleanup(async () => preview())
  await e.s.buildPreview(); assert.equal(posts(e).length, 0)
  assert.equal(e.s.options.value.length, 3)
  assert.match(e.s.options.value[0].label, /#1.*#2/)
  e.s.all.value = true
  await e.s.buildPreview()
  assert.deepEqual(JSON.parse(posts(e)[0][1].body), { all: true })
  assert.equal(e.s.disable.value, false)
  const text = e.inspect().text
  for (const pattern of [/TAG \[edgeone\]/, /可删 1/, /跳过 1/, /未读 1/, /最后覆盖将被撤除/, /已解绑／无绑定/, /可能中断回源/, /影响全部站点/]) assert.match(text, pattern)
  const table = e.inspect().nodes.find(n => n.type?.name === 'NDataTable')
  assert.equal(table.props.data[1].reason, '定位歧义')
  assert.ok(table.props.columns.some(c => c.key === 'reason'))
  e.s.cancel(); await e.s.confirm()
  assert.equal(posts(e).length, 1)
})
test('I11-09 清理按云资源选取代表 ID，预览和结果保留各自返回的记录范围', async () => {
  const unlabeledTarget = { ...target(6, 'sg-shared'), cloud_type: 'tc_cvm' }
  const response = preview()
  const result = op({ status: 'completed', targets: [{ ...response.targets[0], confirmed_deleted: 1 }] })
  const e = cleanup(async url => url.endsWith('/preview') ? response : result)
  const options = () => e.inspect().nodes.find(node => node.type?.name === 'NSelect').props.options
  e.inspect({ targets: [target(), target(2), unlabeledTarget, { ...unlabeledTarget, id: 7, region: 'ap-other' }] })
  assert.deepEqual(Array.from(options(), ({ label, value }) => [label, value]), [
    ['腾讯云轻量云 · ap-test · lh-a（目标记录 #1、#2）', 1],
    ['腾讯云CVM · ap-test · sg-shared（目标记录 #6）', 6],
    ['腾讯云CVM · ap-other · sg-shared（目标记录 #7）', 7],
  ])
  e.s.selected.value = [1]
  await e.s.buildPreview()
  assert.deepEqual(JSON.parse(posts(e)[0][1].body), { target_ids: [1] })
  const afterRefresh = e.inspect({ targets: [target(10), target(11), unlabeledTarget] })
  assert.deepEqual(Array.from(options(), option => option.value), [10, 6])
  assert.match(afterRefresh.text, /目标记录 #1、#2；站点 zone-a/)
  assert.ok(afterRefresh.nodes.some(node => node.props?.title === '腾讯云轻量云 · ap-test · lh-a'))
  await e.s.confirm()
  assert.deepEqual(JSON.parse(posts(e)[1][1].body), { preview_id: 'preview-a', disable_edgeone: false })
  assert.match(e.inspect().text, /腾讯云轻量云 · ap-test · lh-a（目标记录 #1、#2）/)
})

test('I11-09 域名规则可区分同资源记录及跨地域资源，保存整数 ID 并回显导入后的编号', async () => {
  const first = { ...target(2, 'sg-shared'), cloud_type: 'tc_cvm' }
  const initial = [first, { ...first, id: 5 }, { ...first, id: 9, region: 'ap-other' }]
  const rule = { id: 1, host: 'example.test', protocol: 'TCP', ports: '443', action: 'ACCEPT', targets: [5, 12] }
  const e = mount('views/Rules.vue', async url => url === '/api/targets' ? initial : [rule])
  await e.mounted()
  e.s.openEdit(rule)
  const select = e.inspect().nodes.find(node => node.type?.name === 'NSelect' && node.props.placeholder === '留空 = 全部目标')
  assert.deepEqual(Array.from(select.props.options, ({ label, value }) => [label, value]), [
    ['腾讯云CVM · ap-test · sg-shared · 目标记录 #2', 2],
    ['腾讯云CVM · ap-test · sg-shared · 目标记录 #5', 5],
    ['腾讯云CVM · ap-other · sg-shared · 目标记录 #9', 9],
  ])
  const column = e.s.columns.find(column => column.key === 'targets')
  assert.equal(column.render(rule), '腾讯云CVM · ap-test · sg-shared · 目标记录 #5；目标记录 #12')
  assert.equal(column.render({ targets: [] }), '全部')
  select.props['onUpdate:value']([5, 9])
  await e.s.saveRule()
  assert.deepEqual(JSON.parse(puts(e)[0][1].body).targets, [5, 9])
  e.s.openDeleteConfirm(rule)
  assert.match(e.inspect().text, /适用目标：.*目标记录 #5；目标记录 #12/)

  const imported = mount('views/Rules.vue', async url => url === '/api/targets' ? [{ ...first, id: 17 }] : [{ ...rule, targets: [17] }])
  await imported.mounted()
  const importedColumn = imported.s.columns.find(column => column.key === 'targets')
  assert.match(importedColumn.render(imported.s.rules.value[0]), /目标记录 #17$/)
})

test('B9S6 预览重复点击单请求、未读不授权，过期需重新预览', async () => {
  const pending = deferred(), e = cleanup(() => pending.promise)
  e.s.selected.value = [1]
  const first = e.s.buildPreview(); await e.s.buildPreview()
  assert.equal(posts(e).length, 1)
  pending.resolve(preview({ preview_id: '' })); await first; await e.s.confirm()
  assert.equal(posts(e).length, 1)
  e.s.preview.value = preview({ expires_at: '2000-01-01T00:00:00Z' }); await e.s.confirm()
  assert.match(e.s.error.value, /预览已过期/)
  assert.equal(posts(e).length, 1)
})
test('B9S6 确认重复点击单请求，默认保持开关且只提交预览 ID 和明确布尔值', async () => {
  const pending = deferred(), e = cleanup(async url => url.endsWith('/preview') ? preview() : pending.promise)
  e.s.selected.value = [1]; await e.s.buildPreview()
  const first = e.s.confirm(), duplicate = e.s.confirm()
  assert.equal(posts(e).length, 2)
  assert.deepEqual(JSON.parse(posts(e)[1][1].body), { preview_id: 'preview-a', disable_edgeone: false })
  pending.resolve(op()); await Promise.all([first, duplicate])
  assert.equal(e.s.operation.value.operation_id, 'op-a')
  assert.equal(e.timers.size, 1)
  e.unmount(); assert.equal(e.timers.size, 0)
})
test('B9S6 网络中断用原预览和原关闭选项核对受理；刷新恢复进度只发 GET', async () => {
  const store = storage(); let attempt = 0
  const e = cleanup(async url => url.endsWith('/preview') ? preview() : ++attempt === 1 ? Promise.reject(new Error('disconnected')) : op(), store)
  e.s.selected.value = [1]; await e.s.buildPreview(); e.s.disable.value = true; await e.s.confirm()
  assert.match(e.s.error.value, /尚未确认/)
  assert.equal(e.s.pending.value.disable_edgeone, true)
  e.s.disable.value = false; await e.s.confirm()
  assert.deepEqual(JSON.parse(posts(e)[2][1].body), { preview_id: 'preview-a', disable_edgeone: true })
  e.unmount()
  const restored = cleanup(async () => op({ status: 'completed' }), store); await restored.mounted()
  assert.equal(posts(restored).length, 0)
  assert.equal(restored.calls[0][0], '/api/edgeone/firewall-cleanup/op-a')
  assert.equal(restored.timers.size, 0)
})
test('B9S6 中断且尚无操作 ID 时跨页面恢复只在显式核对后提交原授权', async () => {
  const store = storage(), e = cleanup(async url => url.endsWith('/preview') ? preview() : Promise.reject(new Error('lost')), store)
  e.s.selected.value = [1]; await e.s.buildPreview(); await e.s.confirm(); e.unmount()
  const restored = cleanup(async () => op(), store); await restored.mounted()
  assert.equal(posts(restored).length, 0)
  await restored.s.buildPreview(); assert.equal(posts(restored).length, 0)
  await restored.s.confirm(); assert.equal(posts(restored).length, 1)
})
test('B9S6 独立目标部分成功与未知计数可见；completed 不冒充清空', async () => {
  const result = op({ status: 'completed', targets: [{ ...target(), target_ids: [1, 2], confirmed_deleted: 2, absent_rows: 3, remaining_rows: 1, readback_verified: true, outcome_unknown: false, status: 'partial' }, { ...target(3), target_ids: [3], confirmed_deleted: 0, absent_rows: null, remaining_rows: null, readback_verified: false, outcome_unknown: true, status: 'unknown' }] })
  const e = cleanup(async url => url.endsWith('/preview') ? preview() : result)
  e.s.selected.value = [1]; await e.s.buildPreview(); await e.s.confirm()
  const text = e.inspect().text
  assert.match(text, /云确认删除 2；回读已不存在 3；当前 TAG 残留 1/)
  assert.match(text, /回读已不存在 未知；当前 TAG 残留 未知/)
  assert.match(text, /提交结果未知/)
  assert.match(text, /尚未证明已清空/)
  e.s.operation.value = { ...result, cleared: true }
  assert.match(e.inspect().text, /已清空：所有所选目标均可信回读/)
})
test('B9S6 进度读取断开后继续回读；离页旧响应不更新 UI', async () => {
  let reads = 0
  const e = cleanup(async url => url.endsWith('/preview') ? preview() : url.endsWith('/op-a') ? ++reads === 1 ? Promise.reject(new Error('lost')) : op({ status: 'completed' }) : op())
  e.s.selected.value = [1]; await e.s.buildPreview(); await e.s.confirm(); await e.runTimers()
  assert.match(e.s.error.value, /进度读取失败/)
  await e.runTimers(); assert.equal(e.s.operation.value.status, 'completed'); assert.equal(e.timers.size, 0)
  const late = deferred(), x = cleanup(() => late.promise); x.s.operation.value = op()
  const read = x.s.readResult(); x.unmount(); late.resolve(op({ cleared: true })); await read
  assert.equal(x.s.operation.value.cleared, false)
})
test('B9S6 v5 服务端预览列出开启实例和预留量，原文件未经改写才确认导入', async () => {
  const file = new File(['{"version":5,"original":"bytes"}'], 'v5.json')
  const e = mount('views/Settings.vue', async url => url.endsWith('/preview') ? { version: 5, compression_enabled_count: 1, lighthouse_compression: [{ ...cfg({ enabled: true, reserved_rules: 0 }), target_count: 2 }] } : {})
  await e.s.importConfig({ target: { files: [file], value: 'x' } })
  assert.equal(posts(e).length, 1)
  assert.equal(posts(e)[0][0], '/api/config/import/preview')
  assert.equal(posts(e)[0][1].body, file)
  assert.match(e.inspect().text, /显式开启 1 个物理实例/)
  assert.match(e.inspect().text, /lh-a：\s*预留 0 条防火墙规则/)
  await e.s.confirmImport()
  assert.equal(posts(e)[1][0], '/api/config/import')
  assert.equal(posts(e)[1][1].body, file)
})
test('B9S6 导入预览失败或尚在途不得导入、替换文件；取消零导入', async () => {
  const pending = deferred(), file = new File(['{"version":4}'], 'old.json')
  const e = mount('views/Settings.vue', () => pending.promise)
  const first = e.s.importConfig({ target: { files: [file], value: '' } })
  await turn(); await e.s.confirmImport(); assert.equal(posts(e).length, 1)
  await e.s.importConfig({ target: { files: [file], value: '' } }); assert.equal(posts(e).length, 1)
  pending.reject(new Error('strict preview rejection')); await first
  assert.equal(e.s.showImportConfirm.value, false)
  assert.equal(e.s.pendingImport.value, null)
  assert.match(e.messages[0].text, /导入预览失败/)
  const old = mount('views/Settings.vue', async () => ({ version: 4, compression_enabled_count: 0, lighthouse_compression: [] }))
  await old.s.importConfig({ target: { files: [file], value: '' } })
  assert.match(old.inspect().text, /旧版包默认关闭/)
  old.s.cancelImport(); await old.s.confirmImport(); assert.equal(posts(old).length, 1)
})
test('B9S6 预览配置失效 409 与引擎 503 明确拒绝可重新预览', async () => {
  for (const status of [409, 503]) {
    let e
    e = cleanup(async url => {
      if (url.endsWith('/preview')) return preview()
      throw new e.RequestError(status, 'rejected')
    })
    e.s.selected.value = [1]; await e.s.buildPreview(); await e.s.confirm()
    assert.equal(e.s.pending.value, null)
    assert.equal(e.s.show.value, false)
    assert.match(e.s.error.value, /重新预览/)
    await e.s.buildPreview(); assert.equal(posts(e).length, 3)
  }
})
test('B9S6 受理后 503 携带操作 ID 时只读回查；重启 404 后须新预览', async () => {
  let e
  e = cleanup(async url => {
    if (url.endsWith('/preview')) return preview()
    if (url.endsWith('/op-rejected')) return op({ operation_id: 'op-rejected', status: 'rejected', reason_code: 'engine_unavailable' })
    const error = new e.RequestError(503, 'queue rejected'); error.operationId = 'op-rejected'; throw error
  })
  e.s.selected.value = [1]; await e.s.buildPreview(); await e.s.confirm()
  assert.equal(e.s.operation.value.status, 'rejected')
  assert.equal(posts(e).length, 2)
  assert.equal(e.s.pending.value, null)
  let missing
  missing = cleanup(async () => { throw new missing.RequestError(404, 'not found') })
  missing.s.operation.value = op(); await missing.s.readResult()
  assert.equal(missing.s.operation.value.status, 'unavailable')
  assert.equal(missing.s.running.value, false)
  assert.equal(missing.timers.size, 0)
  assert.match(missing.s.error.value, /重新预览核对云端现状/)
})
test('B9S6 资源表单在实例设置保存时拒绝修改、删除与切换', async () => {
  const e = mount('views/Targets.vue', async () => targets)
  e.s.targets.value = targets; e.s.openEdit(target())
  e.s.compressionSaving.value = true
  e.s.openAdd(); e.s.openEdit(target(3, 'lh-b')); e.s.openDeleteConfirm(target()); await e.s.saveTarget(); await e.s.testConnection()
  assert.equal(e.s.editingId.value, 1)
  assert.equal(e.calls.length, 0)
  assert.equal(e.s.deletePhase.value, 'idle')
})
