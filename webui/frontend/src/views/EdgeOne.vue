<script setup lang="ts">
// EdgeOne 回源的站点配置、目标绑定及只读运行状态。
import {
  NAlert, NButton, NCard, NForm, NFormItem, NInput, NModal, NSelect, NSpace, NSwitch, NTag, useMessage,
} from 'naive-ui'
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import LighthouseBindingHints from '../components/LighthouseBindingHints.vue'
import EdgeOneCleanup from '../components/EdgeOneCleanup.vue'
import EdgeOneCompressionDetails from '../components/EdgeOneCompressionDetails.vue'
import { request } from '../api'
import { cloudLabelMap } from '../constants'
import { targetCoverageLabel, targetCoverageReasons } from '../edgeoneCoverage'
import { summarizeEdgeOneSite } from '../edgeoneStatus'
import type { EdgeOneSite, EdgeOneSiteStatus, EdgeOneStatus, TargetConfig } from '../types'

const message = useMessage()
let pageActive = true
let loadSequence = 0
let statusSequence = 0
let statusTimer: ReturnType<typeof setInterval> | null = null
onUnmounted(() => {
  pageActive = false
  if (statusTimer !== null) clearInterval(statusTimer)
})

const settings = ref<Record<string, string>>({})
const targets = ref<TargetConfig[]>([])
const sites = ref<EdgeOneSite[]>([])
const loading = ref(false)
const loadError = ref('')
const toggling = ref(false)
const edgeStatus = ref<EdgeOneStatus | null>(null)
const statusError = ref('')
const compressionRevision = ref(0)

const edgeEnabled = computed(() => settings.value.edgeone_enabled === 'true')
const targetsByID = computed(() => new Map(targets.value.map(target => [target.id, target])))
const targetOptions = computed(() => targets.value.map(t => ({
  label: targetLabel(t.id, t),
  value: t.id,
})))

const protocolOptions = ['TCP', 'UDP', 'TCP+UDP', 'ICMP'].map(value => ({ label: value, value }))
const familyOptions = [
  { label: 'IPv4', value: 'ipv4' },
  { label: 'IPv6', value: 'ipv6' },
  { label: '双栈', value: 'dual' },
]

function targetLabel(id: number, target = targetsByID.value.get(id)): string {
  const record = `目标记录 #${id}`
  return target
    ? `${cloudLabelMap[target.cloud_type] || target.cloud_type} · ${target.region} · ${target.resource_id} · ${record}`
    : record
}

function coverageTargetLabel(item: EdgeOneSiteStatus['coverage'][number]): string {
  const target = targetsByID.value.get(item.target_id)
  // 目标列表和站点状态独立读取，不能把某个物理目标的证明挂到已改绑的记录上。
  if (!target || [target.cloud_type, target.region, target.resource_id].map(value => value.trim()).join('\u0000') !== item.target_key) {
    return `目标记录 #${item.target_id} · 目标未在当前云资源列表中找到`
  }
  const scope = target.cloud_type === 'tc_cvm' || target.cloud_type === 'ali_ecs'
    ? '安全组，规则影响组内关联实例'
    : '实例'
  return `${targetLabel(item.target_id, target)} · ${scope}`
}

async function loadAll() {
  compressionRevision.value++
  const sequence = ++loadSequence
  loading.value = true
  loadError.value = ''
  try {
    const [settingsData, targetData, siteData] = await Promise.all([
      request<Record<string, string>>('/api/settings'),
      request<TargetConfig[]>('/api/targets'),
      request<{ sites: EdgeOneSite[] }>('/api/edgeone/sites'),
    ])
    if (!pageActive || sequence !== loadSequence) return
    settings.value = settingsData
    targets.value = Array.isArray(targetData) ? targetData : []
    sites.value = Array.isArray(siteData?.sites) ? siteData.sites : []
  } catch (e: any) {
    if (pageActive && sequence === loadSequence) loadError.value = e.message
  } finally {
    if (pageActive && sequence === loadSequence) loading.value = false
  }
}

async function loadStatus() {
  if (!pageActive) return
  const sequence = ++statusSequence
  try {
    const data = await request<EdgeOneStatus>('/api/edgeone/status')
    if (!pageActive || sequence !== statusSequence) return
    edgeStatus.value = data
    statusError.value = ''
  } catch (e: any) {
    if (pageActive && sequence === statusSequence) statusError.value = e.message
  }
}

