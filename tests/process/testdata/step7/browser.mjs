// Real Chrome, real HTTP and real product DOM; network abort happens after receipt.
import { launchChrome, CDP, evalJS, waitFor, bodyText, waitText, navigate, reload, clickText, screenshot, sleep } from '../step16/browser.mjs'
import { rmSync } from 'node:fs'
const app = process.argv[2]
const assert = (v, message) => { if (!v) throw new Error(message) }
const log = value => process.stdout.write('B9S7_BROWSER ' + JSON.stringify(value) + '\n')
async function api(path, body) {
  const r = await fetch(app + path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  assert(r.ok, path + ' status=' + r.status)
  return r.json()
}
const reserveInput = `[...document.querySelectorAll('.n-form-item')].find(e => e.innerText.includes('预留防火墙规则数'))?.querySelector('input')`
const cidrDetails = `[...document.querySelectorAll('details')].find(e => e.querySelector('summary')?.innerText.trim() === '压缩 CIDR 明细')`
const measuredPosts = cdp => cdp.events.filter(e => e.method === 'Network.requestWillBeSent' &&
  e.params.request.method === 'POST' && e.params.request.url === app + '/api/edgeone/compression-preview')
async function setReserve(cdp, value) {
  await evalJS(cdp, `(() => {
    const input = ${reserveInput}
    input.focus(); input.select()
  })()`)
  await cdp.send('Input.insertText', { text: String(value) })
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
  await sleep(200)
}
async function toggleCompression(cdp) {
  const ok = await evalJS(cdp, `(() => {
    const card=[...document.querySelectorAll('.n-card')].find(e=>e.innerText.includes('实例设置单独保存'))
    const toggle=card?.querySelector('[role="switch"]'); if(!toggle || toggle.getAttribute('aria-disabled')==='true') return false
    toggle.click(); return true
  })()`)
  assert(ok, 'compression switch unavailable')
}
async function exactButton(cdp, label, twice = false) {
  const ok = await evalJS(cdp, `(() => {const b=[...document.querySelectorAll('button')].find(e=>e.innerText.trim()===${JSON.stringify(label)});if(!b||b.disabled)return false;b.click();${twice ? 'b.click();' : ''}return true})()`)
  assert(ok, 'button unavailable: ' + label)
  await sleep(150)
}
async function checkbox(cdp, label) {
  const ok=await evalJS(cdp,`(() => {const e=[...document.querySelectorAll('.n-checkbox')].find(e=>e.innerText.includes(${JSON.stringify(label)}));if(!e)return false;e.click();return true})()`)
  assert(ok,'checkbox unavailable: '+label)
}
async function readRuleDetails(cdp) {
  return evalJS(cdp, `[...document.querySelectorAll('.dryrun-rule-section')].map(section => ({
    headers: [...section.querySelectorAll('th')].map(header => header.innerText),
    rows: [...section.querySelectorAll('tbody tr')].map(row => row.innerText),
    empty: section.querySelector('[data-testid^="dryrun-empty-"]')?.innerText ?? '',
    text: section.innerText,
  }))`)
}
async function openSimulationRules(cdp) {
  const card = 'document.querySelector(\'[data-testid="dryrun-resource"]\')'
  const toggle = `${card}.querySelector('[data-testid="dryrun-resource-toggle"]')`
  await waitFor(cdp, `document.querySelectorAll('[data-testid="dryrun-resource"]').length === 1 && ${toggle}`)
  assert(await evalJS(cdp, `${toggle}.getAttribute('aria-expanded') === 'false' && !${card}.querySelector('table')`),
    'normal simulation rendered resource details before expansion')
  assert(await evalJS(cdp, `${card}.innerText.includes('lhins-step16-a') && ${card}.innerText.includes('目标记录 #1')`),
    'resource card is missing the instance and target record identities')
  await evalJS(cdp, `${toggle}.click()`)
  await waitFor(cdp, `${card}.querySelector('[data-testid="dryrun-record-1"]')`)
  assert(await evalJS(cdp, `!${card}.querySelector('.dryrun-rule-section')`), 'rule table rendered before record expansion')
  await evalJS(cdp, `${card}.querySelector('[data-testid="dryrun-record-1"]').click()`)
  await waitFor(cdp, `document.querySelectorAll('.dryrun-rule-section').length === 5`)
}
async function run(cdp) {
  await cdp.send('Network.enable')
  await navigate(cdp, app + '/#/dry-run')
  await clickText(cdp, 'button', '执行模拟测试')
  await openSimulationRules(cdp)
  const exactRules = await readRuleDetails(cdp)
  assert(exactRules.filter(section => section.headers.includes('CIDR') &&
    section.rows.some(row => row.includes('203.0.113.0/32'))).length === 2, 'expected both desired and new-rule tables with CIDR rows: ' + JSON.stringify(exactRules))
  assert(exactRules.filter(section => section.empty && !section.headers.length && !section.rows.length).length === 3,
    'expected three single-line states without empty tables: ' + JSON.stringify(exactRules))
  assert(exactRules.every(section => !section.text.includes('No Data')), 'unexpected Naive UI empty table')
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 840, deviceScaleFactor: 1, mobile: false })
  await waitFor(cdp, 'innerWidth === 390')
  assert(await evalJS(cdp, `(() => {
    const card = document.querySelector('[data-testid="dryrun-resource"]')
    const stats = document.querySelector('[data-testid="dryrun-stats"]')
    return card.getBoundingClientRect().right <= innerWidth && stats.getBoundingClientRect().right <= innerWidth
  })()`), 'simulation cards overflowed the narrow viewport')
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
  await navigate(cdp, app + '/#/edgeone')
  await waitText(cdp,'策略压缩已关闭')
  await waitText(cdp,'保存绑定不会开启压缩')
  assert(await evalJS(cdp, `!(${cidrDetails}).open`), 'CIDR details open on entry')
  assert(measuredPosts(cdp).length === 0, 'entry performed a measurement')
  await clickText(cdp, 'summary', '压缩 CIDR 明细')
  await waitText(cdp, '尚未测算')
  assert(measuredPosts(cdp).length === 0, 'expanding performed a measurement')
  await exactButton(cdp, '只读测算此实例')
  await waitText(cdp, '该实例尚未保存压缩设置')
  await clickText(cdp, 'summary', '压缩 CIDR 明细')
  await clickText(cdp,'button','前往实例设置')
  await waitText(cdp,'保存实例压缩设置')
  await waitFor(cdp,`[...document.querySelectorAll('button')].some(e=>e.innerText.trim()==='保存实例压缩设置'&&!e.disabled)`)
  assert(await evalJS(cdp, `${reserveInput}?.value === '4'`), 'default reserve is not 4')
  await waitText(cdp, '此设置适用于目标记录 #1')
  await setReserve(cdp,0)
  await toggleCompression(cdp)
  await exactButton(cdp,'保存实例压缩设置')
  await waitText(cdp,'确认启用实例策略压缩')
  await waitText(cdp,'预留 0 条防火墙规则')
  await exactButton(cdp,'取消')
  assert(!(await api('/api/targets/1/lighthouse-compression')).enabled,'cancel saved settings')
  await setReserve(cdp,4)
  await exactButton(cdp,'保存实例压缩设置')
  await exactButton(cdp,'确认保存实例设置',true)
  await waitText(cdp,'实例压缩设置已保存')
  const settings=await api('/api/targets/1/lighthouse-compression')
  assert(settings.enabled&&settings.reserved_rules===4,'settings not saved')
  const settingsPuts=cdp.events.filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request.method==='PUT'&&e.params.request.url===app+'/api/targets/1/lighthouse-compression').length
  assert(settingsPuts===1,'duplicate settings save: '+settingsPuts)
  await sleep(350)
  log({step:'instance-save',screenshot:await screenshot(cdp,'b9s7-instance')})
  await navigate(cdp,app+'/#/dry-run')
  await clickText(cdp,'button','执行模拟测试')
  await openSimulationRules(cdp)
  await waitText(cdp,'实例策略压缩：已开启')
  await waitText(cdp,'共存峰值 96')
  await waitText(cdp,'本次额外放行 IPv4 2')
  const compressedRules = await readRuleDetails(cdp)
  assert(compressedRules.length === 5 && compressedRules.every(section =>
    section.empty && !section.headers.length && !section.rows.length && !section.text.includes('No Data')),
  'compressed target rendered empty tables or omitted states: ' + JSON.stringify(compressedRules))
  assert(compressedRules[3].empty.includes('云资源规划新增 1 条') && !compressedRules[3].empty.includes('无需新增'),
    'empty target rows hid the physical addition: ' + compressedRules[3].empty)
  const ranges = 'document.querySelector(\'[data-testid="compression-risk-ranges"]\')'
  await waitText(cdp,'查看全部额外范围（2 个端口 / 4 条）')
  assert(await evalJS(cdp,`!${ranges}.open && !${ranges}.querySelector('li')`), 'risk ranges are rendered before disclosure')
  assert(!(await bodyText(cdp)).includes('有效规划'), 'normal compression still shows a status conclusion')
  await evalJS(cdp,`${ranges}.querySelector('summary').click()`)
  await waitFor(cdp,`${ranges}.open && ${ranges}.querySelectorAll('li').length === 4`)
  const shownRanges = await evalJS(cdp,`[...${ranges}.querySelectorAll('li')].map(li => li.textContent)`)
  const expectedRanges = ['203.0.113.1-203.0.113.1', '203.0.113.3-203.0.113.3']
  assert(JSON.stringify(shownRanges) === JSON.stringify([...expectedRanges, ...expectedRanges]), 'unexpected extra IPv4 ranges: ' + shownRanges)
  await evalJS(cdp,`${ranges}.querySelector('summary').click()`)
  await waitFor(cdp,`!${ranges}.open && !${ranges}.querySelector('li')`)
  log({step:'lossy-preview',screenshot:await screenshot(cdp,'b9s7-preview')})
  const previewCount = measuredPosts(cdp).length
  await clickText(cdp, 'a', '前往 EdgeOne 回源查看压缩 CIDR 明细')
  await waitText(cdp, '压缩 CIDR 明细')
  assert(await evalJS(cdp, `!(${cidrDetails}).open && !(${cidrDetails}).querySelector('table')`), 'CIDR table rendered before expansion')
  await clickText(cdp, 'summary', '压缩 CIDR 明细')
  await waitText(cdp, '只读测算此实例')
  assert(measuredPosts(cdp).length === previewCount, 'navigation or disclosure measured automatically')
  await exactButton(cdp, '只读测算此实例')
  await waitText(cdp, '拟新增（模拟）')
  await waitText(cdp, '防火墙快照版本（S0）')
  const cidrText = await evalJS(cdp, `(${cidrDetails}).querySelector('table').innerText`)
  assert(cidrText.includes('203.0.113.0/30') && cidrText.includes('有损扩张'), 'unexpected compressed CIDR rows: ' + cidrText)
  const measuredRequests = measuredPosts(cdp)
  assert(measuredRequests.length === previewCount + 1, 'expected exactly one measurement per click')
  assert(JSON.stringify(JSON.parse(measuredRequests.at(-1).params.request.postData)) === JSON.stringify({target_ids:[1]}), 'measurement targeted unexpected resources')
  log({step:'cidr-measurement',screenshot:await screenshot(cdp,'b9s7-cidr')})
  await api('/api/sync/resume',{})
  const deadline=Date.now()+20000
  while(Date.now()<deadline){const s=await api('/api/sync/status');if(s.last_round?.added===1&&!s.round_started_at)break;await sleep(100)}
  assert((await api('/api/sync/status')).last_round?.added===1,'formal compression failed')
  await api('/api/sync/pause',{})
  const [original] = await api('/api/targets')
  const { cloud_type, region, resource_id } = original
  await api('/api/targets', { cloud_type, region, resource_id })
  const [, additional] = await api('/api/targets')
  const cleanupRecordLabel = `目标记录 #${original.id}、#${additional.id}`
  await navigate(cdp, app + '/#/targets')
  const targetTableIDs = '[...document.querySelectorAll(".n-data-table tbody tr td:first-child")].map(cell => cell.innerText)'
  await waitFor(cdp, `JSON.stringify(${targetTableIDs}) === ${JSON.stringify(JSON.stringify([`#${original.id}`, `#${additional.id}`]))}`)
  await navigate(cdp,app+'/#/edgeone')
  await waitText(cdp,'策略压缩已开启')
  await waitText(cdp, `此设置适用于${cleanupRecordLabel}`)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 840, deviceScaleFactor: 1, mobile: false })
  await waitFor(cdp, 'innerWidth === 390')
  await evalJS(cdp, `document.querySelector('.n-select').querySelector('.n-base-selection').click()`)
  const cleanupOptions = 'document.querySelectorAll(".target-record-menu .n-base-select-option__content")'
  await waitFor(cdp, `${cleanupOptions}.length === 1`)
  assert(await evalJS(cdp, `(() => {
    const option = ${cleanupOptions}[0]
    return option.innerText.includes(${JSON.stringify(cleanupRecordLabel)}) &&
      option.scrollWidth <= option.clientWidth + 1 && option.getBoundingClientRect().right <= innerWidth + 1
  })()`), 'cleanup dropdown clipped the shared target record label')
  await clickText(cdp, '.target-record-menu .n-base-select-option', cleanupRecordLabel)
  await exactButton(cdp,'只读预览清理范围')
  await waitText(cdp,'确认删除 EdgeOne TAG 规则')
  await waitText(cdp, `${cleanupRecordLabel}；站点 zone-browser7`)
  const previewRequest = cdp.events.filter(e => e.method === 'Network.requestWillBeSent' &&
    e.params.request.method === 'POST' && e.params.request.url === app + '/api/edgeone/firewall-cleanup/preview').at(-1)
  assert(JSON.stringify(JSON.parse(previewRequest.params.request.postData)) === JSON.stringify({ target_ids: [original.id] }),
    'cleanup preview did not submit just the representative target record')
  assert(await evalJS(cdp, `(() => {
    const modal = [...document.querySelectorAll('.n-modal')].find(e => e.innerText.includes('确认删除 EdgeOne TAG 规则'))
    return modal.getBoundingClientRect().right <= innerWidth + 1 && modal.innerText.includes(${JSON.stringify(cleanupRecordLabel)})
  })()`), 'cleanup preview overflowed or lost its expanded record scope')
  await exactButton(cdp,'取消')
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
  await checkbox(cdp,'全部已配置目标')
  await exactButton(cdp,'只读预览清理范围')
  await waitText(cdp,'确认删除 EdgeOne TAG 规则')
  await waitText(cdp,'可删 1 行')
  await exactButton(cdp,'取消')
  await exactButton(cdp,'只读预览清理范围')
  await waitText(cdp,'确认删除 EdgeOne TAG 规则')
  await checkbox(cdp,'清理前关闭 EdgeOne 回源同步')

  // Fail only the accepted response. Server already processed POST; browser sees a network error.
  let aborted=false
  const nativeOnMessage=cdp.ws.onmessage
  cdp.ws.onmessage=event=>{
    nativeOnMessage(event)
    const message=JSON.parse(event.data)
    if(message.method==='Fetch.requestPaused'){
      const p=message.params
      if(!aborted&&p.request.method==='POST'&&p.request.url===app+'/api/edgeone/firewall-cleanup'){
        aborted=true
        cdp.send('Fetch.failRequest',{requestId:p.requestId,errorReason:'ConnectionReset'}).catch(e=>{throw e})
      }else cdp.send('Fetch.continueRequest',{requestId:p.requestId}).catch(e=>{throw e})
    }
  }
  await cdp.send('Fetch.enable',{patterns:[{urlPattern:app+'/api/edgeone/firewall-cleanup',requestStage:'Response'}]})
  await exactButton(cdp,'确认删除预览规则',true)
  await waitText(cdp,'受理结果尚未确认')
  assert(aborted,'response was not aborted')
  const beforeRetry=cdp.events.filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request.method==='POST'&&e.params.request.url===app+'/api/edgeone/firewall-cleanup').length
  assert(beforeRetry===1,'double click or network failure automatically resubmitted: '+beforeRetry)
  await cdp.send('Fetch.disable')
  await reload(cdp)
  await waitText(cdp,'上次受理结果尚未确认')
  await exactButton(cdp,'核对受理结果')
  await waitText(cdp,'操作 ')
  // Reload with an operation id: only GET may resume progress polling.
  const saved=await evalJS(cdp,`JSON.parse(sessionStorage.getItem('fwalizer-edgeone-cleanup'))`)
  assert(saved.operation_id&&!saved.pending,'operation recovery did not replace pending id')
  const postCount=()=>cdp.events.filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request.method==='POST'&&e.params.request.url===app+'/api/edgeone/firewall-cleanup').length
  assert(postCount()===2,'explicit idempotent retry missing/duplicated')
  await reload(cdp)
  await waitText(cdp,'已清空：所有所选目标均可信回读且当前 TAG 零残留',30000)
  assert(postCount()===2,'refresh submitted a new confirmation')
  const operation=await api('/api/edgeone/firewall-cleanup/'+saved.operation_id)
  assert(operation.cleared&&operation.targets[0].confirmed_deleted===1,'cleanup result wrong')
  await waitText(cdp, `（${cleanupRecordLabel}）`)
  await evalJS(cdp, `[...document.querySelectorAll('.n-alert')].find(e => e.innerText.includes('已清空：所有所选目标'))?.scrollIntoView({ block: 'center' })`)
  await sleep(300)
  log({step:'accepted-response-aborted-and-recovered',postCount:postCount(),operation,screenshot:await screenshot(cdp,'b9s7-cleanup')})
  await navigate(cdp, app + '/#/')
  await waitText(cdp, '目标记录 2 条')
  const errors=cdp.events.filter(e=>e.method==='Runtime.exceptionThrown')
  assert(errors.length===0,'page exception: '+JSON.stringify(errors))
  log({result:'pass'})
}
const chrome=await launchChrome()
const cdp=new CDP(chrome.wsURL)
try{
  await cdp.ready
  const target=await cdp.send('Target.createTarget',{url:'about:blank'})
  cdp.sessionId=(await cdp.send('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId
  await cdp.send('Page.enable');await cdp.send('Runtime.enable')
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false})
  await run(cdp)
}catch(e){
  log({result:'fail',body:await bodyText(cdp).catch(()=>''),screenshot:await screenshot(cdp,'b9s7-fail').catch(()=>''),error:e.stack})
  process.exitCode=1
}finally{
  cdp.close();chrome.proc.kill('SIGKILL')
  await new Promise(resolve=>chrome.proc.once('exit',resolve))
  rmSync(chrome.profile,{recursive:true,force:true})
}
