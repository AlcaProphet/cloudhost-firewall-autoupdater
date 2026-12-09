<script setup lang="ts">
import { NAlert, NButton, NCard } from 'naive-ui'
import { computed, onUnmounted, ref, watch } from 'vue'
import { request } from '../api'
import type { EdgeOneCompressionPreview, EdgeOneSite, TargetConfig } from '../types'

const props = defineProps<{
  targets: TargetConfig[]
  sites: EdgeOneSite[]
  edgeEnabled: boolean
  revision: number
  configEpoch?: number
  processStartedAt?: string
}>()

interface Instance {
  key: string
  target: TargetConfig
  targetIDs: number[]
  zones: string[]
}

interface Measurement {
  id: number
  loading: boolean
  error?: string
  result?: EdgeOneCompressionPreview
}

function instanceKey(target: EdgeOneCompressionPreview['instance'] | TargetConfig) {
  return JSON.stringify([target.cloud_type, target.region.trim(), target.resource_id.trim()])
}

const instances = computed(() => {
  const byKey = new Map<string, Instance>()
  const byID = new Map<number, Instance>()
  for (const target of props.targets) {
    if (target.cloud_type !== 'tc_lighthouse') continue
    const key = instanceKey(target)
    let instance = byKey.get(key)
    if (!instance) {
      instance = { key, target, targetIDs: [], zones: [] }
      byKey.set(key, instance)
    }
    instance.targetIDs.push(target.id)
    byID.set(target.id, instance)
  }
  for (const site of props.sites) {
    const bound = new Set(site.target_ids.map(id => byID.get(id)))
    for (const instance of bound) {
      if (instance) instance.zones.push(site.zone_id)
    }
  }
  return [...byKey.values()].filter(instance => instance.zones.length).map(instance => {
    instance.targetIDs.sort((a, b) => a - b)
    instance.zones.sort()
    return instance
  })
})

const open = ref(false)
const measurements = ref<Record<string, Measurement>>({})
const instanceMeasurements = computed(() => instances.value.map(instance => ({
  instance, ...measurements.value[instance.key],
})))
const stale = ref(false)
let active = true
let sequence = 0
onUnmounted(() => { active = false })

function onToggle(event: Event) {
  open.value = (event.currentTarget as HTMLDetailsElement).open
}

watch(() => props.revision, () => {
  if (Object.keys(measurements.value).length) stale.value = true
  measurements.value = {}
})

function olderThanStatus(result: EdgeOneCompressionPreview) {
  if (!props.processStartedAt || props.configEpoch == null) return false
  if (props.processStartedAt === result.process_started_at) return result.config_epoch < props.configEpoch
  return Date.parse(result.process_started_at) < Date.parse(props.processStartedAt)
}

watch([() => props.configEpoch, () => props.processStartedAt], () => {
  for (const [key, measurement] of Object.entries(measurements.value)) {
    if (measurement.result && olderThanStatus(measurement.result)) {
      delete measurements.value[key]
      stale.value = true
    }
  }
})

async function measure(instance: Instance) {
  const key = instance.key
  if (!active || measurements.value[key]?.loading) return
  const id = ++sequence
  stale.value = false
  measurements.value[key] = { id, loading: true }
  try {
    const result = await request<EdgeOneCompressionPreview>('/api/edgeone/compression-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_ids: instance.targetIDs }),
    })
    if (!active || measurements.value[key]?.id !== id) return
    if (olderThanStatus(result)) {
      delete measurements.value[key]
      stale.value = true
      return
    }
    if (instanceKey(result.instance) !== key) {
      measurements.value[key] = { id, loading: false, error: '目标记录的实例已变更，请刷新页面后重新测算。' }
      return
    }
    measurements.value[key] = { id, loading: false, result }
  } catch (error: unknown) {
    if (!active || measurements.value[key]?.id !== id) return
    measurements.value[key] = {
      id, loading: false, error: error instanceof Error ? error.message : '测算请求失败',
    }
  }
}

const statusLabels = {
  unconfigured: '该实例尚未保存压缩设置。',
  not_applicable: '绑定站点中没有可压缩的 IPv4 TCP 或 UDP 授权。',
  data_unavailable: '测算数据不足，暂时无法生成压缩 CIDR 明细。',
  snapshot_failed: '读取 Lighthouse 防火墙快照失败，请稍后重新测算。',
  blocked: '本次压缩规划受阻，暂无可用压缩行。',
  cleanup_only: '本次规划仅考虑清理，暂无压缩行。',
  ready: '本次未生成压缩行。',
}

const siteReasons: Record<string, string> = {
  address_family_missing: '缺少绑定所需的地址族',
  snapshot_incomplete: '站点快照不完整',
  snapshot_unavailable: '站点快照不可用',
  transition_unavailable: '过渡保护数据不可用',
}

function localTime(value: string) {
  return new Date(value).toLocaleString()
}
</script>