const statusSites = computed(() => (edgeStatus.value?.sites || []).map(site => ({ site, summary: summarizeEdgeOneSite(site) })))

function timeLabel(value: string | null): string {
  return value ? new Date(value).toLocaleString() : '暂无记录'
}

function currentVersionConfirmationLabel(value: boolean | null): string {
  if (typeof value !== 'boolean') return '暂无可用值'
  return value ? '是' : '否'
}

async function loadSites() {
  compressionRevision.value++
  const sequence = ++loadSequence
  try {
    const data = await request<{ sites: EdgeOneSite[] }>('/api/edgeone/sites')
    if (!pageActive || sequence !== loadSequence) return
    sites.value = Array.isArray(data?.sites) ? data.sites : []
    await loadStatus()
  } catch (e: any) {
    if (pageActive && sequence === loadSequence) loadError.value = e.message
  }
}

async function toggleEdgeOne() {
  if (!pageActive || toggling.value) return
  const next = !edgeEnabled.value
  toggling.value = true
  try {
    await request('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ edgeone_enabled: next ? 'true' : 'false' }),
    })
    if (!pageActive) return
    settings.value = { ...settings.value, edgeone_enabled: next ? 'true' : 'false' }
    compressionRevision.value++
    message.success(next ? 'EdgeOne 回源已启用' : 'EdgeOne 回源已关闭')
  } catch (e: any) {
    if (pageActive) message.error(`切换失败: ${e.message}`)
  } finally {
    toggling.value = false
  }
}

const showForm = ref(false)
const editingZone = ref('')
const saving = ref(false)
const formError = ref('')
const form = reactive({
  zone_id: '',
  target_ids: [] as number[],
  protocol: 'TCP',
  ports: '',
  address_family: 'ipv4' as 'ipv4' | 'ipv6' | 'dual',
})

function openCreate() {
  editingZone.value = ''
  form.zone_id = ''
  form.target_ids = []
  form.protocol = 'TCP'
  form.ports = ''
  form.address_family = 'ipv4'
  formError.value = ''
  showForm.value = true
}

function openEdit(site: EdgeOneSite) {
  editingZone.value = site.zone_id
  form.zone_id = site.zone_id
  form.target_ids = [...site.target_ids]
  form.protocol = site.protocol
  form.ports = site.ports
  form.address_family = site.address_family
  formError.value = ''
  showForm.value = true
}

