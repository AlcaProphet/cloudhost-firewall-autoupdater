<script setup lang="ts">
import { computed, ref } from 'vue'
import { NAlert, NDataTable } from 'naive-ui'
import type { DryRunCompression } from '../types'
const props = defineProps<{ compression: DryRunCompression; dataComplete: boolean }>()
const number = (value: number | null | undefined) => value == null ? '未知' : value.toLocaleString()
const capacityUnknown = computed(() =>
  !props.dataComplete || props.compression.peak == null || props.compression.mode === 'unknown',
)
const previewLabel = computed(() => props.compression.assumed ? '本次试算' : '本次模拟')

const rangesOpen = ref(false)
function onRangesToggle(event: Event) {
  rangesOpen.value = (event.currentTarget as HTMLDetailsElement).open
}

const portRisks = computed(() => props.compression.per_port.map(({ Ranges, ...risk }) => ({
  ...risk,
  ranges: Array.isArray(Ranges) && (risk.ExtraIPv4 === 0 || Ranges.length > 0) ? Ranges : null,
})))
const rangeGroups = computed(() => portRisks.value.filter(risk => risk.ExtraIPv4 > 0 && risk.ranges?.length))
const rangeCount = computed(() => rangeGroups.value.reduce((total, risk) => total + (risk.ranges?.length ?? 0), 0))
const rangesIncomplete = computed(() => portRisks.value.some(risk => risk.ExtraIPv4 > 0 && risk.ranges == null))

const columns = [
  { title: '协议', key: 'protocol' }, { title: '端口', key: 'port' }, { title: 'CIDR', key: 'cidr' },
  { title: '使用方式', key: 'reused', render: (r: { reused: boolean }) => r.reused ? '复用' : '拟新增' },
  { title: '表示', key: 'lossy', render: (r: { lossy: boolean }) => r.lossy ? '有损扩张' : '无损' },
]
</script>
<template>
  <div style="margin-top: 12px; line-height: 1.9; overflow-wrap: anywhere">
    <b>实例策略压缩：{{ compression.enabled ? '已开启' : '已关闭' }}</b>
    <NAlert v-if="compression.assumed" type="info">压缩当前关闭。以下为假设开启的试算，实际计划仍按关闭状态评估。</NAlert>
    <NAlert v-if="capacityUnknown" type="warning">{{ previewLabel }}数据不完整，暂时无法判断压缩容量。结果仅供参考。</NAlert>
    <NAlert v-if="compression.mode === 'blocked' || compression.blockers.length" type="error">{{ previewLabel }}的压缩计划存在阻断，无法按此方案执行。</NAlert>
    <NAlert v-if="!capacityUnknown && compression.mode === 'borrow'" type="warning">
      {{ previewLabel }}预计借用 {{ number(compression.borrowed) }} 条预留规则名额，共存峰值 {{ number(compression.peak) }}/{{ compression.hard_cap }} 条。预计清理 {{ number(compression.expected_cleanup) }} 条后剩 {{ number(compression.expected_after) }} 条。
    </NAlert>
    <NAlert v-if="!capacityUnknown && compression.mode === 'cleanup_only'" type="warning">
      {{ previewLabel }}的压缩方案仅考虑清理，暂无压缩新增。
      <span v-if="compression.s0_rows > compression.normal_cap">当前 {{ number(compression.s0_rows) }} 条，已超过常态上限 {{ number(compression.normal_cap) }} 条。</span>
      <span v-if="compression.residual_rows > 0">找到 {{ number(compression.residual_rows) }} 条残留候选。</span>
    </NAlert>
    <p>实际占用 {{ dataComplete ? number(compression.s0_rows) : '未知' }}；同轮其他新增 {{ number(compression.other_new_rows) }}；压缩新增 {{ number(compression.add_rows) }}；常态上限 {{ compression.normal_cap }}，预留 {{ compression.reserved }} 条，硬上限 {{ compression.hard_cap }}。</p>
    <p>
      <span v-if="compression.enabled || compression.assumed">常态新增预算 {{ number(compression.normal_budget) }}；</span>
      共存峰值 {{ number(compression.peak) }}；临时借用 {{ number(compression.borrowed) }}；预计清理 {{ number(compression.expected_cleanup) }}；预计清理后规则 {{ number(compression.expected_after) }}；预计清理后空位 {{ compression.expected_after == null ? '未知' : compression.hard_cap - compression.expected_after }}。
    </p>
    <p><span v-if="!compression.automatic_risk">风险额度 {{ number(compression.risk_limit) }}；</span>当前额外 IPv4 {{ number(compression.current_extra_ipv4) }}；本次额外放行 IPv4 {{ number(compression.extra_ipv4) }}；最大连续额外地址数 {{ number(compression.max_extra_run) }}。旧残留计入风险，手工规则不抵扣。</p>
    <p>退出压缩：{{ !compression.pending_known ? '待复查状态未知' : compression.pending_review ? '关闭后待复查，旧放行仍可能残留' : '无待复查标记' }}；残留候选 {{ dataComplete ? number(compression.residual_rows) : '未知' }}；预留恢复 {{ compression.reserved_restored == null ? '未知' : compression.reserved_restored ? '当前快照已恢复' : '尚未恢复' }}。关闭开关不等于撤销云端放行。</p>
    <NAlert v-for="(b, i) in compression.blockers" :key="`b-${i}`" type="error">{{ b.Message }}</NAlert>
    <NAlert v-for="(b, i) in compression.warnings" :key="`w-${i}`" type="warning">{{ b.Message }}</NAlert>

    <p v-if="compression.extra_ipv4 == null || (compression.extra_ipv4 > 0 && !rangeCount)">范围明细未知</p>
    <p v-else-if="compression.extra_ipv4 === 0">无额外范围</p>
    <details v-else class="compression-ranges" data-testid="compression-risk-ranges" @toggle="onRangesToggle">
      <summary>{{ rangesIncomplete ? '查看已知额外范围' : '查看全部额外范围' }}（{{ number(rangeGroups.length) }} 个端口 / {{ number(rangeCount) }} 条）</summary>
      <div v-if="rangesOpen" class="compression-range-list" role="region" aria-label="按端口列出的额外放行范围" tabindex="0">
        <div v-for="risk in rangeGroups" :key="risk.Protocol + '/' + risk.Port">
          <b>{{ risk.Protocol }} / {{ risk.Port }}</b>
          <ul>
            <li v-for="(range, index) in risk.ranges" :key="index">{{ range }}</li>
          </ul>
        </div>
      </div>
    </details>
    <template v-if="compression.extra_ipv4 != null">
      <div v-for="risk in portRisks" :key="risk.Protocol + '/' + risk.Port">
        {{ risk.Protocol }} / {{ risk.Port }}：
        <template v-if="risk.ExtraIPv4 === 0 && risk.ranges">无额外地址</template>
        <template v-else>
          额外 {{ number(risk.ExtraIPv4) }}，最大连续 {{ number(risk.MaxExtraRun) }}。
          {{ risk.ranges ? `共 ${number(risk.ranges.length)} 条范围` : '范围明细未知' }}
        </template>
      </div>
    </template>
    <NDataTable v-if="compression.rows.length" :columns="columns" :data="compression.rows" :scroll-x="600" />
  </div>
</template>

<style scoped>
.compression-ranges > summary {
  cursor: pointer;
}

.compression-range-list {
  max-block-size: min(20rem, 50vh);
  overflow: auto;
  padding-inline: 0.75rem;
}

.compression-range-list ul {
  margin: 0 0 0.5rem;
  padding-inline-start: 1.5rem;
}
</style>
