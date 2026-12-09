<script setup lang="ts">
import { NAlert, NButton, NCard, NFormItem, NInputNumber, NModal, NSpace, NSwitch } from 'naive-ui'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { request } from '../api'
import { targetRecordsLabel } from '../constants'
import type { EdgeOneSite, LighthouseCompression, TargetConfig } from '../types'
const props = defineProps<{ target: TargetConfig; disabled?: boolean }>()
const router = useRouter()
const emit = defineEmits<{ busy: [value: boolean] }>()
const config = ref<LighthouseCompression | null>(null)
const sites = ref<EdgeOneSite[]>([])
const enabled = ref(false)
const reservedRules = ref<number | null>(null)
const loading = ref(false), saving = ref(false), confirming = ref(false)
const error = ref(''), notice = ref('')
let active = true
onUnmounted(() => { active = false })
const boundSites = computed(() => sites.value.filter(s => s.target_ids.some(id => config.value?.target_ids?.includes(id))))
async function load() {
  if (loading.value || saving.value) return
  loading.value = true
  error.value = ''
  config.value = null
  try {
    const [data, bindings] = await Promise.all([
      request<LighthouseCompression>(`/api/targets/${props.target.id}/lighthouse-compression`),
      request<{ sites: EdgeOneSite[] }>('/api/edgeone/sites'),
    ])
    if (!active) return
    config.value = data
    sites.value = bindings.sites
    enabled.value = data.enabled
    reservedRules.value = data.reserved_rules ?? 4
  } catch (e: any) { if (active) error.value = `读取实例设置失败：${e.message}` }
  finally { if (active) loading.value = false }
}
function requestSave() {
  if (!active || props.disabled || !config.value || loading.value || saving.value || confirming.value) return
  if (reservedRules.value === null || !Number.isSafeInteger(reservedRules.value) || reservedRules.value < 0 || reservedRules.value > 100) {
    error.value = '请输入 0～100 的整数。0 表示不预留规则名额。'
    return
  }
  error.value = ''
  if (enabled.value) confirming.value = true
  else save()
}
async function save() {
  if (!active || props.disabled || !config.value || saving.value) return
  saving.value = true
  emit('busy', true)
  confirming.value = false
  notice.value = ''
  try {
    const data = await request<LighthouseCompression>(`/api/targets/${props.target.id}/lighthouse-compression`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: enabled.value, reserved_rules: reservedRules.value }),
    })
    if (!active) return
    config.value = { ...data, target_ids: config.value.target_ids }
    notice.value = '实例压缩设置已保存。关闭开关后，云端旧放行可能仍有残留。'
  } catch (e: any) { if (active) error.value = `未能确认设置保存结果，请重新读取核对：${e.message}` }
  finally { emit('busy', false); if (active) saving.value = false }
}
onMounted(load)
</script>
<template>
  <NCard title="EdgeOne 防火墙策略压缩" size="small" style="margin-top: 16px">
    <p>物理实例 {{ target.region }} · {{ target.resource_id }}。实例设置单独保存。</p>
    <p v-if="config?.target_ids?.length">此设置适用于{{ targetRecordsLabel(config.target_ids) }}。</p>
    <NAlert v-if="error" type="error" style="margin-bottom: 12px">{{ error }}</NAlert>
    <NAlert v-if="notice" type="info" style="margin-bottom: 12px">{{ notice }}</NAlert>
    <NAlert v-if="config?.pending_review" type="warning">关闭后待复查（{{ config.pending_since }}）。云端旧放行可能仍有残留，须由正式回读证明已收窄。</NAlert>
    <NFormItem label="策略压缩"><NSwitch v-model:value="enabled" :disabled="disabled || loading || saving || !config" /></NFormItem>
    <NFormItem label="预留防火墙规则数（条）">
      <NInputNumber v-model:value="reservedRules" :min="0" :max="100" :precision="0" :disabled="disabled || loading || saving || !config" style="width: 100%" />
    </NFormItem>
    <p>填 0 表示不预留。<span v-if="reservedRules != null">开启压缩后的常态上限为 {{ 100 - reservedRules }} 条。</span>扣除已有规则和同轮其他新增后，剩余名额用于 EdgeOne。待更新版仅在预计能安全释放名额时可临时借用预留。</p>
    <p>系统优先使用无损方案。名额不足时，系统计算满足容量所需的最小额外放行范围。保存后可在模拟测试查看规则预算和 IPv4 范围。</p>
    <NAlert v-if="config?.enabled && config.reserved_rules == null" type="info">此实例仍在使用旧版 IPv4 额度。确认保存后将改用自动计算。</NAlert>
    <NSpace>
      <NButton size="large" type="primary" :disabled="disabled || loading || saving || !config" :loading="saving" @click="requestSave">保存实例压缩设置</NButton>
      <NButton size="large" :disabled="loading || saving" @click="load">重新读取</NButton>
      <NButton size="large" @click="router.push('/dry-run')">查看模拟</NButton>
    </NSpace>
    <NModal v-model:show="confirming" preset="card" title="确认启用实例策略压缩" style="width: min(620px, calc(100vw - 32px))">
      <p>实例 {{ target.region }} · {{ target.resource_id }}，预留 {{ reservedRules }} 条防火墙规则。</p>
      <p v-for="site in boundSites" :key="site.zone_id">{{ site.zone_id }}：{{ site.protocol }} / {{ site.ports }}（{{ site.address_family }}）</p>
      <p v-if="!boundSites.length">当前没有绑定站点。</p>
      <p>额外放行的 IPv4 地址可能绕过 EdgeOne 直接访问上述协议和端口。模拟测试可查看已保存设置下的容量与放行范围。</p>
      <NSpace justify="end"><NButton size="large" @click="confirming = false">取消</NButton><NButton size="large" type="error" :disabled="disabled || saving" @click="save">确认保存实例设置</NButton></NSpace>
    </NModal>
  </NCard>
</template>