async function saveSite() {
  if (!pageActive || saving.value) return
  const zoneID = form.zone_id.trim()
  if (!zoneID) {
    formError.value = '请填写 ZoneId'
    return
  }
  if (!form.target_ids.length) {
    formError.value = '至少选择一个绑定目标'
    return
  }
  saving.value = true
  formError.value = ''
  const body = {
    zone_id: zoneID,
    target_ids: form.target_ids.map(Number),
    protocol: form.protocol,
    ports: form.ports.trim(),
    address_family: form.address_family,
  }
  try {
    if (editingZone.value) {
      await request(`/api/edgeone/sites/${encodeURIComponent(editingZone.value)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
    } else {
      await request('/api/edgeone/sites', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
    }
    if (!pageActive) return
    showForm.value = false
    message.success(editingZone.value ? '站点已保存' : '站点已创建')
    await loadSites()
  } catch (e: any) {
    if (pageActive) formError.value = e.message
  } finally {
    saving.value = false
  }
}

const showDelete = ref(false)
const deleting = ref(false)
const deleteZone = ref('')

function askDelete(site: EdgeOneSite) {
  deleteZone.value = site.zone_id
  showDelete.value = true
}

async function confirmDelete() {
  if (!pageActive || deleting.value || !deleteZone.value) return
  deleting.value = true
  try {
    await request(`/api/edgeone/sites/${encodeURIComponent(deleteZone.value)}`, { method: 'DELETE' })
    if (!pageActive) return
    showDelete.value = false
    message.success('站点已删除')
    await loadSites()
  } catch (e: any) {
    if (pageActive) message.error(`删除失败: ${e.message}`)
  } finally {
    deleting.value = false
  }
}

onMounted(async () => {
  await loadAll()
  if (!pageActive) return
  await loadStatus()
  if (!pageActive) return
  statusTimer = setInterval(loadStatus, 5000)
})
</script>

<template>
  <div>
    <h2>EdgeOne 回源</h2>

    <NAlert v-if="loadError" type="error" :show-icon="false" style="margin-bottom: 16px">
      加载 EdgeOne 配置失败：{{ loadError }}
    </NAlert>

    <NCard title="EdgeOne 回源同步" size="small" style="margin-bottom: 16px">
      <NSpace align="center">
        <NSwitch :value="edgeEnabled" :loading="toggling" :disabled="toggling || loading" @update:value="toggleEdgeOne" />
        <span>{{ edgeEnabled ? '已启用' : '已关闭' }}</span>
        <span style="font-size: 14px; color: #888">
          启用后，已绑定目标的站点按 EdgeOne 间隔查询源站保护网段；总暂停仍由仪表盘独立控制。
        </span>
      </NSpace>
    </NCard>

    <NCard title="站点与目标绑定" size="small">
      <template #header-extra>
        <NButton type="primary" size="large" :disabled="saving" @click="openCreate">添加站点</NButton>
      </template>

      <NAlert type="info" :show-icon="false" style="margin-bottom: 12px">
        一个 ZoneId 对应一条站点配置，可绑定多个现有目标。绑定安全组时，规则会作用于整个安全组及其关联实例；
        请确认该安全组只包含预期源站。绑定清单应覆盖该站点的全部实际源站。
      </NAlert>

      <div v-if="loading" style="color: #888">正在加载站点…</div>
      <div v-else-if="sites.length === 0" style="color: #888">暂无 EdgeOne 站点，点击「添加站点」开始配置。</div>
      <NSpace v-else vertical size="large">
        <NCard v-for="site in sites" :key="site.zone_id" size="small">
          <template #header>
            <span style="font-family: monospace">{{ site.zone_id }}</span>
          </template>
          <template #header-extra>
            <NSpace>
              <NButton size="small" :disabled="saving" @click="openEdit(site)">编辑</NButton>
              <NButton size="small" type="error" tertiary :disabled="saving || deleting" @click="askDelete(site)">删除</NButton>
            </NSpace>
          </template>
          <NSpace vertical size="small">
            <div>
              <span style="color: #888; margin-right: 8px">绑定目标</span>
              <NTag v-for="id in site.target_ids" :key="id" size="small" style="margin-right: 6px">
                {{ targetLabel(id) }}
              </NTag>
            </div>
            <div style="font-size: 14px">
              协议 <b>{{ site.protocol }}</b>，端口 <b>{{ site.ports }}</b>，地址族 <b>{{ site.address_family }}</b>
            </div>
            <LighthouseBindingHints :targets="targets" :target-ids="site.target_ids" />
          </NSpace>
        </NCard>
      </NSpace>
    </NCard>

    <EdgeOneCompressionDetails
      :targets="targets" :sites="sites" :edge-enabled="edgeEnabled" :revision="compressionRevision"
      :config-epoch="edgeStatus?.config_epoch" :process-started-at="edgeStatus?.process_started_at"
    />
    <EdgeOneCleanup :targets="targets" :edge-enabled="edgeEnabled" @changed="loadAll(); loadStatus()" />

    <NCard title="站点运行状态" size="small" style="margin-top: 16px">
      <NAlert v-if="statusError" type="error" :show-icon="false" style="margin-bottom: 12px">
        读取站点状态失败：{{ statusError }}<span v-if="edgeStatus">（以下为最近一次成功记录）</span>
      </NAlert>
      <div v-if="statusSites.length === 0 && !statusError" style="color: #888">暂无站点运行状态记录。</div>
      <NSpace v-if="statusSites.length" vertical size="large">
        <div v-for="{ site: st, summary } in statusSites" :key="st.zone_id" data-testid="edge-site" style="border-bottom: 1px solid #eee; padding-bottom: 10px">
          <div style="font-family: monospace; font-weight: 600">{{ st.zone_id }}</div>
          <div style="font-size: 14px; line-height: 1.9">
            <b data-testid="edge-site-status">{{ summary.label }}</b>
            <div data-testid="edge-site-observation">{{ summary.versionAndQuery }}</div>
            <div v-if="summary.queryNotice">{{ summary.queryNotice }}</div>
            <div v-if="summary.localRecord">{{ summary.localRecord }}</div>
            <div data-testid="edge-coverage-summary">{{ summary.coverage }}</div>
          </div>
          <details class="site-evidence" data-testid="edge-site-details">
            <summary>查询与确认说明</summary>
            <ul>
              <li>正式同步验证全部绑定目标的覆盖、重查版本与网段并通过最终检查后，才会发送自动确认。</li>
              <li v-if="st.confirmation_state === 'unknown'">同一版本和网段的确认结果未知时，只会只读复查。</li>
              <li v-if="summary.label === '无待更新版本'">若刚完成换版，服务重启后会清除本机的「已生效」标记。</li>
              <li v-if="st.last_query_error">查询错误：{{ st.last_query_error }}</li>
              <li v-if="st.last_query_request_id">查询请求 ID：{{ st.last_query_request_id }}</li>
              <li v-if="st.confirmation_request_id">
                本机确认请求 ID<span v-if="st.transition_pending_version">（{{ st.transition_pending_version }}）</span>：{{ st.confirmation_request_id }}
              </li>
              <li v-if="st.last_confirmation_error">最近确认诊断：{{ st.last_confirmation_error }}</li>
              <li>当前版本生效前确认（云端标记）：{{ currentVersionConfirmationLabel(st.actual_confirmed) }}</li>
              <li v-if="st.transition_updated_at">过渡记录更新时间：{{ timeLabel(st.transition_updated_at) }}</li>
              <li v-if="st.protected_cidrs?.length">过渡保护：{{ st.protected_cidrs.join(', ') }}</li>
              <li v-if="st.transition_error">过渡记录错误：{{ st.transition_error }}</li>
            </ul>
          </details>
          <details v-if="st.coverage?.length" class="target-coverage" data-testid="edge-target-coverage">
            <summary>逐目标覆盖</summary>
            <ul>
              <li v-for="item in st.coverage" :key="item.target_key" data-testid="edge-target-coverage-row">
                <div>{{ coverageTargetLabel(item) }}</div>
                <div><b>{{ targetCoverageLabel(item) }}</b><span v-for="reason in targetCoverageReasons(item)" :key="reason"> · {{ reason }}</span></div>
              </li>
            </ul>
          </details>
        </div>
      </NSpace>
    </NCard>

    <NModal v-model:show="showForm" preset="card" :title="editingZone ? '编辑 EdgeOne 站点' : '添加 EdgeOne 站点'" style="width: min(680px, calc(100vw - 32px))">
      <NForm label-placement="top">
        <NFormItem label="ZoneId">
          <NInput v-model:value="form.zone_id" :disabled="!!editingZone" placeholder="zone-example" />
        </NFormItem>
        <NFormItem label="绑定目标">
          <NSelect
            multiple
            :value="form.target_ids"
            :options="targetOptions"
            placeholder="至少选择一个目标"
            @update:value="(value: number[] | null) => form.target_ids = (value || []).map(Number)"
          />
        </NFormItem>
        <LighthouseBindingHints :targets="targets" :target-ids="form.target_ids" />
        <NFormItem label="协议">
          <NSelect v-model:value="form.protocol" :options="protocolOptions" />
        </NFormItem>
        <NFormItem label="端口">
          <NInput v-model:value="form.ports" placeholder="80,443 或 8000-8010；ICMP 固定 ALL" />
        </NFormItem>
        <NFormItem label="地址族">
          <NSelect v-model:value="form.address_family" :options="familyOptions" />
        </NFormItem>
        <NAlert v-if="formError" type="error" :show-icon="false" style="margin-bottom: 12px">{{ formError }}</NAlert>
        <NSpace justify="end">
          <NButton size="large" :disabled="saving" @click="showForm = false">取消</NButton>
          <NButton type="primary" size="large" :loading="saving" :disabled="saving" @click="saveSite">保存</NButton>
        </NSpace>
      </NForm>
    </NModal>

    <NModal v-model:show="showDelete" preset="card" title="删除 EdgeOne 站点" style="width: 420px">
      <p style="line-height: 1.7">
        将删除站点 <b style="font-family: monospace">{{ deleteZone }}</b> 及其目标绑定。该操作不直接修改云防火墙规则。
      </p>
      <NSpace justify="end">
        <NButton size="large" :disabled="deleting" @click="showDelete = false">取消</NButton>
        <NButton type="error" size="large" :loading="deleting" :disabled="deleting" @click="confirmDelete">确认删除</NButton>
      </NSpace>
    </NModal>
  </div>
</template>

<style scoped>
.target-coverage, .site-evidence {
  margin: 4px 0;
}
.target-coverage summary, .site-evidence summary {
  cursor: pointer;
  width: fit-content;
}
.target-coverage ul, .site-evidence ul {
  margin: 4px 0;
  padding-inline-start: 20px;
}
.target-coverage li, .site-evidence li {
  padding: 4px 0;
  overflow-wrap: anywhere;
}
</style>
