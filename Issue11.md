# Issue11 — EdgeOne 回源与模拟测试 UI 问题记录

登记日期为 2026-12-08。每项记录页面及代码位置，并注明现有行为的直接原因或用户提出的疑问。

## I11-01 关闭 EdgeOne 回源同步后无法模拟 EdgeOne

- **位置**　「模拟测试」页（`/#/dry-run`）→「执行模拟测试」。代码入口为 `DryRun` 和 `previewEdgeOneData`。 [syncer.go](syncer/syncer.go) · [dryrun_edgeone.go](syncer/dryrun_edgeone.go)
- **原因**　模拟沿用现有的 `edgeone_enabled` 开关。关闭时 `previewEdgeOneData` 直接返回，目标分组也不纳入 EdgeOne 站点，因此即使已有站点绑定，也无法单独模拟 EdgeOne。 [target_group.go](syncer/target_group.go)

## I11-02 EdgeOne 页面缺少站点下单台主机的同步记录

- **位置**　「EdgeOne 回源」页（`/#/edgeone`）→「站点与目标绑定」和「站点运行状态」。对应站点卡片和 `coverageLabel`。 [EdgeOne.vue](webui/frontend/src/views/EdgeOne.vue)
- **原因**　绑定卡片只列出目标及配置，运行状态按站点汇总覆盖数，例如「覆盖 1/1」。页面无法查看某站点下某台绑定主机的具体同步情况或记录。

## I11-03 「待确认」的含义和触发条件不清楚

- **位置**　「EdgeOne 回源」页 →「站点运行状态」→「确认」。截图中同一行显示「覆盖 1/1」「待确认」「查询错误：无」，待更新版本显示「未知」。对应 `confirmationLabel`。 [EdgeOne.vue](webui/frontend/src/views/EdgeOne.vue)
- **原因**　前端对未命中「已生效」「已确认，等待生效」和「结果未知」的状态统一显示「待确认」，没有区分当前没有显示待更新版本和已有待更新版本但尚未确认。按现有流程，站点确认针对待更新版本，在正式同步中满足所有绑定目标的覆盖条件并重查版本和网段相符后才触发。截图不足以判断该站点何时会有确认动作。 [Build8 Step 10](Build8.md#step-10)

## I11-04 模拟测试直接展开完整 IP 范围

- **位置**　「模拟测试」页 →「执行单元」→「实例策略压缩」→ 协议和端口的额外 IPv4 范围。 [CompressionPreview.vue](webui/frontend/src/components/CompressionPreview.vue)
- **原因**　组件在每个端口的统计后直接用 `Ranges.join` 输出完整范围列表。地址段多时占据大量篇幅。用户要求此处不直接展示全部 IP 范围。

## I11-05 「有效规划：normal」提示含义不清楚

- **位置**　「模拟测试」页 →「执行单元」→「实例策略压缩」。原文为「有效规划：normal；仍需正式 S1/S2 回读与站点确认安全门。」 [CompressionPreview.vue](webui/frontend/src/components/CompressionPreview.vue)
- **原因**　组件直接显示压缩容量规划的内部模式 `normal`（常态容量模式），并附上正式同步回读和站点确认的术语。页面没有解释这些词，也没有说明这行提示对当前模拟结果意味着什么。 [compression.go](provider/compression.go)

## I11-06 压缩 CIDR 明细表展示位置与默认展开不合适

- **位置**　当前在「模拟测试」页 →「执行单元」→「实例策略压缩」，表头为「协议」「端口」「CIDR」「使用方式」「表示」。用户指定的展示位置为「EdgeOne 回源」页。 [DryRunResults.vue](webui/frontend/src/components/DryRunResults.vue) · [CompressionPreview.vue](webui/frontend/src/components/CompressionPreview.vue)
- **原因**　该表由模拟结果内的压缩预览组件渲染，只要有明细行就直接展开。用户要求在「EdgeOne 回源」页展示，并默认折叠。

## I11-07 模拟结果为空时仍渲染整张表格

- **位置**　「模拟测试」页 → 目标规则明细。截图中的「已由外部规则满足」和「待新增」仍显示表头和 `No Data` 空态。 [DryRunResults.vue](webui/frontend/src/components/DryRunResults.vue)
- **原因**　组件对这些明细区块直接渲染表格，空数组也传给表格组件。用户要求空内容直接显示「无变更」或「无数据」。

## I11-08 研究事项 · 简化模拟测试的用词与结果结构

- **位置**　「模拟测试」页（`/#/dry-run`）→ 结果总览、「执行单元」、目标规则明细和「实例策略压缩」。 [DryRunResults.vue](webui/frontend/src/components/DryRunResults.vue) · [CompressionPreview.vue](webui/frontend/src/components/CompressionPreview.vue)
- **原因**　「所需功能」「执行单元」「物理目标」「过渡期峰值」「清理候选」等用词沿用系统内部概念，用户需要先理解术语才能判断结果。页面依次展示统计、执行单元和目标规则明细，容量、覆盖状态和规则表又分布在不同区块，难以快速看清本次预计有哪些变化、哪些目标存在问题。
- **研究内容**　梳理结果页的标题、状态、提示和区块顺序，统一为简短、易懂的中文，去掉内部术语。研究如何让用户先看到按主机或安全组归纳的结果，快速知道预计新增哪些规则、哪些规则可能清理、有没有问题及其原因。需要时再查看容量、压缩和规则明细。文案应清楚区分模拟预计、数据不足和正式同步后的实际结果。

## I11-09 检查云资源「别名」的含义与展示方式

- **位置**　「EdgeOne 回源」页（`/#/edgeone`）→「删除 EdgeOne TAG 规则」→ 目标下拉列表。对应标识应能在「云资源管理」页（`/#/targets`）看到。 [EdgeOneCleanup.vue](webui/frontend/src/components/EdgeOneCleanup.vue) · [Targets.vue](webui/frontend/src/views/Targets.vue)
- **现象与原因**　下拉列表显示「别名 #1」。组件直接把本地目标 ID（`t.id`）拼成「别名 #编号」，容易让用户以为这是可编辑的资源名称。
- **待检查**　核对本地目标 ID 的生成方式、一个云实例或安全组对应多条本地记录时的展示方式，以及云资源管理和各处目标选择如何显示同一个标识。
- **待决策**　检查后提交几种可比较的方案，至少包含直接展示自增 ID、由用户自定义名称两种方向。说明每种方案在云资源管理和目标选择中的显示效果、现有记录如何显示，以及是否涉及数据变更，交由用户选定后再实施。