<template>
  <NCard>
    <details :open="open" @toggle="onToggle">
      <summary>压缩 CIDR 明细</summary>
      <div v-if="open" class="compression-details">
        <p>每台 Lighthouse 实例合并其全部绑定站点和目标记录。点击按钮进行只读测算。</p>
        <p v-if="!instances.length">暂无绑定 EdgeOne 站点的 Lighthouse 实例。</p>
        <p v-if="stale" role="status">配置已变更，之前的结果已清除。</p>
        <section v-for="{ instance, loading, error, result } in instanceMeasurements" :key="instance.key" class="compression-instance">
          <h3>{{ instance.target.region }} · {{ instance.target.resource_id }}</h3>
          <p>{{ (result?.instance.target_ids ?? instance.targetIDs).map(id => `目标记录 #${id}`).join('、') }} · 绑定站点 {{ (result?.sites.map(site => site.zone_id) ?? instance.zones).join('、') }}</p>
          <p>EdgeOne 回源当前{{ (result?.module_enabled ?? edgeEnabled) ? '开启' : '关闭' }}</p>
          <NButton :loading="loading" :disabled="loading" @click="measure(instance)">
            只读测算此实例
          </NButton>
          <p v-if="loading" role="status">正在准备测算数据，Lighthouse 读取可能需要等待 5 秒冷却。</p>
          <NAlert v-else-if="error" type="error">{{ error }}</NAlert>
          <div v-else-if="result">
              <p>测算时间 {{ localTime(result.computed_at) }}<template v-if="result.s0_revision"> · 防火墙快照版本（S0） {{ result.s0_revision }}</template></p>
              <p>本次测算未执行全局预检。请在模拟测试查看完整预检、容量和额外放行范围。</p>
              <NAlert v-if="result.simulation.assumed_edgeone_enabled" type="info">EdgeOne 回源实际关闭，本次按启用测算。</NAlert>
              <NAlert v-if="result.assumed" type="info">实例压缩实际关闭，本次按启用压缩测算。</NAlert>
              <p v-if="result.configured">实例压缩{{ result.enabled ? '开启' : '关闭' }}<template v-if="result.reserved_rules != null"> · 预留 {{ result.reserved_rules }} 条</template><template v-if="result.pending_review"> · 存在压缩残留待复查</template><template v-if="result.residual_rows"> · 测算发现 {{ result.residual_rows }} 条残留候选</template></p>
              <ul v-if="result.sites.some(site => site.data_source || site.reasons.length)">
                <li v-for="site in result.sites" :key="site.zone_id">
                  {{ site.zone_id }} · 当前版本 {{ site.current_version || '未知' }}<template v-if="site.pending_version"> · 待更新版本 {{ site.pending_version }}</template>
                  <template v-if="site.data_source"> · {{ site.cache_reused ? '缓存' : '本次查询' }}<template v-if="site.observed_at">（观察于 {{ localTime(site.observed_at) }}）</template></template>
                  <template v-if="site.error || site.reasons.length"> · {{ site.error || site.reasons.map(reason => siteReasons[reason] || '站点资料不完整').join('、') }}</template>
                </li>
              </ul>
              <NAlert v-for="blocker in result.blockers" :key="blocker.Code + blocker.Message" type="error">{{ blocker.Message }}</NAlert>
              <NAlert v-for="warning in result.warnings" :key="warning.Code + warning.Message" type="warning">{{ warning.Message }}</NAlert>
              <div v-if="result.rows.length" class="compression-table">
                <table>
                  <thead><tr><th scope="col">协议</th><th scope="col">端口</th><th scope="col">CIDR</th><th scope="col">使用方式</th><th scope="col">表示</th></tr></thead>
                  <tbody>
                    <tr v-for="row in result.rows" :key="JSON.stringify([row.protocol, row.port, row.cidr])">
                      <td>{{ row.protocol }}</td><td>{{ row.port }}</td><td>{{ row.cidr }}</td>
                      <td>{{ row.reused ? '复用（S0 已存在）' : '拟新增（模拟）' }}</td>
                      <td>{{ row.lossy ? '有损扩张' : '无损' }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p v-else>{{ statusLabels[result.status] }}</p>
              <RouterLink v-if="!result.configured" :to="{ path: '/targets', query: { compression: String(instance.targetIDs[0]) } }">前往实例设置</RouterLink>
          </div>
          <p v-else>尚未测算。</p>
        </section>
      </div>
    </details>
  </NCard>
</template>

<style scoped>
summary { cursor: pointer; font-weight: 600; }
.compression-details { overflow-wrap: anywhere; }
.compression-instance { margin-block: 16px; padding-block-start: 12px; border-block-start: 1px solid var(--n-border-color); }
.compression-instance h3 { margin: 0; }
.compression-table { overflow-x: auto; }
table { border-collapse: collapse; }
th, td { text-align: start; padding: 6px 12px; border-block-end: 1px solid var(--n-border-color); }
</style>
