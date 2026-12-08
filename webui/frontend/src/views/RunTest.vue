<script setup lang="ts">
// 模拟测试页（原「运行测试」页：移除连接测试 Tab 与双标签结构，路由 /dry-run）
// 连接测试能力保留在目标添加/编辑弹窗（POST /api/test-connection）
import { onUnmounted } from 'vue'
import { NButton, NSpace, useMessage } from 'naive-ui'
import DryRunResults from '../components/DryRunResults.vue'
import { useDryRun } from '../composables/useDryRun'

const message = useMessage()
let pageActive = true
onUnmounted(() => { pageActive = false })

const { status, loading, results, warnings, preflight, executionUnits, simulation, error, lastFinishedAt, run } = useDryRun()

async function runDryRun() {
  if (!pageActive || loading.value) return
  try {
    await run()
    if (!pageActive) return
    message.info('模拟测试请求完成，请查看结果与提示')
  } catch {
    if (!pageActive) return
    message.error(`模拟测试失败：${error.value}`)
  }
}
</script>

<template>
  <div>
    <h2>模拟测试</h2>
    <NSpace vertical>
      <!-- 说明文字：模拟测试语义与使用建议 -->
      <div style="font-size: 14px; color: #888; margin-bottom: 4px">
        模拟测试沿用当前 DNS 设置。EdgeOne 回源关闭时，已有有效绑定的站点会按启用状态模拟，并在结果中标注。模拟只读取数据，不会更改开关或云防火墙规则。
      </div>
      <NSpace align="center">
        <NButton type="primary" size="large" :loading="loading" @click="runDryRun">执行模拟测试</NButton>
        <span v-if="lastFinishedAt" style="font-size: 14px; color: #999">
          最近请求结束：{{ lastFinishedAt.toLocaleTimeString() }}
        </span>
      </NSpace>
      <DryRunResults
        :results="results"
        :warnings="warnings"
        :preflight="preflight"
        :execution-units="executionUnits"
        :simulation="simulation"
        :status="status"
        :error="error"
      />
    </NSpace>
  </div>
</template>
