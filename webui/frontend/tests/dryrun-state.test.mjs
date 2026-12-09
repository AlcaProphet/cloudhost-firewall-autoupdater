// 编译真实页面与结果模板，执行真实请求封装；隔离源码用于行为负向控制。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { Script } from 'node:vm'
import assert from 'node:assert/strict'
import nativeTest from 'node:test'
const test = (name, fn) => nativeTest(name, { timeout: 3000 }, fn)
const root = process.env.FWALIZER_I812_SOURCE_ROOT || fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(`${root}/package.json`)
const vue = require('vue'), ts = require('typescript')
const { parse, compileScript, compileTemplate } = require('@vue/compiler-sfc')
const read = path => readFileSync(`${root}/src/${path}`, 'utf8')
function deferred() {
  let resolve, reject
  const promise = new Promise((r, j) => { resolve = r; reject = j })
  return { promise, resolve, reject }
}
function mount() {
  let now = 1000, active, calls = 0, state
  const messages = []
  const scrolls = []
  const document = {
    getElementById: id => ({ scrollIntoView: options => scrolls.push({ id, block: options.block }) }),
  }
  class ClockDate extends Date { constructor(...args) { super(...(args.length ? args : [now])) } }
  function evaluate(source, dependencies) {
    const module = { exports: {} }
    const js = ts.transpileModule(source, { reportDiagnostics: true, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
    assert.equal((js.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error).length, 0)
    new Script(js.outputText).runInNewContext({ module, exports: module.exports, require: dependencies, Error, Date: ClockDate, AbortController, document, setTimeout, clearTimeout,
      fetch: (url, options) => {
        assert.equal(url, '/api/sync/dryrun'); assert.equal(options.method, 'POST')
        assert.equal(options.body, undefined)
        calls++; return active.promise
      } })
    return module.exports
  }
  const api = evaluate(read('api.ts'), name => { throw new Error(name) })
  const hook = evaluate(read('composables/useDryRun.ts'), name => {
    if (name === 'vue') return { ...vue, onUnmounted() {} }
    if (name === '../api') return api
    throw new Error(name)
  }).useDryRun
  const components = Object.fromEntries(['NButton','NSpace','NCard','NDataTable','NAlert','NStatistic','NGrid','NGi','NTag'].map(name => [name, { name }]))
  function dependencies(name) {
    if (name === 'vue') return { ...vue, onUnmounted() {} }
    if (name.endsWith('.vue')) return { __esModule: true, default: { name: name.split('/').pop().replace('.vue', '') } }
    if (name === 'naive-ui') return { ...components, useMessage: () => Object.fromEntries(['info','success','error'].map(kind => [kind, text => messages.push({ kind, text })])) }
    if (name.endsWith('/useDryRun')) return { useDryRun: () => state = hook() }
    if (name.endsWith('/constants')) return { cloudLabelMap: { tc_cvm: '腾讯云 CVM' } }
    if (name.endsWith('/DryRunResults.vue')) return { __esModule: true, default: { name: 'DryRunResults' } }
    throw new Error(name)
  }
  function compile(path) {
    const { descriptor } = parse(read(path))
    const script = compileScript(descriptor, { id: 'i812' })
    const template = compileTemplate({ source: descriptor.template.content, filename: path, id: 'i812', compilerOptions: { bindingMetadata: script.bindings } })
    assert.deepEqual(template.errors, [])
    return { setup: evaluate(script.content, dependencies).default.setup, render: evaluate(template.code, dependencies).render }
  }
  const component = compile('components/DryRunResults.vue'), page = compile('views/RunTest.vue')
  const setup = page.setup({}, { expose() {} })
  function inspect() {
    const texts = [], alerts = [], kinds = [], statistics = [], tables = [], buttons = []
    const emptySections = new Map()
    function visit(node) {
      if (typeof node === 'string') texts.push(node)
      else if (Array.isArray(node)) node.forEach(visit)
      else if (node) {
        const kind = node.type?.name
        if (kind === 'DryRunResults') {
          // 复现 Vue 在组件边界进行的 kebab-case 属性归一。
          const props = Object.fromEntries(Object.entries(node.props).map(([key, value]) => [key.replace(/-([a-z])/g, (_, c) => c.toUpperCase()), value]))
          const child = component.setup(props, { expose() {} })
          visit(component.render({}, [], props, vue.proxyRefs(child), {}, {})); return
        }
        if (kind) kinds.push(kind)
        if (kind === 'NAlert') alerts.push(node.props?.type)
        if (kind === 'NStatistic') statistics.push(node.props)
        if (kind === 'NDataTable') tables.push(node.props?.data)
        if (kind === 'NButton') buttons.push(node)
        const testId = node.props?.['data-testid']
        if (testId?.startsWith('dryrun-empty-')) emptySections.set(testId.slice('dryrun-empty-'.length), node.children)
        if (node.children && typeof node.children === 'object' && !Array.isArray(node.children)) {
          for (const [key, slot] of Object.entries(node.children)) if (key !== '_' && typeof slot === 'function') visit(slot())
        } else visit(node.children)
      }
    }
    visit(page.render({}, [], {}, vue.proxyRefs(setup), {}, {}))
    return { text: texts.join(' '), alerts, kinds, statistics, tables, buttons, emptySections }
  }
  function start() { active = deferred(); return setup.runDryRun() }
  function respond(body, status = 200) { now += 1000; active.resolve({ ok: status >= 200 && status < 300, status, json: async () => body }) }
  function reject(error) { now += 1000; active.reject(error) }
  return { state, messages, scrolls, inspect, start, click: () => setup.runDryRun(), respond, reject, calls: () => calls, now: () => now }
}
const empty = { results: [], warnings: [] }
const target = extra => ({ target_id: 7, execution_target_key: 'fixture', provider: 'tc_cvm(sg-fixture)', domains: ['probe.invalid'], edgeone_sites: [], desired: [], satisfied_by_owned: [], satisfied_by_external: [], to_add: [], cleanup_candidates: [], cleanup_deferred: [], dns_errors: [], unsupported: [], conflicts: [], coverage_ready: false, error: '', ...extra })
function noPreview(output) {
  assert.equal(output.kinds.includes('NGrid'), false, '未取得本次结果不能显示统计')
  assert.equal(output.kinds.includes('NCard'), false, '未取得本次结果不能显示目标卡片')
  assert.equal(output.alerts.includes('success'), false)
  assert.equal(output.emptySections.size, 0)
  assert.doesNotMatch(output.text, /无待变更规则/)
}
test('首次未执行；首次等待隐藏预览；重复点击仅一个 POST', async () => {
  const e = mount()
  assert.equal(e.state.status.value, 'idle'); assert.equal(e.state.lastFinishedAt.value, null)
  assert.match(e.inspect().text, /尚未执行/)
  const first = e.start()
  assert.equal(e.state.status.value, 'running'); assert.equal(e.state.loading.value, true)
  assert.match(e.inspect().text, /正在执行/); noPreview(e.inspect())
  const duplicate = e.click()
  assert.equal(e.calls(), 1); assert.equal(e.messages.length, 0)
  await duplicate
  e.respond(empty); await first
  assert.equal(e.state.loading.value, false); assert.equal(e.messages.length, 1)
})
for (const [name, status, reason] of [['409',409,'已有模拟测试正在执行'], ['500',500,'模拟测试失败'], ['503',503,'同步引擎未启动'], ['网络错误',0,'网络连接断开']]) {
  for (const hadSuccess of [false, true]) {
    test(`${hadSuccess ? '曾成功' : '首次'}→${name}：持久失败、无成功/历史预览；重试恢复`, async () => {
      const e = mount()
      if (hadSuccess) { const p = e.start(); e.respond({ results: [target({ to_add: [{ protocol: 'TCP', port: '443', cidr: '192.0.2.1/32' }] })], warnings: ['旧提示'] }); await p }
      const previous = e.state.lastFinishedAt.value, p = e.start()
      assert.equal(e.state.results.value.length, 0); assert.equal(e.state.warnings.value.length, 0)
      assert.equal(e.state.error.value, '')
      assert.match(e.inspect().text, /正在执行/); noPreview(e.inspect())
      if (status) e.respond({ error: reason }, status); else e.reject(new Error(reason))
      await p
      assert.equal(e.state.status.value, 'failed'); assert.equal(e.state.loading.value, false)
      assert.equal(e.state.lastFinishedAt.value.getTime(), e.now())
      if (previous) assert(e.state.lastFinishedAt.value.getTime() > previous.getTime())
      assert.match(e.inspect().text, /本次模拟测试请求失败/); assert(e.inspect().text.includes(reason))
      assert.doesNotMatch(e.inspect().text, /尚未执行|旧提示/); noPreview(e.inspect())
      assert.equal(e.messages.at(-1).kind, 'error')
      e.messages.length = 0
      assert(e.inspect().text.includes(reason), '通知消失后仍保留原因')
      const retry = e.start(); assert.equal(e.state.error.value, '')
      e.respond({ results: [target({ coverage_ready: true })], warnings: [] }); await retry
      assert.equal(e.state.status.value, 'completed'); assert.equal(e.state.loading.value, false)
      assert.equal(e.inspect().kinds.includes('NCard'), true)
      assert.equal(e.inspect().alerts.includes('error'), false); assert.equal(e.messages.at(-1).kind, 'info')
    })
  }
}
for (const [name, warnings] of [['零目标',['暂无云资源目标，请先在云资源管理页配置']], ['运行时未就绪',['运行时状态尚未就绪']], ['零结果无提示',[]]]) {
  test(`${name}：中性空结果保留原始 warning，不推导无变更`, async () => {
    const e = mount(), p = e.start(); e.respond({ results: [], warnings }); await p
    const out = e.inspect()
    assert.equal(e.state.status.value, 'completed'); assert.match(out.text, /本次未返回目标预览/)
    for (const warning of warnings) assert(out.text.includes(warning))
    assert.equal(out.alerts.includes('success'), false); assert.doesNotMatch(out.text, /无待变更规则/)
    assert.equal(e.messages.at(-1).kind, 'info'); assert.match(out.text, /最近请求结束/)
  })
}
test('无适用规则保留跳过卡片，不显示空规划表格', async () => {
  const e = mount(), p = e.start(); e.respond({ results: [target({ domains: [] })], warnings: ['暂无域名规则'] }); await p
  const out = e.inspect()
  assert.match(out.text, /无适用规则/); assert.match(out.text, /正式同步将跳过此目标/)
  assert.equal(out.kinds.filter(k => k === 'NCard').length, 1); assert.equal(out.tables.length, 0)
  assert.equal(out.emptySections.size, 0)
  assert.doesNotMatch(out.text, /本次未返回目标预览/)
})
test('HTTP 200 的目标错误/DNS/限制/冲突独立展示；通知不冒充所有目标正常', async () => {
  const e = mount(), p = e.start()
  e.respond({ results: [target({ error: '云快照读取失败', dns_errors: [{ message: 'DNS 解析失败详情' }], unsupported: [{ message: '平台无法实施详情' }], conflicts: [{ message: '规则冲突详情' }], cleanup_deferred: [{ message: '清理延后详情' }] })], warnings: ['响应提示'] }); await p
  const out = e.inspect(); assert.equal(e.state.status.value, 'completed')
  for (const text of ['云快照读取失败','DNS 解析失败详情','平台无法实施详情','规则冲突详情','清理延后详情','响应提示']) assert(out.text.includes(text))
  assert(out.alerts.includes('error')); assert.equal(e.messages.at(-1).kind, 'info')
  assert.equal(e.messages.some(m => m.kind === 'success'), false)
})
test('正常目标保留待新增明细/统计；真实零变更仍显示目标卡片', async () => {
  const e = mount(), p = e.start()
  e.respond({ results: [target({ to_add: [{ protocol: 'TCP', port: '443', cidr: '192.0.2.1/32' }] })], warnings: [] }); await p
  assert.equal(e.inspect().statistics.find(s => s.label === '待新增').value, 1)
  assert.equal(e.inspect().tables.some(rows => rows.some(row => row.cidr === '192.0.2.1/32')), true)
  const retry = e.start(); e.respond({ results: [target({ coverage_ready: true })], warnings: [] }); await retry
  assert.equal(e.inspect().statistics.find(s => s.label === '待新增').value, 0)
  assert.equal(e.inspect().kinds.includes('NCard'), true); assert.equal(e.inspect().alerts.includes('success'), false)
})

const assumedWarning = 'EdgeOne 当前关闭，本次按启用模拟'
const assumedSimulation = {
  mode: 'assumed_edgeone', actual_edgeone_enabled: false, assumed_edgeone_enabled: true,
  dns_source: 'current', reason: 'configured_edgeone_binding', configured_sites: 1, valid_bindings: 1,
}
const site = extra => ({
  zone_id: 'zone-a', target_ids: [7], current_version: 'v1', pending_version: '',
  data_complete: true, reasons: [], protected_cidrs: [],
  observed_at: '2026-12-08T08:00:00Z', data_source: 'cache', reused: true, ...extra,
})
const executionUnit = extra => ({
  target_key: 'fixture', target_ids: [7], provider: 'tc_cvm(sg-fixture)', sites: [site()],
  rules_read: 4, current_rule_count: 4, planned_add: 0, transition_peak: 4,
  limit: 100, limit_source: 'cvm_ingress_100', coverage_ready: true, data_complete: true,
  cleanup_candidates: [], cleanup_deletable: [], cleanup_protected: [], conflicts: [], error: '', ...extra,
})

const ruleKey = { family: 'ipv4', cidr: '192.0.2.1/32', protocol: 'TCP', port: '443', action: 'ACCEPT' }
const desiredRule = { key: ruleKey, domains: ['probe.invalid'], implementable: true }
const ownedMatch = { key: ruleKey, description: '[auto-ddns]' }
const externalMatch = { key: ruleKey, description: '手工规则' }
const ruleChange = { protocol: 'TCP', port: '443', action: 'ACCEPT', cidr: ruleKey.cidr, desc: '[auto-ddns]' }

async function showRuleDetails(results, executionUnits = [executionUnit({ sites: [] })], extra = {}) {
  const e = mount()
  const pending = e.start()
  e.respond({ results, warnings: [], execution_units: executionUnits, ...extra })
  await pending
  return { ...e.inspect(), scrolls: e.scrolls }
}

test('I11-07 全空且云快照失败，五个区块保留标题和对应原因', async () => {
  const out = await showRuleDetails([target({ error: '云端拒绝读取' })], [
    executionUnit({ sites: [], data_complete: false, error: '云快照读取失败' }),
  ])
  assert.equal(out.tables.length, 0)
  assert.deepEqual([...out.emptySections.keys()], ['desired', 'owned', 'external', 'to-add', 'cleanup'])
  for (const text of out.emptySections.values()) assert.match(text, /云快照读取失败/)
  for (const title of ['所需功能', '已由 TAG 规则满足', '已由外部规则满足', '待新增', '清理候选']) {
    assert.ok(out.text.includes(title))
  }
  assert.match(out.text, /云端拒绝读取/)
  assert.doesNotMatch(out.text, /无需新增|无变更/)
})

test('I11-07 只渲染有数据的规则表，完整覆盖时显示无需新增', async () => {
  const covered = target({ desired: [desiredRule], satisfied_by_owned: [ownedMatch], coverage_ready: true })
  const partial = await showRuleDetails([covered])
  assert.equal(partial.tables.length, 2)
  assert.deepEqual([...partial.emptySections.keys()], ['external', 'to-add', 'cleanup'])
  assert.match(partial.emptySections.get('external'), /未发现外部规则精确匹配本次所需功能/)
  assert.match(partial.emptySections.get('to-add'), /无需新增.*已覆盖/)
  assert.match(partial.emptySections.get('cleanup'), /本次快照未发现清理候选/)
  assert.doesNotMatch(partial.text, /无变更/)

  const full = await showRuleDetails([{
    ...covered,
    satisfied_by_external: [externalMatch],
    to_add: [ruleChange],
    cleanup_candidates: [ruleChange],
  }])
  assert.equal(full.tables.length, 5)
  assert.equal(full.emptySections.size, 0)
  assert(full.tables.every(rows => rows[0]?.cidr === ruleKey.cidr))
})

test('I11-07 DNS 和 EdgeOne 缺证时保留具体原因与已知行', async () => {
  const dns = target({
    dns_errors: [{ code: 'dns_failed', message: 'DNS 解析失败详情' }],
    cleanup_deferred: [{ code: 'dns_failed', message: 'DNS 清理延后详情' }],
  })
  const emptyDNS = await showRuleDetails([dns], [executionUnit({ sites: [], data_complete: false })])
  assert.equal(emptyDNS.tables.length, 0)
  for (const text of emptyDNS.emptySections.values()) assert.match(text, /DNS 数据不完整/)
  assert.match(emptyDNS.text, /DNS 解析失败详情/)
  assert.match(emptyDNS.text, /DNS 清理延后详情/)
  assert.doesNotMatch(emptyDNS.text, /无需新增|未发现清理候选/)

  const partialDNS = await showRuleDetails([{ ...dns, desired: [desiredRule] }], [
    executionUnit({ sites: [], data_complete: false, planned_add: 1 }),
  ])
  assert.equal(partialDNS.tables.length, 1)
  assert.match(partialDNS.emptySections.get('external'), /未发现外部规则精确匹配.*DNS 数据不完整/)
  assert.match(partialDNS.emptySections.get('to-add'), /预计新增 1 条（仅供参考）/)

  const unavailableSite = site({ data_complete: false, reasons: ['snapshot_unavailable'], error: 'TEO 查询失败' })
  const edgeone = await showRuleDetails([
    target({ domains: [], edgeone_sites: [unavailableSite.zone_id] }),
  ], [executionUnit({ sites: [unavailableSite], data_complete: false })])
  assert.equal(edgeone.tables.length, 0)
  for (const text of edgeone.emptySections.values()) assert.match(text, /EdgeOne 站点数据不完整/)
  assert.match(edgeone.text, /TEO 查询失败/)
})

test('I11-07 清理候选和新增指向物理执行单元，共享目标可跳转', async () => {
  const out = await showRuleDetails([
    target({ edgeone_sites: ['zone-a'] }),
    target({ target_id: 8, domains: [] }),
  ], [executionUnit({ target_ids: [7, 8], planned_add: 1, cleanup_candidates: [ruleChange], cleanup_protected: [ruleChange] })])
  assert.equal(out.tables.length, 0)
  assert.equal(out.emptySections.size, 5)
  assert.match(out.emptySections.get('to-add'), /物理目标预计新增 1 条.*执行单元/)
  assert.match(out.emptySections.get('cleanup'), /物理目标有 1 条清理候选.*执行单元/)
  assert.match(out.text, /受过渡保护\s+1/)
  assert.match(out.text, /共用物理目标/)
  const shared = out.buttons.find(button => button.children?.default?.().some(node => node.children === '查看共同执行单元'))
  assert.ok(shared)
  shared.props.onClick()
  assert.deepEqual(out.scrolls, [{ id: 'dryrun-unit-7', block: 'start' }])
})

test('I11-07 缺少执行单元、规则冲突或真实规划受阻时不宣布无需新增', async () => {
  const covered = target({ desired: [desiredRule], satisfied_by_owned: [ownedMatch], coverage_ready: true })
  const useUnit = extra => [executionUnit({ sites: [], ...extra })]
  const blocked = { applicable: true, assumed: false, mode: 'blocked', blockers: [{ Message: '压缩受阻' }] }
  const conflict = { code: 'conflict', message: '存在规则冲突' }
  const unsupported = { code: 'unsupported', message: '平台无法实施' }
  const scenarios = [
    { units: useUnit({ target_key: 'unrelated' }), hint: /执行单元数据不足/ },
    { units: useUnit({ coverage_ready: false }), hint: /缺少完整的覆盖证据/ },
    { units: useUnit({ conflicts: [conflict] }), hint: /存在规则冲突/ },
    { units: useUnit(), result: { unsupported: [unsupported] }, hint: /平台无法实施/ },
    { units: useUnit({ compression: blocked }), hint: /阻断或容量提示/ },
    { units: useUnit({ limit_exceeded: true }), hint: /阻断或容量提示/ },
    {
      units: useUnit(),
      response: { preflight: { state: 'overlap', protected_cidrs: [] } },
      hint: /阻断或容量提示/,
    },
  ]
  for (const { units, result, response, hint } of scenarios) {
    const out = await showRuleDetails([{ ...covered, ...result }], units, response)
    assert.match(out.emptySections.get('to-add'), hint)
    assert.doesNotMatch(out.text, /无需新增|无变更/)
  }

  const assumed = await showRuleDetails([covered], useUnit({ compression: { ...blocked, assumed: true } }))
  assert.match(assumed.emptySections.get('to-add'), /无需新增/)
})

test('I11-07 清理延后原因单独保留，资料不足时不宣布零候选', async () => {
  const result = target({ cleanup_deferred: [{ message: '自定义保护原因' }] })
  const observed = await showRuleDetails([result])
  assert.match(observed.emptySections.get('cleanup'), /未发现 TAG 清理候选.*清理延后原因/)
  assert.match(observed.text, /自定义保护原因/)

  const incomplete = await showRuleDetails([result], [executionUnit({ data_complete: false })])
  assert.match(incomplete.emptySections.get('cleanup'), /无法确认是否有清理候选/)
  assert.match(incomplete.text, /自定义保护原因/)
})

test('假设启用显示只读口径、缓存观测时间和真实零新增；重跑清除旧标识', async () => {
  const e = mount(), p = e.start()
  e.respond({
    results: [target({ domains: [], edgeone_sites: ['zone-a'] })], warnings: [assumedWarning],
    simulation: assumedSimulation, execution_units: [executionUnit()],
  })
  await p
  const out = e.inspect()
  for (const text of [assumedWarning, 'DNS 沿用当前设置', '不会修改实际开关', 'zone-a', '正式缓存', '观测于', '数据完整']) {
    assert(out.text.includes(text), out.text)
  }
  assert.equal(out.statistics.find(s => s.label === '待新增').value, 0)
  assert.doesNotMatch(out.text, /数据不足|无适用规则/)
  const retry = e.start()
  assert.equal(e.state.simulation.value, null)
  assert.doesNotMatch(e.inspect().text, /实际开关保持|本次按启用模拟/)
  e.respond(empty); await retry
  assert.doesNotMatch(e.inspect().text, /本次按启用模拟/)
})

test('假设启用的双源重叠标记预检阻断，同时保留规划新增和清理候选', async () => {
  const e = mount(), p = e.start()
  const rule = { protocol: 'TCP', port: '443', cidr: '198.51.100.0/24' }
  e.respond({
    results: [target({ edgeone_sites: ['zone-a'], to_add: [rule] })], warnings: [assumedWarning],
    simulation: assumedSimulation,
    execution_units: [executionUnit({ planned_add: 2, transition_peak: 6, cleanup_candidates: [rule], cleanup_deletable: [rule] })],
    preflight: {
      state: 'overlap', dns_complete: true, edgeone_complete: true, known_conflict: true, protected_cidrs: [], error: '',
      conflict: { dns_name: 'probe.invalid', dns_address: '203.0.113.10', edgeone_prefix: '203.0.113.0/24', zone_id: 'zone-a' },
    },
  })
  await p
  const out = e.inspect()
  assert.match(out.text, /本次预检阻断 DNS 与 EdgeOne.*203\.0\.113\.10.*以下规划明细仅供参考/)
  assert.equal(out.statistics.find(s => s.label === '待新增').value, 2)
  assert.equal(out.statistics.find(s => s.label === '清理候选').value, 1)
  assert.match(out.text, /满足安全门后可清理\s+1/)
  assert(out.tables.some(rows => rows.some(row => row.cidr === rule.cidr)))
})

test('假设启用但站点查询失败显示数据不足和原因，零新增显示未知', async () => {
  const e = mount(), p = e.start()
  e.respond({
    results: [target({ domains: [], edgeone_sites: ['zone-a'] })], warnings: [assumedWarning],
    simulation: assumedSimulation, execution_units: [executionUnit({
      data_complete: false,
      sites: [site({
        observed_at: null, data_source: 'query', reused: false,
        data_complete: false, reasons: ['snapshot_unavailable'], error: 'TEO 查询失败',
      })],
    })],
  })
  await p
  const out = e.inspect()
  assert.match(out.text, /目标数据不足/)
  assert.match(out.text, /无法读取回源网段.*本次查询.*TEO 查询失败/)
  assert.doesNotMatch(out.text, /观测于|无适用规则/)
  assert.equal(out.statistics.find(s => s.label === '待新增').value, '未知')
})

test('有站点但无有效绑定，与无站点的目标空态区分', async () => {
  const e = mount(), p = e.start()
  e.respond({
    results: [target({ domains: [] })],
    warnings: ['已配置 1 个 EdgeOne 站点，但没有有效绑定，本次未模拟 EdgeOne'],
    simulation: {
      ...assumedSimulation, mode: 'skipped_no_valid_binding', assumed_edgeone_enabled: false,
      reason: 'no_valid_edgeone_binding', valid_bindings: 0,
    },
  })
  await p
  const out = e.inspect()
  assert.match(out.text, /没有有效绑定.*本次未模拟 EdgeOne/)
  assert.match(out.text, /此目标未参与本次模拟/)
  assert.doesNotMatch(out.text, /无适用规则|正式同步将跳过/)
  assert.equal(out.tables.length, 0)
})

for (const reason of [null, new Error('')]) {
  test(`非标准失败 ${reason === null ? 'null' : '空 message'} 使用稳定原因并释放 loading`, async () => {
    const e = mount(), p = e.start(); e.reject(reason); await p
    assert.equal(e.state.loading.value, false); assert.equal(e.state.status.value, 'failed')
    assert.match(e.inspect().text, /模拟测试请求失败/); assert.match(e.messages.at(-1).text, /模拟测试请求失败/)
    noPreview(e.inspect())
  })
}
