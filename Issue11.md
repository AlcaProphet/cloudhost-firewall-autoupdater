# Issue11 — EdgeOne 回源与模拟测试 UI 问题记录

登记日期为 2026-12-08。每项记录页面及代码位置，并注明现有行为的直接原因或用户提出的疑问。

> **提交摘要更正（2026-12-08 独立核验后）。** 提交 `6b14b6f` 的摘要写「I11-01～I11-08 共 8 项研究记录」并只逐项写到 I11-08，但该提交实际同时收录 I11-09 的研究记录与用户裁决 A；本文件不改写提交历史，差异已在 I11-09「回写核对」及仓库外独立核验报告 `Issue11-verification-2026-12-08.md` 中登记。

<a id="i11-implementation-order"></a>

## 跨条目实施顺序与分工

以下安排用于后续实施和验收。以 [I11-01 已实施行为](#i11-01-implementation)为基线，各节研究数据与旧夹具按取证时的行为阅读。

| 实施线 | 顺序与交付边界 |
| --- | --- |
| 目标标签与站点状态 | I11-02 已实现逐物理目标覆盖、原因和两页共用的覆盖摘要，并落实云资源管理的「目标记录 ID」列。I11-03 已实现两页共用的确认状态与查询摘要，以及 EdgeOne 页的查询、确认和过渡说明。[I11-09 已补齐清理、域名规则、压缩提示与仪表盘](#i11-09-implementation)。 |
| 模拟页压缩摘要 | 已依次落实 [I11-05 的状态和告警](#i11-05-implementation) 与 [I11-04 的额外放行范围折叠](#i11-04-implementation)。每个有已知范围的实例提供一个入口，展开后按协议和端口显示。I11-08 在资源卡里复用同一压缩摘要。 |
| 模拟页结果结构 | [I11-07 已独立实施](#i11-07-implementation)，在现有目标卡片内展示规则空态。I11-08 首版在资源卡的规则明细沿用同一语义，并消费 I11-01 的 `simulation`、warning 和站点证据，采用 I11-09 标签。 |
| 压缩 CIDR 明细迁移 | [I11-06 已实施](#i11-06-implementation)。EdgeOne 页按实例显式测算 CIDR 明细，模拟页通过链接进入。I11-08 复用现有压缩摘要和额外放行范围入口。 |

I11-08 首版已在 `beta` 工作树实施。模拟页首层按云资源分组，模拟响应增补按资源去重的「平台不支持」数量与主计划新增受限标记。 [I11-08 实施与验证](#i11-08-implementation)

## I11-01 关闭 EdgeOne 回源同步后无法模拟 EdgeOne

- **位置**　「模拟测试」页（`/#/dry-run`）→「执行模拟测试」。代码入口为 `DryRun` 和 `previewEdgeOneData`。 [syncer.go](syncer/syncer.go) · [dryrun_edgeone.go](syncer/dryrun_edgeone.go)
- **原因**　模拟沿用现有的 `edgeone_enabled` 开关。关闭时 `previewEdgeOneData` 直接返回，目标分组也不纳入 EdgeOne 站点，因此即使已有站点绑定，也无法单独模拟 EdgeOne。 [target_group.go](syncer/target_group.go)
- **实施状态**　已按「有有效绑定自动纳入 + 沿用当前 DNS 设置」完成本地修复。预检阻断保留规划数字，页面标注仅供参考。以下研究记录保留实施前的代码与测试结果。 [实施与验证](#i11-01-implementation)

### I11-01 研究记录（2026-12-08）

#### 研究基线与范围

- 分支 `beta`，HEAD `cd0375bb12745e1ee5fabc3fee85183c48327c71`；相对本地 `origin/beta` ahead 1。研究开始时工作树与暂存区干净，没有需要保留的用户未提交改动；本轮仓库内最终只修改 `Issue11.md`。
- 本机 Go `1.27.4 darwin/arm64`，Node `26.7.0`，npm `11.19.0`。新增 Go 验证均在仓库外 `/tmp/i1101/` 编写，通过 `go test -overlay` 加载进 `syncer` 测试包；前端只运行既有用例。没有改产品代码、测试源码、依赖、配置或数据库，没有运行产品构建、镜像、提交或部署。
- Go 测试只使用内存替身、临时 SQLite 和纯函数，没有对真实腾讯云、真实 EdgeOne 版本确认接口、真实防火墙、真实 DNS 上游或真实业务数据库执行写入；前端只运行既有模板夹具。下文明确区分「实测」「静态推导」「历史证据」「未验证」。

#### 结论摘要

1. 当前现象不是 TEO 客户端或缓存故障，而是 Dry Run 复用了正式同步的「按启用来源派发」结构：`previewEdgeOneData`、`targetGroups`、`previewDNS`、`previewPreflight`、`coverageOnlyTagForState`、压缩假设和结果字段都从 `RuntimeConfig.EdgeOneEnabled` 取值。关闭 EdgeOne 时，绑定站点在模拟中根本不存在。
2. 该行为从 Build8 Step 8～12 首次实现起就存在，后续提交没有改变这些门，属于既定的「按启用来源模拟」实现，不是后续行为回归。既有合同没有明确覆盖「EdgeOne 关闭但已有站点绑定」的预览需求；这是历史记录未覆盖的产品需求。
3. 只放开站点查询而不切换 Dry Run 的来源语义，会得到「站点可见、但 TAG、清理、预检、压缩仍按停用来源计算」的混合结果，比不显示更危险；不能作为修复候选。
4. 用户裁决：**有有效站点绑定就自动纳入预览（方案 B）**；预览按**当前 DNS 配置 + 假设 EdgeOne 启用（双源合并口径 A）**计算。该裁决只确定研究语义，后续实施需要单独授权。
5. 由于方案 B 会改变默认模拟结果，实施必须同时提供明确的「实际开关关闭、本次按假设启用」标识、旧客户端可读的 warning、数据不完整/未模拟/无变更三态区分，以及「预览不写正式状态」的回归断言。

#### 一、客户端到后端的实际链路

1. 「模拟测试」页 `RunTest.vue` 的「执行模拟测试」调用 `useDryRun.run()`；页面说明文字只写「按当前云资源目标与域名规则计算变更预览」，没有提到 EdgeOne 站点。 [RunTest.vue](webui/frontend/src/views/RunTest.vue)
2. `useDryRun.ts` 固定发送 `POST /api/sync/dryrun`，**没有请求体或查询参数**；它只把响应的 `results`、`warnings`、`preflight`、`execution_units` 放入页面。 [useDryRun.ts](webui/frontend/src/composables/useDryRun.ts)
3. `handleSyncDryRun` 不解析请求体；`Syncer == nil` 返回 503，`ErrDryRunInProgress` 返回 409，其他错误返回 500，成功把 `DryRunResponse` 原样 JSON 写出。 [sync.go](webui/api/sync.go)
4. `Syncer.DryRun` 只在入口取一次 `s.runtime.Snapshot()`，后续全部使用该不可变快照；它不读取请求级配置，也不受 `sync_enabled` 总暂停限制。 [syncer.go](syncer/syncer.go)
5. 因此「客户端传了什么」的答案是：**没有传任何来源选择**；「后端取了哪一份运行配置」的答案是：**进程当前发布的完整 RuntimeConfig 快照**，其中 `dns_enabled`、`edgeone_enabled` 和 `sync_enabled` 共同决定模拟能做什么。

#### 二、三个开关对模拟与正式同步的影响

| 开关 | 对 Dry Run 的影响 | 对正式同步的影响 |
| --- | --- | --- |
| `sync_enabled=false` | 不阻止 Dry Run；仍按已启用来源解析/查询并生成预览 | 暂停期间不接收新的定时/触发轮；恢复后立即起轮；已准入轮按既有收尾 |
| `dns_enabled=false` | `targetGroups` 不纳入 DomainRules；`previewDNS` 不解析；DNS TAG 在 EdgeOne 启用时成为只读 coverage-only | DNS 来源不派发；仅 EdgeOne 到期时只写 EdgeOne TAG |
| `edgeone_enabled=false` | `previewEdgeOneData` 提前返回；`targetGroups` 不纳入站点；`previewDNS` 不执行；预检为单源；站点确认/缓存全部不参与；本次无法模拟 EdgeOne | EdgeOne 来源不派发、不确认；站点绑定与凭据保留；正式缓存保留；重新启用后按到期/首次启用规则强制查询或失败回退有效缓存 |

实测（`TestI1101PauseAndBothDisabledMatrix`）：

- 总暂停但 EdgeOne 已开：TEO 查询 1 次、S0 1 次、站点 1 个、预计新增 1；Dry Run 不因总暂停停止。
- EdgeOne 关闭但 DNS 已开：TEO 0 次、S0 1 次、站点 0 个、预计新增 0；只生成 DNS 计划。
- 两来源均关闭：TEO 0 次、S0 0 次、站点 0 个、预计新增 0；每个目标只得到空骨架。

正式同步的门控位置：`Run` 的启动/定时/触发/恢复只调度已启用来源；`runScheduledRound` 再次执行 `dnsDue = dnsDue && DNSFeatureEnabled()`、`edgeDue = edgeDue && EdgeOneEnabled`，只有预检准入且到期的来源进入写入。Dry Run 与这条门控分离，这是既有设计。 [syncer.go](syncer/syncer.go) · [edgeone_round.go](syncer/edgeone_round.go)

#### 三、已证实的根因与代码位置

1. **站点数据提前返回**：`previewEdgeOneData` 在 `state == nil || !state.Config.EdgeOneEnabled` 时直接返回空 map；既不读 TEO，也不读正式缓存、过渡记录，更不会产生站点版本。 [dryrun_edgeone.go](syncer/dryrun_edgeone.go)
2. **物理目标分组排除站点**：`targetGroups` 只在 `state.Config.EdgeOneEnabled` 为真时调用 `SelectEdgeOneSitesForIdentity`；关闭时每个 `targetGroup.sites` 为空。 [target_group.go](syncer/target_group.go)
3. **DNS 预览依赖 EdgeOne 开关**：`DryRun` 只在 `state.Config.EdgeOneEnabled` 时调用 `previewDNS`；关闭时走 DNS-only 的逐目标 `resolveTargetRules`，全局 `dnsData.addresses` 为空。该分支本身不写熔断器、不发事件，但它让「只改站点查询」无法获得双源预检所需的 DNS 地址。 [syncer.go](syncer/syncer.go) · [target.go](syncer/target.go)
4. **预检按当前开关取来源**：`previewPreflight` 把 `DNSEnabled`、`EdgeOneEnabled` 直接取自运行配置；关闭时进入 `single_source` 分支，`DecideAdmission` 返回 `EdgeOne=false`。即使传入完整站点网段，也不会做双源重叠判定，已知冲突只作为单源提示。 [dryrun_edgeone.go](syncer/dryrun_edgeone.go) · [preflight.go](syncer/preflight.go)
5. **停用 TAG 只读化**：`coverageOnlyTagForState` 在「DNS 开、EdgeOne 关」时返回 `EdgeOneTag`。规划器把该 TAG 下的精确等价规则归入 `external`，不计 owned、不报跨 TAG 冲突、不产生清理候选。 [target.go](syncer/target.go) · [plan.go](provider/plan.go)
6. **执行来源不活跃**：`DryRun` 用 `outcome.Admission.DNS/EdgeOne` 填充 `dnsActive/edgeActive`；关闭时 `edgeActive=false`。它影响压缩规划（关闭态「假设启用」需要 `exec.edgeActive`）、`filterBaseCleanup` 的 EdgeOne 归属过滤和清理可删集合。 [syncer.go](syncer/syncer.go) · [compression.go](syncer/compression.go)
7. **结果字段为空**：`DryRunResult.EdgeOneSites`、`DryRunExecutionUnit.Sites`、`ProtectedCIDRs` 都来自被清空的站点集合；`edgePreviewComplete` 对空站点集合返回 true，因此单元 `data_complete` 仍为 true。 [dryrun_edgeone.go](syncer/dryrun_edgeone.go) · [syncer.go](syncer/syncer.go)
8. **页面把「未模拟」显示成「无适用规则」**：`DryRunResults.vue` 用 `domains.length || edgeone_sites.length` 判断是否有适用来源；两者都为空时显示「无适用规则」，并提示「当前没有适用于此目标的域名规则或 EdgeOne 站点；正式同步将跳过此目标」。在已绑定站点但开关关闭时，这句话与配置事实不符。 [DryRunResults.vue](webui/frontend/src/components/DryRunResults.vue)

#### 四、只放开站点查询会得到什么（实测组件级推导）

为避免把「可见」误当成「已按 EdgeOne 启用模拟」，本轮用现有生产纯函数做了组件级对照，而不是实现候选修复：

- 同一份 S0、站点和 DNS 规则下，双源规划（`EdgeOneTag=edgeone`、`CoverageOnlyTag=""`）得到 owned 2、external 0、清理候选 1、可删 1；只把 Dry Run 的站点输入放开、但保留停用来源语义（`EdgeOneTag=edgeone`、`CoverageOnlyTag=edgeone`）时，得到 owned 1、external 1、清理候选 0。实测见 `TestI1101PartialLooseningKeepsDisabledSemantics`。
- `filterBaseCleanup` 在 `allowEdge=false` 时把 EdgeOne TAG 候选全部排除；`allowEdge=true` 时才保留 1 条。即「站点在结果里出现」并不等于「EdgeOne 清理参与预览」。
- `DecideAdmission` 在 `EdgeOneEnabled=false` 时只放行 DNS，即使输入带有完整 EdgeOne 网段和已证明重叠也不会准入 EdgeOne；双开重叠才同时阻断两侧。实测同上。
- 只放开站点查询仍会：跳过 `previewDNS` 的全局地址收集（DNS 地址只存在于逐目标计划输入，不进入全局预检）、使用单源预检、把 EdgeOne TAG 当只读外部覆盖、跳过跨 TAG 冲突、跳过压缩「假设启用」测算，并让 `edgeActive=false`。

因此，若只改 `previewEdgeOneData` 和 `targetGroups`，用户会看到站点和版本，却得到一个**按停用来源语义计算**的计划：EdgeOne 现有规则显示为「外部满足」，清理候选消失，DNS 地址落入回源网段也不会阻断。这比当前「什么都不显示」更容易误导。任何关闭态预览都必须把 Dry Run 的**有效来源状态**整体切到假设状态，而不是只放开某一个查询。

#### 五、关闭后的绑定、凭据、缓存与可见性

**绑定与凭据保留（实测）**

- 临时 SQLite 测试先写入目标、站点、`tc_access_id`/`tc_access_key` 和 `edgeone_enabled=true`，再只把 `edgeone_enabled` 改为 false：重新加载后站点仍为 1 条、绑定目标仍存在、凭据仍为原值，`BuildRuntimeState` 仍构造非 nil 的 TEO 客户端。见 `TestI1101DisableKeepsSitesAndCredentials`。
- 站点加载走 `edgeone_sites`/`edgeone_site_targets`，与开关键无关；EdgeOne 页也始终读取并显示站点列表和运行状态，开关只提交设置。 [store_edgeone.go](config/store_edgeone.go) · [EdgeOne.vue](webui/frontend/src/views/EdgeOne.vue)
- `TEO` 客户端在 `BuildRuntimeState` 中无条件构造，不依赖 `edgeone_enabled`；正式查询和确认在各自来源被调度时才使用。 [state.go](syncer/state.go)

**缓存何时可复用（实测）**

- Dry Run 启用且正式缓存有效：TEO Describe 0 次，站点版本从缓存回显；Dry Run 结束后 `edgeCache` 仍为空（Dry Run 不写缓存）。
- 缓存过期：TEO Describe 1 次，走只读 `DescribeOriginACL`；Dry Run 仍不写缓存。
- 关闭 EdgeOne：即使缓存有效，Dry Run 也完全不读取站点，Describe 仍为 0 次，站点为空。见 `TestI1101CacheReuseAndInvalidation`。
- 正式轮在 EdgeOne 到期/首次启用/新站点/手动/恢复时 `force=true` 必须实际查询；查询失败但缓存仍在有效期时，可复用最后成功快照并记录查询错误；仅 DNS 到期时可以复用有效缓存。缓存失效条件包括站点身份、凭据指纹、间隔、已观察到的计划切换时间。 [edgeone_round.go](syncer/edgeone_round.go)
- 关闭不会清空正式缓存；重新启用走首次启用/到期标记，先强制查询，失败才按有效缓存回退。该段为静态推导，未在真实进程切换中验证。

**不同输入状态下页面/API 能看到什么**

| 情况 | Dry Run API 结果 | 页面可见性 |
| --- | --- | --- |
| EdgeOne 关闭 + 有绑定 | TEO 0；`results[].edgeone_sites=[]`；`execution_units[].sites=[]`；无 warning；`preflight.state=single_source`，`edgeone_complete=true` | 若目标还有 DNS 规则，只显示 DNS；若无 DNS 规则，显示「无适用规则」和「没有适用于此目标的域名规则或 EdgeOne 站点」；看不到「已跳过 EdgeOne」 |
| EdgeOne 关闭 + 无绑定 | 与上一行完全相同（已用深比较断言） | 同上 |
| 有站点但绑定目标不存在 | 当前实现仍会 TEO 查询 1 次；目标结果/单元中没有站点；无 warning；`edgeone_complete=true` | 看不到该站点已配置但未生效；也无查询提示 |
| EdgeOne 启用 + TEO 未接线 | 站点回显但 `data_complete=false`，站点原因 `snapshot_unavailable`；`edgeone_complete=false`；无顶层 warning | 站点行显示「数据不完整（snapshot_unavailable）」；无法看到具体错误文本 |
| EdgeOne 启用 + 缺凭据/权限失败 | 同 `TEO 未接线`；TEO 查询 1 次，无确认 | 只能看到 `snapshot_unavailable`；`DryRunSite` 不输出 `safeTEOErrorText` 的安全分类/消息 |
| EdgeOne 启用 + 查询失败/网络失败 | 同缺凭据；`data_complete=false` | 同上；正式状态 API 的 `last_query_error` 只来自正式轮，不来自 Dry Run |
| EdgeOne 启用 + 快照不完整 | `data_complete=false`，原因 `snapshot_incomplete`；已知版本仍尽可能回显 | 站点行显示不完整原因；顶层无 warning |
| EdgeOne 启用 + 数据完整且无新增 | 站点/版本完整，`planned_add=0`；无 warning | 显示站点和 0；与「未模拟」的区别只在 `sites` 是否存在 |

补充实测：

- `TestI1101SwitchGateColdPreview`：冷缓存启用时 TEO Describe 1、S0 1、站点 1、预计新增 1；关闭时 Describe 0、S0 0（无 DNS 规则）、站点 0、预计新增 0、`data_complete=true`、`warnings=[]`、`preflight.edgeone_complete=true`。
- `TestI1101DisabledWithBindingLooksLikeNoBinding`：关闭 + 已绑定与无站点的 `results`、`execution_units`、`preflight`、`warnings` 深比较相等。`handleSyncDryRun` 只序列化该响应、不追加来源字段，因此 Syncer 层深比较相等即 HTTP JSON 主体相等（响应头除外）；前端又只看 `domains`/`edgeone_sites`，两者会渲染成同一结果。
- `TestI1101IncompleteInputsNeverLookLikeSuccess`：TEO 未接线/权限失败/快照不完整都显示 `data_complete=false`；未绑定站点仍查询一次 TEO；无顶层 warning。

#### 六、设计合同与历史对照

**这不是后续回归**

- `targetGroups` 的站点门在 Build8 Step 8～10 实施提交 `76241cc` 引入；`previewEdgeOneData`、`previewDNS` 与 `DryRun` 的来源门在 Build8 Step 11～15 实施提交 `b3ccb6b` 引入。`git log -S` 显示这些行此后没有再次被改写。 [Build8 Step 8](Build8.md#step-8) · [Build8 Step 12](Build8.md#step-12)
- 当前实现是「按有效/启用来源生成有效计划」的直接结果：正式同步用 `targetGroups` 和 `activeTargetGroups` 按到期来源派发，Dry Run 复用同一分组；它保证预览不会展示正式同步当前不会写入的来源。

**既有条文能支持什么、不能支持什么**

- [AGENTS.md](AGENTS.md) 的 Build8 Step 12 合同要求 Dry Run 保留 `results`、新增 `preflight` 与 `execution_units`，复用有效正式 EdgeOne 缓存、无缓存时只读 `DescribeOriginACL`，且不写缓存/站点状态/冲突表/过渡表/调度/熔断，不 Create/Delete/Confirm，不发事件。该条没有说「关闭态也要模拟」，也没有说「关闭态必须跳过」。
- Build8 Step 12 的实施顺序写「按配置准备两种来源」「只有需要预览时读取云快照」，最小矩阵列的是「仅 DNS、仅 EdgeOne、两项同时启用、已暂停和查询不完整」；这里的「仅 EdgeOne」在测试与合同中指 EdgeOne 启用、DNS 关闭。 [Build8 Step 12](Build8.md#step-12)
- [Design6.md](Design6.md) 写「模拟测试显示两项功能的有效计划」，并把 Dry Run 描述为复用当前运行记录和 S0；这支持当前「按启用来源」的选择，但没有覆盖关闭+已绑定的组合。
- Build9 Step 3 要求 Dry Run 与正式共用纯规划、容量和风险检查，关闭压缩时显示「假设启用」测算；当前关闭 EdgeOne 时连 `exec.edgeActive` 都为 false，连这部分测算也不会出现。 [Build9 Step 3](Build9.md#step-3)
- Build9 Step 8 的真实云只读模拟样本是「EdgeOne 关闭且无站点绑定，运行口径为 DNS」；它只证明关闭+无站点，没有证明关闭+有站点。 [Build9 Step 8](Build9.md#step-8)

**结论**

- 当前行为来自既定的「按启用来源模拟」，不是回归；代码实现与「有效计划」措辞一致。
- 既有合同没有明确授权或禁止关闭态预览；「先绑定、先模拟、再启用」的产品需求没有历史记录覆盖。因此是否需要改变不能仅由合同推出，需要用户裁决；用户已选择改变（方案 B）。
- 由于方案 B 会改变默认请求的可见结果，它不是单纯修 bug，而是一次有意的产品语义变更；必须用假设标识和回归测试保护。
- 若维持现状，需要证据证明「关闭态预览会误导用户或带来不可接受风险」；若要改变，需要证据证明预览只读、不改变正式状态（本轮已提供），用户接受默认语义变化（已裁决），以及旧客户端/页面兼容（实施后验证）。

#### 七、方案比较

| 方向 | 页面/API 行为 | 默认请求与旧客户端 | 主要改动 | 需求覆盖 | 主要风险 |
| --- | --- | --- | --- | --- | --- |
| 1. 显式单次预览 | 模拟页增加「预览已关闭的 EdgeOne」；仅本次请求带 `preview_edgeone`；结果标注假设 | 默认完全不变；旧客户端无影响 | API 可选请求体、DryRun 选项、前端控件、假设字段 | 覆盖；用户可控 | 多一步操作；需要新 UI/请求契约 |
| 2. 有绑定即自动纳入（用户选择） | 默认模拟自动包含有效绑定；页面始终标注「实际关闭、按假设启用」 | 默认结果改变；旧前端仍能渲染站点但不知道是假设，需同版本前端 + warning 兜底 | 有效绑定判定、预览状态副本、假设字段、warning、前端文案 | 覆盖；无需操作 | 默认语义变化、TEO 查询/耗时增加、旧客户端误解 |
| 3. 保留语义 + 提示 | 只增加「已关闭，本次未模拟；已配置 N 个站点」 | 默认响应只增字段/提示，行为不变 | 响应字段、前端提示 | 不覆盖预览能力；只消除误读 | 不能满足用户需求；低风险 |

> 术语说明：本节表格用方案 1/2/3 编号；用户裁决使用「触发方式 B、计算口径 A」。表内「方案 2」即用户选项 B；「双源合并」即计算口径 A。

**方案 1 的具体路径（未选择，供对照）**

1. `POST /api/sync/dryrun` 接受可选严格 JSON，例如 `{"preview_edgeone": true}`；空 body 保持现状；未知字段/ malformed 返回 400；请求体有界读取。`handleSyncDryRun` 只把选项转为 `DryRunOptions`，不改变 `Syncer` 接口。
2. `Syncer` 新增 `DryRunWithOptions`；`DryRun()` 以零选项调用它，保持现有 API 兼容。选项只影响本次调用的局部状态副本，不调用 `ApplyState`、不写设置。
3. 前端 `useDryRun.run(options)` 与 `RunTest.vue` 控件；`DryRunResults.vue` 增加假设横幅。 [useDryRun.ts](webui/frontend/src/composables/useDryRun.ts) · [RunTest.vue](webui/frontend/src/views/RunTest.vue) · [DryRunResults.vue](webui/frontend/src/components/DryRunResults.vue)
4. 拟涉及：`webui/api/sync.go`（请求体严格解码）、`syncer/syncer.go`（`DryRunWithOptions`/响应字段）、`syncer/dryrun_edgeone.go`（站点错误/缓存元数据）、`useDryRun.ts`、`RunTest.vue`、`DryRunResults.vue`、`types.ts`；测试与方案 2 共用。
5. 最小验收：空 body 与当前响应等价；显式请求得到站点/计划/假设；开关和正式状态不变；无云写/确认/事件。
6. 风险：用户可能忘记勾选；API 请求体成为新契约；默认路径不受影响。

**方案 3 的具体路径（未选择，供对照）**

1. `DryRunResponse` 增加 `simulation` 或 `skipped_sources`：记录 `edgeone_configured_sites`、`edgeone_simulated=false`、`skip_reason="edgeone_disabled"`；不查询 TEO。
2. `DryRunResults.vue` 在目标无 `domains`/`edgeone_sites` 时优先显示「EdgeOne 已关闭，本次未模拟」；只有确实没有绑定且没有规则时才显示「无适用规则」。
3. 拟涉及：`syncer/syncer.go`（`DryRunResponse` 的 `simulation`/`skipped_sources`）、`webui/frontend/src/types.ts`、`DryRunResults.vue`；后端不新增查询路径。
4. 最小验收：关闭+有绑定显示跳过原因和站点数；关闭+无绑定仍显示无适用规则；TEO 0 次；默认行为不变。
5. 风险：低；但不满足「关闭时也能模拟」，只能作为方案 2 的补充提示。

**方案 2 的关闭态两种计算口径（用户选择 A：双源合并）**

用一个 DNS 与 EdgeOne 共用同一物理目标的例子（ECS，目标绑定 `home.example`，站点 `zone-a` 当前 `203.0.113.0/24`、待更新 `198.51.100.0/24`；S0 含 `[auto-dns] 192.0.2.10/32`、`[edgeone] 203.0.113.0/24`、陈旧的 `[edgeone] 10.0.0.0/8`；另有新 DNS 规则指向未写入的 `198.51.100.20/32`）：

| 指标 | 当前（EdgeOne 关，DNS 开） | 方案 2 + 双源合并（假设 EdgeOne 开） | 方案 2 + 仅 EdgeOne（假设 DNS 关） |
| --- | --- | --- | --- |
| TEO 查询 / S0 读取 | 0 / 1 | 1 / 1 | 1 / 1 |
| 站点版本 | 无 | 当前/待更新均回显 | 同左 |
| TAG 归属 | EdgeOne TAG 只读 external；DNS owned | DNS 与 EdgeOne TAG 都是 owned；共享 key 按双 TAG 规则 | EdgeOne owned；DNS TAG external |
| 地址重叠 | 不做 | 解析 DNS，DNS 地址落入回源网段即 `overlap`，阻断两侧 | 不解析 DNS，不做重叠判定，可能漏报 |
| 预计新增 / 过渡期峰值 | DNS 新增 1 / 峰值 4 | DNS 1 + EdgeOne 1 = 2 / 峰值 5 | EdgeOne 1 / 峰值 4 |
| 清理候选 / 可删 | 0 / 0 | 1 / 0（待更新前缀未覆盖时清理冻结；稳态时 1/1） | 1 / 0（同上；稳态 1/1） |
| 覆盖与容量 | 仅 DNS | 双源完整预检、双 TAG 覆盖 | 只含 EdgeOne；DNS 新增不占容量 |

数值来自 `TestI1101AddsAndPeakDependOnAssumedSource`、`TestI1101TAGOwnershipAndCleanupSkipped`、`TestI1101OverlapOnlyCheckedInCombinedAssumption`。其中「稳态」指站点没有待更新前缀且当前前缀已在 S0 覆盖；有待更新前缀时 `coverage_ready=false`，清理被冻结。峰值与表内新增来自同一携带陈旧 EdgeOne 规则的 fixture。该示例是 ECS，不涉及压缩；Lighthouse 压缩的 `other_new_rows` 分配为静态推导，本轮未用 Lighthouse 双源计划逐项对照。

同一例子下，双源合并与仅 EdgeOne 的关键差异：

- 地址冲突：把 DNS 地址改为 `203.0.113.10`（落入当前回源 `/24`）后，双源合并实测 `preflight.state=overlap`，`Conflict` 为 `203.0.113.10 → 203.0.113.0/24`；仅 EdgeOne 仍是 `single_source`，不会提示该冲突，仍给出可删除候选。
- TAG 归属与覆盖：双源下 EdgeOne 当前规则可计 owned；仅 EdgeOne 下 DNS TAG 规则按 coverage-only external，若恰好有精确等价 key，会被当成外部满足而不是 owned/冲突。
- 预计新增与容量：双源把 DNS 新增计入峰值，仅 EdgeOne 不计；压缩的 `other_new_rows`、常态预算和「假设启用」测算也随之不同。
- 清理候选：双源按两个 owned TAG 的既有清理安全门；仅 EdgeOne 把 DNS TAG 规则排除出清理，可能漏掉用户预期之外的残留。
- 结论：若目标是回答「现在打开 EdgeOne 后正式轮会做什么」，应选双源合并；若只想看 EdgeOne TAG 自身的规则，可选仅 EdgeOne，但必须明确它不检查 DNS 冲突。用户已选择双源合并。

#### 八、用户裁决

2026-12-08 用户在本轮研究中选择：

1. **触发方式：B. 有有效站点绑定就自动纳入**。不新增「是否预览已关闭 EdgeOne」的请求开关；默认模拟在存在可用绑定时按假设启用计算。
2. **计算口径：A. 结合当前 DNS 配置，假设 EdgeOne 启用**。不采用「只看 EdgeOne」的单源口径。

此前研究推荐的是方案 1（显式单次预览）+ 双源合并，理由是默认行为和旧客户端完全不变、TEO 查询由用户显式触发；用户选择方案 2，意味着接受默认模拟语义变化，以换取「无需额外操作、有绑定就应看到 EdgeOne 影响」。实施时必须用假设标识、warning 和同版本前端来抵消误读风险；本记录保留推荐与裁决的差异，不把方案 2 写成无风险。

裁决只代表研究结论；本轮没有实现、没有提交候选修复，后续实施需要单独授权。

#### 九、按裁决的实施路径（方案 2 + 双源合并）

**1. 有效绑定的判定**

- 站点至少满足：`ZoneID` 去空白后非空；`TargetIDs` 中至少有一个 ID 存在于当前 `RuntimeConfig.Targets`，且该目标能按 `TargetIdentity` 归并到 Provider。
- 只要存在至少一个有效绑定，就把本次 Dry Run 的有效 `EdgeOneEnabled` 设为 true；不能因为 TEO 未接线、凭据缺失或查询失败而取消假设——这些情况应产生「不完整预览」，而不是静默退回「未模拟」。
- 只配置了站点但没有任何有效目标绑定时，不假设启用；保留当前行为，并增加明确提示（「已配置 N 个站点，但没有有效目标绑定，本次未模拟」）。
- 无站点配置时不提示、不查询，保持现状。
- 该判定只用于本次模拟，不修改配置、不写 SQLite、不调用 `ApplyState`。

**2. 后端状态副本**

- 新增类似 `dryRunPreviewState(state *RuntimeState) (*RuntimeState, DryRunSimulation)` 的内部函数：
  - `next := *state`；`next.Config = state.Config.DeepCopy()`；仅在需要假设时设置 `next.Config.EdgeOneEnabled = true`；DNS 保持当前配置（用户口径 A）。
  - 不复制或替换 `TEO`、`Providers`、`Resolver`、`Pool`；它们只被只读使用。
  - 除既有 `s.dryRunNextRead` 的本轮读取冷却外，不修改任何运行状态；不写 `s.runtime`、`s.edgeCache`、`s.edgeStatus`、`s.preflight`、`s.lastRound`。
- `DryRun` 内部全部改用这个 `preview` 快照：`previewEdgeOneData`、`previewDNS`、`targetGroups`、`previewPreflight`、`coverageOnlyTagForState`、`compressionContextFor`、`edgePreviewComplete`、`dryRunSites`。这样不需要在每个函数里再散落一套“假设开关”，也不会出现「站点进来了但预检/压缩仍按关闭」的混合状态。
- 如果 `EdgeOneEnabled` 本来就为 true，不产生假设，行为与今天一致。
- 预览状态只在本函数栈内存在；不得保存到 `RuntimeState` 或任何全局变量。

**3. 响应字段**

建议新增顶部 `simulation`（始终存在，旧客户端忽略）：

```json
{
  "mode": "assumed_edgeone",
  "actual_edgeone_enabled": false,
  "assumed_edgeone_enabled": true,
  "dns_source": "current",
  "reason": "configured_edgeone_binding",
  "configured_sites": 1,
  "valid_bindings": 1
}
```

- `mode`：`current` / `assumed_edgeone` / `skipped_no_valid_binding`。
- `assumed_edgeone_enabled` 只有在本次实际按假设计算时为 true；`actual_edgeone_enabled` 取真实运行配置。
- `warnings` 同步追加一条旧前端也能显示的安全文案，例如「EdgeOne 当前关闭，本次按已启用假设预览；不会改变实际开关，也不代表正式同步会执行」。
- `DryRunSite` 增加 `error`（`safeTEOErrorText` 的安全文本）、`observed_at`、`data_source`（`cache`/`query`）和 `reused`；这样「缺凭据/查询失败/缓存命中」不再只剩一个 `snapshot_unavailable`。
- 不改变已有字段类型；`results`、`warnings`、`execution_units` 及目标/单元数组继续保持非 null。

**4. 页面行为**

- 不增加触发控件（方案 B）；`RunTest.vue` 的说明改为「按当前 DNS 配置与已启用/已绑定 EdgeOne 来源计算变更预览」，并说明关闭态会在结果中标注假设。
- `DryRunResults.vue` 顶部显示假设横幅：实际开关、本次假设、DNS 口径、不会写入云端；同时保留旧 `warnings` 展示。
- 预计覆盖、预计容量、过渡期峰值、清理候选、可删除候选全部属于模拟结果：页面继续使用「预计/候选/满足安全门后可清理」措辞；在假设模式下再加「本次假设」标签。
- 数据不完整时，顶部显示阻断性提示，不再让统计条里的 0 看起来像「没有变更」；站点行显示 `error`/`observed_at`/`data_source`。无有效绑定时显示「已配置但未模拟」，不要再显示成「没有适用于此目标的 EdgeOne 站点」。
- 对于「已模拟且没有预计变更」，保留站点行、数据完整标志和 0 新增；与「未模拟」「数据不完整」在文案和字段上都可区分。

**5. 与正式运行隔离**

- 预览状态副本不写设置、不写 SQLite、不写正式缓存/站点状态/冲突表/过渡表/压缩待复查、不重置调度、不改熔断器、不发同步事件、不 Create/Delete/Confirm、不生成站点证明。
- 正式运行仍由 `Run`/`runScheduledRound` 的「启用 + 到期 + 预检准入 + 安全门」决定；`edgeone_enabled=false` 时正式轮不会因为一次 Dry Run 而变成启用。
- 站点确认仍只能在正式轮中、由完整覆盖证明和重查版本触发；Dry Run 不提供「模拟确认」结果。
- 清理候选仍只是预览；自动删除仍必须满足正式 TAG 归属、S1 覆盖、版本/稳定定位、过渡保护和必要 S2。预览不产生站点覆盖证明、不写覆盖状态、不调用确认；正式 S1/S2 覆盖证明、TAG 所有权、版本/稳定定位和自动删除安全门保持原样，预览的 `cleanup_deletable` 不是删除授权。

**6. 实施顺序**

1. 后端：增加有效绑定判定、预览状态副本、`simulation` DTO、假设 warning；先不改前端。
2. 后端：给 `DryRunSite` 补 `error`/`observed_at`/`data_source`，并让 `previewEdgeOneData` 记录查询/复用来源；保持旧字段不变。
3. 后端测试：切换开关、绑定/无效绑定、TEO 未接线/权限/不完整、缓存复用/过期、无写入/无事件、双源合并的 TAG/重叠/清理/容量。
4. 前端类型与页面：`types.ts`、`useDryRun.ts`（请求体仍可保持空，因为方案 B 不需要请求参数；如保留 `DryRun()` 接口则前端无需改请求）、`RunTest.vue`、`DryRunResults.vue` 的假设/不完整/未模拟三态。
5. 前端测试：假设横幅、旧客户端 warning、无有效绑定、数据不完整、模拟零变更、重叠阻断；再跑既有前端 Dry Run 用例。
6. 回归：既有 `TestStep12*`、`TestBuild9S3DryRun*`、`TestDryRun_*`、`TestStep8*` 和前端 17 项；真实环境验收另行安排。

**7. 拟涉及文件与函数**

- `syncer/syncer.go`：`DryRun`、`DryRunResponse`、新增预览状态/假设辅助；`dryRunTargetRules` 与 `edgePreviewComplete` 只读调用。
- `syncer/dryrun_edgeone.go`：`previewEdgeOneData`、`previewDNS`、`previewPreflight`、`DryRunSite`、`dryRunSites`、`EmptyDryRun...`。
- `syncer/target_group.go`：`targetGroups` 的有效源输入。
- `syncer/target.go`：`coverageOnlyTagForState`。
- `syncer/dryrun_compression.go` / `compression.go`：关闭态假设与容量输出。
- `webui/api/sync.go`：响应形状（方案 B 不需要新请求体；如保留可选请求体/兼容方案 1，再加严格解码）。
- `webui/frontend/src/types.ts`、`views/RunTest.vue`、`components/DryRunResults.vue`；`useDryRun.ts` 仅在需要请求参数时修改。
- 测试：`syncer/dryrun_edgeone_test.go`（或现有 `dryrun_test.go`/`step12_dryrun_test.go` 扩展）、`webui/api/sync_test.go`、`webui/frontend/tests/dryrun-state.test.mjs`。

**8. 最小验收用例（未来实施验收，不是本轮已验证）**

1. 关闭 + 有效绑定：冷缓存下 TEO Describe 1 次、S0 1 次、站点版本回显、`simulation.assumed_edgeone_enabled=true`、warning 存在；调用前后 `runtime.Snapshot().Config.EdgeOneEnabled` 仍为 false。
2. 关闭 + 有效绑定 + 完整 S0：与「实际启用」在同一份站点/S0 下产生相同的双源计划；但 `actual_edgeone_enabled=false`、假设字段为 true。
3. 开启 + 有效绑定：不产生假设 warning，结果与今天一致。
4. 关闭 + 无站点：TEO 0、无站点、`mode=current`；页面不出现「EdgeOne 完整」的误导。
5. 关闭 + 有站点但无有效绑定：TEO 0、`mode=skipped_no_valid_binding`、明确提示；不再显示成「没有站点」。
6. TEO 未接线/权限失败/快照不完整：站点存在但 `data_complete=false`，页面显示安全错误与「数据不完整」；不得显示成「无变更」。
7. 双源合并：DNS 地址与站点网段重叠时 `preflight=overlap`；TAG 归属、清理候选和压缩容量按双 TAG/双源计算；仅 EdgeOne 口径不再作为默认。
8. 隔离：无 Create/Delete/Confirm、无设置/缓存/站点状态/过渡/压缩状态写入、无事件、调度与熔断不变。
9. 旧客户端兼容：默认请求无 body 仍成功；响应数组非 null；新增字段可被旧客户端忽略；假设 warning 在旧页面可见。
10. 回归：现有 Dry Run、Step 12、Build9 S3、暂停/双源调度、前端 Dry Run 用例全部通过。

**9. 回归风险**

- **默认语义变化**：方案 B 让所有关闭+有效绑定的 Dry Run 多出站点/TEO 查询，第三方客户端或旧缓存前端可能把假设结果当成实际计划；必须同版本发布前端、增加 warning/`simulation` 字段，并在文档/README 说明。
- **查询成本与延迟**：每次 Dry Run 都可能按站点串行查询 TEO；多站点/限速下页面变慢。现有 TEO 客户端有单站点限速和请求预算，但没有「预览总预算」；建议至少展示进度/站点数，不把 Dry Run 扩成正式调度，也不新增缓存写入。
- **缓存新鲜度**：Dry Run 复用正式缓存但不写缓存；预览显示的版本/网段可能来自旧缓存，不能等同于「刚刚查询」。`observed_at`/`data_source` 必须展示；正式启用后的强制查询可能与预览不同。
- **到期语义**：Dry Run 按「已启用来源」计算，不按「下一轮到期来源」计算；双源合并可能包含当前未到期的 DNS 新增，而紧接着的正式轮可能只写 EdgeOne。文案必须写「按已启用来源的完整规划」，不能承诺「下一轮一定这样写」。
- **结果字段不一致（已实测）**：无压缩上下文的平台在 preflight `overlap` 时，有待更新新增的情况下仍可能显示 `planned_add=1`、`transition_peak=4`；稳态且有候选时则可能显示 `cleanup_deletable=1`。这些是规划输入而非执行结果。实施时应至少加「模拟/未执行」标识；若要改成与准入一致，需要单独修改并补回归，不能混在本次语义变更里。
- **有效绑定判定**：站点绑定目标被删除、目标 ID 悬空、ZoneID 空白、站点协议/端口非法等情况可能仍留在 DB；预览应提示而不是静默查询或静默跳过。判定逻辑应只用于「是否假设启用」，不改变正式配置校验。
- **安全门弱化风险**：预览是只读的；不得为了「让预览更完整」而调用 Confirm、写覆盖证明、写冲突表或预置站点证明。正式启用后的自动删除、站点确认和版本定位仍按原安全门。
- **真实环境未验证**：本轮没有真实 TEO 查询、真实凭据、真实站点规模、浏览器、产品二进制/API、Linux/Docker 或长跑；实现后必须另行取得这些证据。

#### 十、实测命令与结果

本轮临时测试位于仓库外 `/tmp/i1101/`，通过 overlay 加入测试包；仓库源码未改。命令与结果：

- `go test -overlay /tmp/i1101/overlay.json ./syncer -run 'TestI1101' -race -count=3 -timeout=10m` → `ok`（13 个顶层用例及其子用例，三轮重复通过）。
- 同命令 `-race -count=1 -v` → 13 个 `--- PASS`，无 skip、无未执行；覆盖：开关对照、直接门函数、关闭+绑定与无绑定深比较、TAG/清理、新增/峰值、重叠、未完整输入、暂停/双关闭矩阵、只放开站点查询、缓存复用/失效、临时 SQLite 保留、压缩假设、重叠结果字段。
- `go test ./syncer -run 'TestStep12|TestBuild9S3DryRun|TestDryRun_|TestStep8Only|TestStep8BothDisabledNoSchedule' -race -count=1 -timeout=10m` → `ok`。
- `go test ./webui/api -run 'TestDryRun|TestDependency|TestSync' -count=1 -timeout=10m` → `ok`。
- `node --test --test-timeout=30000 webui/frontend/tests/dryrun-state.test.mjs` → 17 pass / 0 fail；其中既有「无适用规则保留跳过卡片」用例证明空 `domains`+`edgeone_sites` 会进入该文案。
- 未执行：`go test ./...` 全仓、`go vet`、产品构建、前端完整构建、真实浏览器、真实云、真实 TEO 确认、Linux/Docker、远端 CI/GHCR。上述定向绿色不外推为全仓或外部验收。

关键断言与数据：

- `TestI1101SwitchGateColdPreview`：启用冷缓存 TEO 1/S0 1/站点 1/新增 1；关闭 TEO 0/S0 0/站点 0/新增 0/`data_complete=true`/`warnings=[]`/`preflight.edgeone_complete=true`；调用后 `edgeCache` 为空、无 Create/Delete/Confirm、无事件、`dryRunNextRead` 有值而正式 `targetNextStart`/`NextDueAt` 不变。
- `TestI1101DisabledGatesAndSingleSourceAdmission`：`previewEdgeOneData` 返回空；`targetGroups` 只有 DNS 规则；`coverageOnlyTagForState=edgeone`；`previewPreflight` 为 `single_source`、`DNS=true`、`EdgeOne=false`，但 `EdgeOneComplete=true`（当前语义的误导点）。
- `TestI1101DisabledWithBindingLooksLikeNoBinding`：关闭+绑定与无站点的 `results`/`units`/`preflight`/`warnings` 深比较相等；站点配置仍在。
- `TestI1101TAGOwnershipAndCleanupSkipped`：DNS-only 清理 0/0、站点 0；双开 owned 2/external 0、清理 1/1；仅 EdgeOne 站点 1、清理 1/1、domains 空；TEO 次数 0/1/1。
- `TestI1101AddsAndPeakDependOnAssumedSource`：同一 S0（含陈旧 EdgeOne 规则）下 DNS-only 新增 1/峰值 4；双开 2/5；仅 EdgeOne 1/4；三者的清理候选为 0/1/1，可删均为 0（待更新未覆盖，清理冻结）。
- `TestI1101OverlapOnlyCheckedInCombinedAssumption`：双开 `overlap`，`Conflict` 为 `203.0.113.10 → 203.0.113.0/24`；DNS-only/仅 EdgeOne 均 `single_source` 无冲突；仅 EdgeOne 可删 1，双开稳态也可删 1（现有结果字段问题）。
- `TestI1101OverlapStillShowsPlanNumbers`：双开重叠且待更新前缀未覆盖时 `planned_add=1`、`transition_peak=4`、清理候选 1、可删 0、`coverage_ready=false`；说明 `planned_add` 是规划输入而非执行承诺。
- `TestI1101IncompleteInputsNeverLookLikeSuccess`：TEO 未接线/权限失败/快照不完整均 `data_complete=false`；未绑定站点仍 TEO 1 次、无 warning。
- `TestI1101PartialLooseningKeepsDisabledSemantics`：双源 owned 2/external 0、清理 1/1；只放开站点查询 owned 1/external 1、清理 0；`filterBaseCleanup` allowEdge false→0、true→1；`DecideAdmission` 关闭态只放行 DNS。
- `TestI1101CacheReuseAndInvalidation`：有效缓存 Describe 0；过期缓存 Describe 1；关闭后即使缓存有效 Describe 0 且无站点。
- `TestI1101DisableKeepsSitesAndCredentials`：临时 SQLite 关闭后站点 1 条、绑定目标保留、凭据原值保留、TEO 非 nil。
- `TestI1101CompressionAssumedHiddenWhenDisabled`：启用态 `assumed=true` 且有压缩行；关闭态 `assumed=false`、rows 0、peak nil、站点 0。

**测试边界与一次夹具错误**

- Go 断言只使用内存 Provider/TEO 替身、临时 SQLite 和纯函数；前端部分使用既有模板夹具；不代表真实云或真实 TEO 行为。
- 开发中间曾按预期写出与源码实际字段不符的断言（清理/峰值/准入语义），失败后已按实际行为修正，未计入通过证据；最终套件三次 race 均通过，无 skip、无失败。所有列出的 `-run` 均有实际匹配执行，不是零匹配；未执行项单独列出。
- 准备阶段的一次探针夹具曾遗漏注入 TEO 替身，使 `BuildRuntimeState` 构造的客户端尝试一次空凭据只读 `DescribeOriginACL`（失败返回 `snapshot_unavailable`）。该结果没有用于任何结论，也未发生云写入、确认或配置写入；发现后所有用例在 `DryRun` 前强制注入替身，最终测试集中不再有真实 TEO 调用。
- 未实现候选方案；第七、八、九节的「验收断言」是未来实施验收，不是本轮已验证结果。

#### 十一、仍未验证与后续事项

- 真实腾讯云 TEO 成功查询、真实凭据缺失/权限失败、真实站点规模与限速延迟。
- 真实产品二进制 + 浏览器中的假设横幅、旧前端 warning、数据不完整与 0 变更的视觉区分。
- 真实正式缓存跨关闭/重新启用、计划切换时间到达后的失效、仅 DNS 到期复用。
- 多站点/多目标/共享物理目标、站点绑定目标被删除后的悬空绑定、空白 ZoneID 等边界。
- 方案 B 实施后的默认请求兼容性、第三方 API 客户端、Linux/Docker、长跑和远端 CI。
- 现有 `planned_add`/`cleanup_deletable` 与准入不一致是否需要在同一批修复，还是只加「模拟/未执行」标识；本轮只记录，不裁决。
- 本记录只处理 I11-01；其他 I11 条目保持原样，后续实施和真机验收另行授权。

<a id="i11-01-implementation"></a>

### I11-01 实施记录（2026-12-08）

- **授权与口径**　用户在本聊天授权实施和文档同步，沿用 §八的 B+A。用户补充裁决：预检阻断时保留预计新增、容量和清理候选等规划数字，页面标注「本次预检阻断，以下规划明细仅供参考」。实施基线为干净的 `beta / 797966b`。
- **后端**　入口只取一次已发布快照。站点通过现有配置归一化，目标按当前 Provider 可处理的物理身份比对。关闭态用有效站点和局部配置副本计算，混有无有效绑定的站点时跳过这些站点并提醒。DNS 沿用真实配置。正式运行、启用态及正式缓存的判断和写路径沿用原有行为。 [入口](syncer/syncer.go) · [预览配置与站点证据](syncer/dryrun_edgeone.go)
- **API**　现有无请求体调用继续有效，原字段与非 null 数组合同保留。新增 `simulation`，模式为 `current`、`assumed_edgeone` 或 `skipped_no_valid_binding`，运行快照未就绪时为 null。`valid_bindings` 按站点与可用物理目标的配对计数。站点增加 `data_source`、`reused`、`observed_at`、`error`。缓存沿用原观测时间，成功查询使用本次观测时间，查询失败没有观测时间。假设和跳过均有兼容旧页面的 warning。
- **WebUI**　同一页显示假设和只读说明、预检阻断、无有效绑定、站点数据不完整和成功观测后的零新增。含站点的目标数据不完整时，不能确定的零新增显示为「未知」。重叠时保留已有规划字段和前端规划明细。 [页面结果](webui/frontend/src/components/DryRunResults.vue) · [请求状态](webui/frontend/src/composables/useDryRun.ts)
- **正式轮隔离**　复用现有只读预检、过渡保护推导与正式缓存读取。假设快照仅供本次模拟使用。正式轮继续从真实快照读取开关，自动删除和确认继续使用既有 TAG、S1/S2、覆盖与版本等门。
- **正式回归**　`go test ./syncer -run '^TestDryRunAssumedEdgeOne' -race -count=10 -timeout=2m` 通过。覆盖与启用态等价的双源无冲突／重叠、仅 EdgeOne、物理别名和无有效绑定、查询失败／数据不完整、正式缓存复用／过期、双源压缩预算和只读隔离。全量 `make all` 通过，包括 Go vet、12 个包的 race 测试、前端构建与 212 项前端测试、Go 二进制构建。
- **本地进程与浏览器**　复用 Step 16 的真实二进制、临时 SQLite、回环 DNS/TEO/Lighthouse 替身与 Chrome CDP，用仓库外 overlay 验证了无请求体的 HTTP 预览、假设横幅、双源重叠保留规划数字以及权限失败显示数据不足。三个请求各读取一次 TEO 与一次 S0，合计零创建、零删除、零确认。同步状态、开关、冲突／过渡记录和日志通过对照，进程正常退出。真实云 API、部署与远端 CI 尚未验收。

## I11-02 EdgeOne 页面缺少站点下单台主机的同步记录

- **位置**　「EdgeOne 回源」页（`/#/edgeone`）→「站点与目标绑定」和「站点运行状态」。对应站点卡片和 `coverageLabel`。 [EdgeOne.vue](webui/frontend/src/views/EdgeOne.vue)
- **原因**　绑定卡片只列出目标及配置，运行状态按站点汇总覆盖数，例如「覆盖 1/1」。页面无法查看某站点下某台绑定主机的具体同步情况或记录。
- **实施状态**　2026-12-09 按方案 A 完成本地修复。两页的覆盖摘要在有缺证目标时显示缺证数。以下研究记录保留实施前的行为。 [实施与验证](#i11-02-implementation)

### I11-02 研究记录（2026-12-08）

#### 1. 基线与结论

- **基线**　分支 `beta`，HEAD `cd0375bb12745e1ee5fabc3fee85183c48327c71`，相对本地 `origin/beta` ahead 1；研究开始时工作树与暂存区干净。本机 Go `1.27.4 darwin/arm64`、Node `26.7.0`、npm `11.19.0`。本任务只修改本文件 I11-02 小节（研究开始时文件干净；当前文件中的 I11-01 研究记录由并行任务添加，不属于本任务）；新增 Go 验证全部写在仓库外 `/tmp/i11-02-research/`，通过 `go test -overlay` 注入，未改产品代码、正式测试、依赖、配置或数据库，未构建镜像、提交或部署。
- **结论摘要**　现有 `/api/edgeone/status` 已经按「站点 + 物理目标」返回最近一次 EdgeOne 轮次的覆盖证明（`target_id`、`target_key`、`complete`、`reasons`），页面却只用 `coverageLabel` 把它汇总成「覆盖 x/y」并合并全部原因。逐目标信息在响应里，但没有呈现到页面；页面缺的不是一份新历史，而是已有覆盖明细的展示。
- **同一份响应不能证明**：某个目标的最近成功时间、当轮是否正在执行、该站点曾经新增/删除几条规则，或某个共享目标分别由各站点贡献了多少条规则。它也不能替代持久历史；`no_coverage` 不能区分未运行、失败、未派发和已清理。
- **用户裁决（2026-12-08）**　选择 **A「逐目标最新覆盖」**：复用现有状态响应，在站点运行状态中展示每个物理目标的完整/不完整/无证据及原因。不新增存储，不显示当前接口不能证明的时间和增删数量。B「查阅现有目标历史」和 C「按站点和目标追溯历史」本轮不实施；C 如后续需要，须另立记录粒度、保留范围和 schema 决策。
- **状态读取边界（实测）**　`GET /api/edgeone/status` 只读本机站点、过渡记录、进程内运行状态和覆盖证明；测试中 TEO 查询/确认调用均为 0，未产生同步轮次、同步日志或业务写入。 [edgeone_status.go](webui/api/edgeone_status.go#L22-L101)

#### 2. 页面、接口与覆盖证明

##### 2.1 页面实际拿到的字段

- **绑定卡片**　`EdgeOne.vue` 用 `targetLabel(id)` 把本地目标映射为 `cloud_type · region · resource_id`；卡片展示站点绑定的每个本地目标、协议/端口/地址族和 Lighthouse 压缩提示。该卡片只表达配置，不表达任何一次执行结果。 [EdgeOne.vue:45-48](webui/frontend/src/views/EdgeOne.vue#L45-L48)
- **状态卡片**　`loadStatus()` 每 5 秒读取一次 `/api/edgeone/status`；模板显示当前版本、待更新版本、最近查询、覆盖汇总、确认、查询错误和过渡保护。覆盖行只调用 `coverageLabel(st)`，没有遍历 `st.coverage`，也没有使用 `st.target_ids`。 [EdgeOne.vue:71-98](webui/frontend/src/views/EdgeOne.vue#L71-L98) · [EdgeOne.vue:308-336](webui/frontend/src/views/EdgeOne.vue#L308-L336)
- **`coverageLabel` 的实际输出**　取 `st.coverage` 中 `complete=true` 的条数作为分子，数组长度作为分母，再把所有目标的 `reasons` 去重合并。例如一个目标完整、另一个目标缺快照时显示「覆盖 1/2；snapshot_unavailable, s1_uncovered」，无法看出哪一条属于哪个目标。 [EdgeOne.vue:92-98](webui/frontend/src/views/EdgeOne.vue#L92-L98)
- **前端类型**　`EdgeOneSiteStatus.coverage` 已声明为 `{ target_id, target_key, complete, reasons[] }[]`；`target_key` 和 `target_id` 在页面上没有使用。 [types.ts:287-315](webui/frontend/src/types.ts#L287-L315)
- **仪表盘重复**　`Dashboard.vue` 有一份同语义的 `coverageLabel`，同样只汇总；本次 I11-02 的页面位置以 EdgeOne 页为准，仪表盘后续可选复用，不单独扩大范围。 [Dashboard.vue:120-124](webui/frontend/src/views/Dashboard.vue#L120-L124)

##### 2.2 状态接口中的逐目标字段

`buildSiteTargetCoverage` 按站点当前的 `target_ids` 逐项生成覆盖摘要，字段含义如下：

| 字段 | 含义 | 当前限制 |
|---|---|---|
| `target_id` | 站点绑定的本地目标 ID。若同一物理资源的多个本地别名同时出现在绑定中，按 `target_key` 去重后只保留最先遇到的一个。 | 不是云资源 ID；本地 ID 可在删除/重建后变化；正常站点校验不允许同站绑定两个别名。 |
| `target_key` | `config.TargetIdentity`：`cloud_type + "\x00" + region + "\x00" + resource_id`，是跨本地 ID 的物理目标身份。 | JSON 中包含 NUL 分隔符；页面没有格式化展示。 |
| `complete` | `proof.Complete && !proof.HasConflicts`：该站点在本轮证明中的全部期望已由回读覆盖，且没有冲突。 | 只表示「本目标、本站点」的覆盖结论，不等于目标级同步成功，也不代表其他站点。 |
| `reasons` | 当前证明的稳定原因码集合；没有证明时由接口合成 `no_coverage`。 | 页面只合并展示；不是错误原文，不含时间或数量。 |
| `no_coverage` | 接口在 `roundCoverage` 中找不到该 `zone + target_key` 时合成的原因。 | 未运行、失败、未派发、配置变化、重启、手动清理后都可能出现，单凭字段无法区分。 |

- 返回结构只有四个字段；`current`、`pending`、`snapshot_digest`、`config_epoch` 等证明内部字段没有暴露。页面因此不能证明「哪次查询」「哪个版本」「哪个轮次」。 [edgeone_round.go:56-62](syncer/edgeone_round.go#L56-L62) · [edgeone_status.go:121-154](webui/api/edgeone_status.go#L121-L154)
- `buildSiteTargetCoverage` 在读取目标列表失败时直接返回空数组，handler 仍是 200；页面会显示「暂无覆盖记录」，无法区分「没有绑定目标」与「目标读取失败」。这是 A 方案需要避免的第二个歧义。 [edgeone_status.go:121-125](webui/api/edgeone_status.go#L121-L125)
- handler 先复制运行态 `st`，随后无条件执行 `st.Coverage = buildSiteTargetCoverage(...)`；运行态里的 `Coverage` 不会进入响应。手动清理写入的 `manual_cleanup_revalidation_required` 因此被重新计算成 `no_coverage`（见 §5 实测）。 [edgeone_status.go:96](webui/api/edgeone_status.go#L96) · [maintenance.go:87-105](syncer/maintenance.go#L87-L105)
- 每次状态读取会为每个站点调用一次 `store.GetTargets()`（站点数 N 的 N 次全表读取），但不读历史表；页面每 5 秒轮询一次。A 沿用该路径不会增加额外查询，若以后把历史查询放进状态轮询则会放大读写成本。 [edgeone_status.go:121-130](webui/api/edgeone_status.go#L121-L130) · [EdgeOne.vue:240-246](webui/frontend/src/views/EdgeOne.vue#L240-L246)

##### 2.3 覆盖证明来自哪次回读

- **生成点**　目标 attempt 在 S1（必要时 S2）后用同一 canonical key 重新规划，由 `siteCoverageForAttempt`/`siteCoverageForExec` 为每个适用站点生成 `SiteCoverage`。内部字段包含 `ZoneID`、`TargetKey`、当前/待更新版本、快照摘要、配置代次、`Complete`、`HasConflicts` 和 `Reasons`。 [site_coverage.go:13-27](syncer/site_coverage.go#L13-L27) · [target.go:346-350](syncer/target.go#L346-L350)
- **S1 还是 S2**　没有发生实际清理时证明来自 S1；发生可信清理后 `cleanup.plan` 非空，证明改用 S2 的规划结果。证明不是 TEO 查询本身，也不是日志；`last_query_at` 是站点查询时间，与目标回读证明是两件事。 [target.go:432-438](syncer/target.go#L432-L438) · [site_coverage.go:84-157](syncer/site_coverage.go#L84-L157)
- **原因码**　`snapshot_unavailable`（快照不可用/非法）、`address_family_missing`（缺少站点要求的地址族）、`edgeone_unavailable`（站点输入错误，当前实现以错误文案包含 zone 判断）、`conflict`（目标规划存在冲突）、`unsupported`（平台无法实施）、`s1_uncovered`（站点期望未在回读中覆盖）；压缩站点还会出现 `compression_blocked`、`compression_unverified`、`compression_incomplete`、`compression_risk_unknown`、`compression_risk`。`reasons` 去重排序；`Complete` 严格等于「没有原因」。 [site_coverage.go:108-153](syncer/site_coverage.go#L108-L153) · [site_coverage.go:241-289](syncer/site_coverage.go#L241-L289)
- **只有最终成功 attempt 可留下证明**　attempt 失败时 `syncTargetExec` 把 `res.siteProofs` 清空；一次性清理重试耗尽的既有 `success + cleanup_deferred` 例外除外。从而失败目标不会留下「看起来完整」的证明。 [target.go:168-195](syncer/target.go#L168-L195)
- **写入与代次**　`storeSiteProofsForState` 只在运行时状态指针和配置代次仍是当前值时写入；`storeSiteProofsLocked` 以 `zone + "\x00" + target_key` 为键保存。旧轮次或旧配置的证明不能覆盖新状态。 [edgeone_round.go:662-702](syncer/edgeone_round.go#L662-L702)

##### 2.4 何时清除或失效

| 场景 | 实际行为 | 页面可见结果 |
|---|---|---|
| 新 EdgeOne 轮开始 | `syncAllStateWithInput` 在 `edgeActive=true` 时先 `clearRoundCoverage()`，再逐目标写入新证明。 | 轮次进行中暂时全部变为 `no_coverage`；目标完成后逐项恢复。 |
| 新 DNS-only 轮 | `edgeActive=false`，**不清空**上一 EdgeOne 轮证明；仍会准备 EdgeOne 数据，但非到期时 `force=false`，站点查询/版本状态可能来自缓存。 | 仍显示上一 EdgeOne 轮的覆盖；响应没有时间，无法从页面看出它不是本轮。 |
| 重启进程 | `roundCoverage`、`edgeStatus`、缓存、确认内存证据均为进程内数据；重启后为空；SQLite 中的站点和过渡记录保留。 | 所有目标 `no_coverage`，站点版本/确认可来自持久记录。 |
| 修改绑定/任何配置发布 | `applyStateLocked` 在 `previous != next` 时把 `roundCoverage=nil`，删除站点时额外 `forgetEdgeOneSiteLocked`。 | 立即全部 `no_coverage`，直到下一次 EdgeOne 轮。 |
| 删除站点 | `forgetEdgeOneSiteLocked` 删除该 zone 的缓存、状态、确认内存和覆盖；过渡行由删除事务清理。 | 站点从状态列表消失。 |
| 手动删除 EdgeOne TAG 规则 | 每次云删除请求前 `InvalidateTargetCoverage(identity)` 删除该物理目标的 `roundCoverage` 条目，并尝试把运行态 `Coverage` 标记为 `manual_cleanup_revalidation_required`。 | handler 重算覆盖，实际看到 `no_coverage`；运行态特殊原因不会进入 API（实测见 §5）。 |
| 目标失败 | 失败 attempt 的证明被丢弃；目标级失败可能同时让共享该目标的多个站点失去证明。 | 对应目标 `no_coverage`；错误原因可能只在日志/事件中，且不保证结构化到站点。 |

- `clearRoundCoverage` 只在 `edgeActive` 分支调用；这是「最近一次 EdgeOne 轮」而不是「当前轮」语义的来源。 [syncer.go:1552-1556](syncer/syncer.go#L1552-L1556) · [edgeone_round.go:704-709](syncer/edgeone_round.go#L704-L709)
- 配置发布清空全部覆盖，而不是只清空变化站点；因此绑定调整后其他站点的证明也会暂时消失。 [syncer.go:243-248](syncer/syncer.go#L243-L248)
- 站点删除的清理由 `forgetEdgeOneSiteLocked` 完成；它不会生成站点历史。 [edgeone_round.go:1108-1131](syncer/edgeone_round.go#L1108-L1131)
- 重启后若完成一次新的 EdgeOne 轮，会重新产生覆盖；I11-03 #15 的「重启后 1/1」指这一组合，不是重启本身保留证明。

##### 2.5 「单台主机」应按什么粒度表达

| 目标类型 | 规则作用域 | 目前能提供的最细粒度 |
|---|---|---|
| 腾讯云 Lighthouse / SWAS | 单台实例防火墙 | 实例（本地目标即实例） |
| 腾讯云 CVM / 阿里云 ECS | 安全组 | 安全组；规则影响关联实例，但快照只有组级规则，没有实例成员或每实例规则记录 |
| 多个本地别名 | 同一物理资源 | 一个 `TargetIdentity`；一次目标执行，多个本地 ID 共用该执行 |
| 多个站点共享目标 | 同一物理资源 | 每个站点各有一份覆盖证明；物理执行只有一次 |

- `TargetConfig.ResourceID` 明确是 `InstanceId 或 SecurityGroupId`；CVM/ECS 的目标是安全组，规则天然是组级。`RuleInfo` 只有协议、端口、CIDR、动作、描述、`PolicyIndex`/`RuleID`，没有任何实例标识，因此无法把安全组规则拆成组内实例的记录。 [config.go:80-85](config/config.go#L80-L85) · [config.go:58-67](config/config.go#L58-L67)
- 同一物理资源的多个本地记录按 `TargetIdentity` 合并为一个 `targetGroup`；站点通过 `SelectEdgeOneSitesForIdentity` 进入同一个执行单元。`targetGroup.targetIDs` 保留全部别名，`primary` 取本地 ID 最小者。 [target_group.go:12-82](syncer/target_group.go#L12-L82) · [plan.go:161-200](provider/plan.go#L161-L200)
- 同一站点内绑定两个指向同一实际资源的本地 ID 会被 API 校验拒绝；不同站点可以分别绑定同一物理目标的不同本地别名，执行仍会合并。 [store_edgeone.go:154-166](config/store_edgeone.go#L154-L166)
- 因此页面不应写「单台主机同步记录」；准确说法是「站点绑定的物理目标（实例或安全组）最近一次 EdgeOne 轮次的覆盖情况」。对安全组还要明确「影响组内关联实例」。

#### 3. 现有数据能回答与不能回答什么

| 用户问题 | 当前能否回答 | 依据与限制 |
|---|---|---|
| 某站点下每个物理目标最近一次 EdgeOne 轮是否覆盖完整？ | **能**（只要响应里有该站点+目标 key） | `coverage[].complete` + `reasons`；只在进程内，重启后丢失。 |
| 某个目标为什么没有覆盖？ | **部分能** | 有证明时能显示原因码；没有证明时统一 `no_coverage`，无法区分失败/未派发/未运行/已清理。 |
| 某个目标最近一次成功同步是什么时候？ | **不能** | 响应没有逐目标时间。`last_query_at` 是 TEO 查询时间；`last_sync`/`last_round.finished_at` 是轮次级；`transition_updated_at`/`actual_active_at` 是确认/版本时间。 |
| 当轮是否正在执行这个目标？ | **不能** | 只有全局 `round_started_at`；没有逐目标 in-flight。轮开始清空证明后，未完成目标与未派发目标都表现为 `no_coverage`。 [syncer.go:827-848](syncer/syncer.go#L827-L848) |
| 这个站点曾经新增/删除了几条规则？ | **不能** | `added`/`deleted` 是目标级事件/日志；没有站点或来源拆分；RoundSummary 是整轮汇总。 |
| 查询某个目标的历史同步结果？ | **不能按站点精确查询** | 只有 `sync_logs` 的目标级通用记录；没有 zone、本地目标 ID、云类型/地域、来源或轮次。 |
| 安全组内某台实例的记录？ | **不能** | 规则快照是安全组级，规则对象没有实例字段；执行单位也是安全组。 |
| 站点版本/确认/查询时间？ | **能**（站点级） | `current_version`、`pending_version`、`last_query_at`、`confirmation_state` 等；属于站点/TEO，不是逐目标回读。 |
| 同一共享目标的执行次数？ | **能证明执行一次，不能证明各站点各执行一次** | `targetGroup` 合并别名；一次执行产生一个目标事件/一条日志，但两个站点各有一份证明。本轮测试验证。 |
| 一次执行中 DNS 和 EdgeOne 各新增多少？ | **不能** | 目标事件/日志只有目标级 `added`/`deleted`；共享目标混合来源时无法拆分。 |

`no_coverage` 至少覆盖以下情况，页面当前显示同一个词：

1. 本次启动后还没有运行过 EdgeOne 轮；
2. 最近一次 EdgeOne 轮因预检/数据不足没有派发该目标；
3. 目标 attempt 在 S0/S1/S2 失败，证明被丢弃；
4. 目标在轮次中尚未执行完（轮开始已清空）；
5. 配置变化/重启后证明被清空；
6. 手动清理使该物理目标证明失效；
7. `buildSiteTargetCoverage` 读目标列表失败，整个数组为空（页面显示「暂无覆盖记录」）。

#### 4. 正式目标结果、事件与持久历史

##### 4.1 事件

`publishTargetResult` 在目标完成/失败时发布一条目标级事件，Data 中包含：`attempts`、`cleanup_observation`、`unsupported_observation`、`provider`、`target_id`、`target_ids`、`domains`、`domain`、`added`、`deleted`、`outcome`、`unsupported`、`cleanup_candidates`、`cleanup_deleted`、`cleanup_deferred`、`duration_ms`、`skipped`；失败时还带 `error`。其中 `target_id` 是主 Provider 的本地目标 ID，`target_ids` 是同一物理目标合并后的全部本地别名。事件没有 `zone_id`、站点列表、来源拆分或轮次标识。 [target.go:1071-1109](syncer/target.go#L1071-L1109)

##### 4.2 持久日志

`StoreLogWriter` 只把上述事件映射成一条 `SyncLog`：

| 日志字段 | 来源 | 说明 |
|---|---|---|
| `timestamp` | 事件时间 | 目标最终结果时间；不是轮次开始/覆盖观测时间。 |
| `target` | `provider` 括号内的资源 ID | 例如 `tc_cvm(sg-x)` → `sg-x`；云类型前缀被丢弃，地域不保存。 |
| `domain` | 事件的 `domain` | DNS 来源域名；仅 EdgeOne 目标为空，混合目标只有 DNS 域名。 |
| `result` | `failed` / `partial` / `success` | 目标级结论，不是站点级。 |
| `added` / `deleted` | 目标级云端确认数 | 无法区分 DNS/EdgeOne，也无法区分同目标上的多个站点。 |
| `error` | 错误首行 + 目标详情 | 详情含新增/清理计数、平台限制和清理观察；不含结构化站点字段。 |

[logwriter.go:14-94](webui/api/logwriter.go#L14-L94) · [store.go:45-54](config/store.go#L45-L54)

- `sync_logs` 只有 `id`、`timestamp`、`target`、`domain`、`result`、`added`、`deleted`、`error` 八列；`id` 不返回给前端，日志对象也没有 `id`。 [store.go:209-218](config/store.go#L209-L218)
- 每次写入后按主键保留最近 1000 条；`GET /api/sync/logs` 只返回最近 100 条；`DELETE /api/sync/logs` 可整体清空。日志裁剪按主键，不按时间。 [store.go:1304-1350](config/store.go#L1304-L1350) · [sync.go:173-189](webui/api/sync.go#L173-L189)
- EventBus 的普通订阅者按 goroutine 异步回调，`StoreLogWriter` 的落库时间可能晚于事件时间；日志的 `timestamp` 是事件时间，不是写入时间。写入失败只由 EventBus 统一 WARN，不重试；日志顺序因此不能作为轮次顺序或站点顺序的证据。 [bus.go:128-158](notifier/bus.go#L128-L158) · [logwriter.go:39-46](webui/api/logwriter.go#L39-L46)
- `Logs.vue` 展示时间、目标、域名、结果、新增、删除和详情；没有站点列、没有目标过滤、没有分页/历史查询接口。 [Logs.vue:133-158](webui/frontend/src/views/Logs.vue#L133-L158)

##### 4.3 是否存在精确关联键

**没有。** 日志中的 `target` 只是资源 ID 字符串：

1. 没有 `cloud_type`/`region`，不同云或地域的同名资源 ID 无法区分；
2. 没有本地目标 ID，无法与站点绑定、目标列表或 `target_id` 建立稳定连接；
3. 没有 `zone_id`/站点列表，无法知道一条目标是哪个站点触发、或两个站点共享同一目标；
4. 没有来源/轮次，`added`/`deleted` 不能拆分 DNS 与 EdgeOne，也不能拆分站点；
5. 旧记录没有可靠迁移依据，资源 ID 可能被删除重建，时间接近不能作为归属证据；
6. 某些失败文案（例如 `s1_uncovered` 的「EdgeOne 站点 zone 覆盖不完整」）可能包含 zone 文本，但这是自由文本，不是结构化字段，其他失败（S0/S1 读取失败）不会点名站点，不能作为规则。

因此现有 `sync_logs` 只能称为「目标级通用同步历史」，不能作为「站点历史」或「站点下某台主机的历史」。用它按资源 ID 做近似过滤仍可能跨站点/跨地域误归因，尤其共享目标。

##### 4.4 共享目标与来源示例

- **共享目标**：`zone-a` 的 443 和 `zone-b` 的 8443 绑定同一物理目标 `sg-shared`（或两个本地别名）。一轮只执行一次，事件 `target_ids=[a,b]`、`added=2`；日志只有一行 `sg-shared`、`added=2`。页面/日志都无法算出「zone-a 新增 1、zone-b 新增 1」，只能看到目标级合计；两个站点各自的覆盖证明存在，但最终执行记录只有一条。若该目标最终失败，两个站点会同时失去证明，失败原因也不保证结构化到具体站点。
- **DNS + EdgeOne 共享目标**：同一目标同时有 DNS 规则和站点绑定，一轮可能写 1 条 DNS + 1 条 EdgeOne；事件/日志 `added=2` 且 `domain` 有 DNS 域名，但没有「DNS 1 / EdgeOne 1」字段。看到 `domain` 只能说明 DNS 来源参与了该目标，不能反推 EdgeOne 数量；仅 EdgeOne 目标 `domain` 为空，同样不能据此认定没有 DNS（旧记录/异常边界）。
- **别名**：目标事件保留 `target_ids`，但日志写库时丢弃；两个本地别名最终只剩一个资源 ID，无法从日志恢复别名关系。

##### 4.5 其他持久记录

- `edgeone_origin_transitions` 只保存站点级当前/待更新版本、待更新网段、确认状态和过渡保护；它没有逐目标同步结果，也不是历史表。 [store_edgeone.go](config/store_edgeone.go)
- 手动清理 `CleanupOperation` 只存在进程内注册表，重启后需重新预览；结果含逐目标确认删除/回读/残留，但没有持久站点历史。 [edgeone_cleanup_execute.go:33-65](webui/api/edgeone_cleanup_execute.go#L33-L65)
- 因此当前唯一可跨重启的同步历史就是 `sync_logs`，其限制如 §4.2/4.3。

#### 5. 隔离验证

##### 5.1 环境与命令

所有新增验证在仓库外：

```text
/tmp/i11-02-research/api_i11_02_test.go       → webui/api（-overlay 注入）
/tmp/i11-02-research/syncer_i11_02_test.go    → syncer（-overlay 注入）
/tmp/i11-02-research/edgeone-i11-02.test.mjs  → 前端模板夹具
/tmp/i11-02-research/overlay-api.json
/tmp/i11-02-research/overlay-syncer.json
```

实测命令（均在本仓库根目录/前端目录执行）：

```bash
go test -overlay=/tmp/i11-02-research/overlay-api.json ./webui/api -run 'TestI11_02' -count=1
go test -overlay=/tmp/i11-02-research/overlay-syncer.json ./syncer -run 'TestI11_02' -count=1
go test -race -overlay=/tmp/i11-02-research/overlay-api.json ./webui/api -run 'TestI11_02' -count=1
go test -race -overlay=/tmp/i11-02-research/overlay-syncer.json ./syncer -run 'TestI11_02' -count=1
node --test --test-timeout=30000 /tmp/i11-02-research/edgeone-i11-02.test.mjs
```

##### 5.2 新增验证与断言

| 用例 | 场景与关键断言 | 结果 |
|---|---|---|
| `TestI11_02StatusPreservesPerTargetCoverage` | 一个站点绑定两个不同物理目标；API 保留两条覆盖，完整目标 reasons 为空，失败目标保留 `snapshot_unavailable`/`s1_uncovered`；逐目标 JSON 只有四个字段；站点 JSON 没有逐目标时间/执行/增删字段。 | PASS |
| `TestI11_02SharedPhysicalTargetAcrossSitesAndAliases` | 两个本地别名指向同一物理资源，两个站点分别绑定不同别名；每个站点覆盖分母为 1，`target_key` 相同，`target_id` 不同；不会把一次物理目标执行显示成两个站点各执行一次。 | PASS |
| `TestI11_02SameSiteAliasDedupDenominator` | 同一站点绑定同一物理资源的两个别名（正常 API 会拒绝，状态层防御性验证）；覆盖分母仍为 1。 | PASS |
| `TestI11_02NoProofAndRuntimeCoverageOverwrite` | 运行态 `Coverage` 带 `manual_cleanup_revalidation_required`、`roundCoverage` 为空时，API 输出 `no_coverage`，特殊原因被重算覆盖。 | PASS |
| `TestI11_02SyncLogDropsTargetAndSiteIdentity` | 夹具在目标级事件中额外注入 `zone_id` 作为负向控制（生产 `publishTargetResult` 不输出该字段）；落库后只有资源 ID、域名、结果、增删、详情；`sync_logs` 列固定八列，没有目标/站点/来源/轮次字段。 | PASS |
| `TestI11_02SyncLogMixedSourceAggregate` | 混合 DNS+EdgeOne 事件 `added=2`、`domain=home.example`；日志只有目标级 2 条，无法拆来源/站点。 | PASS |
| `TestI11_02StatusReadIsLocalOnly` | 真实 `*syncer.Syncer` + 计数 TEO 替身；GET 后 describe/confirm=0，`last_sync`/`last_round`/`round_started_at` 为空，目标/站点/日志行不变；首次运行前覆盖为 `no_coverage`。 | PASS |
| `TestI11_02RestartKeepsBindingButNoCoverage` | 临时 SQLite 写入目标+站点，关闭并重新打开；站点/绑定仍在，进程内证明为空，状态为 `no_coverage`，`last_query_at` 为空。 | PASS |
| `TestI11_02PerTargetProofOnlyAfterS1` | 两个目标，一个成功、一个 S1 失败；成功目标 S0/S1 两次快照与一次新增，失败目标不产生证明；轮次 `failed=1`、`last_success=nil`、`last_sync` 非空；失败事件 `target_ids=[1]`、无 `zone_id`、有错误原因。 | PASS |
| `TestI11_02SharedTargetExecutesOnceWithPerSiteProofs` | 两个站点共享一个物理目标（不同端口）；执行一次 CreateRules 写入 2 条，另一个别名 Provider 零调用；两个站点各一份完整证明；一个完成事件 `target_ids=[0,1]`、`added=2`、无 zone/site/source 字段。 | PASS |
| `TestI11_02SharedTargetFailureHasNoSiteAttribution` | 共享目标 S1 失败后两个站点都没有证明；失败事件无 zone，错误文本不点名站点。 | PASS |
| `TestI11_02SharedTargetMixedSourcesEventMergesCounts` | 同一目标同时有 DNS 和 EdgeOne；事件 `added=2`、`domain=home.example`、无 source/site/zone 字段；无法拆两来源。 | PASS |
| `TestI11_02CoverageClearLifecycle` | 成功后：DNS-only 轮不清空上一 EdgeOne 轮证明；新 EdgeOne 轮开始时在目标 S0 阻塞处断言证明已清空；配置发布清空；新 Syncer 对象没有上一进程证明。 | PASS |
| `TestI11_02RebindClearsOldCoverage` | 站点从旧目标改绑新目标；发布后旧证明清空；新一轮只产生新目标证明，旧目标 key 不存在。 | PASS |
| 前端 `I11-02 页面只汇总...` | 真实编译 `EdgeOne.vue`；一个站点两个目标、一个完整一个缺失；`coverageLabel` 输出「覆盖 1/2；s1_uncovered, snapshot_unavailable」，不含目标名；页面没有逐目标时间/增删。 | PASS |
| 前端 `I11-02 无证明...` | `coverage=[no_coverage]` 时输出「覆盖 0/1；no_coverage」，不能区分失败/未派发/未运行。 | PASS |
| 前端 `I11-02 空 coverage...` | 空数组仍显示「暂无覆盖记录」。 | PASS |

另复用既有回归：

```bash
go test ./webui/api -run 'TestEdgeOneStatus|TestStoreLogWriter' -count=1
go test ./syncer -run 'TestStep9AliasesShareOneExecutionUnit|TestStep9DoubleSourceRetryKeepsCheckedDNS|TestStep11' -count=1
go test ./config -run 'TestTargetIdentity|TestI8R14' -count=1
node --test --test-timeout=30000 tests/edgeone-ui.test.mjs tests/step14-ui.test.mjs
```

上述均通过；前端既有 EdgeOne/Step14 共 34 项通过；`TestStep9AliasesShareOneExecutionUnit` 已单独证明两个别名只产生一个执行单元。新增 Go overlay 用例在 `-race` 下也通过。

##### 5.3 实测确认的关键事实

1. **逐目标覆盖字段确实存在**，但页面只汇总；`reasons` 被跨目标合并后反而丢失归属。
2. **两个站点共享一个物理目标只执行一次**：一次 CreateRules、一个目标完成事件、一条日志；两个站点各有覆盖证明。
3. **日志不能精确关联**：事件中的 `target_ids`/`target_id` 未落库；日志只有资源 ID，无 zone/cloud/region/source/round；混合来源 `added` 无法拆分。
4. **失败/未派发/未运行**：失败目标无证明；首次运行前无证明；页面都显示 `no_coverage`/「暂无覆盖记录」，无法区分。
5. **DNS-only 轮不清空**：上一 EdgeOne 轮证明在 DNS-only 轮后仍在；因此页面文案不能写「本轮」，只能写「最近一次 EdgeOne 轮次」（且无时间）。
6. **手动清理原因被覆盖**：运行态标记 `manual_cleanup_revalidation_required` 不会进入 API；实际看到 `no_coverage`。
7. **状态读取只读**：TEO 调用 0、同步轮次 0、日志/业务行不变。

##### 5.4 未验证事项

- 未执行真实腾讯云 TEO 查询/确认、真实 EdgeOne 版本生效、真实防火墙写入/回读、真实 DNS 上游或真实业务数据库；未执行真实浏览器、产品二进制、前端构建、Docker/compose、Linux 或远端 CI。
- 未做长时间运行下的日志/覆盖保留、进程崩溃、SQLite 忙/失败、多个并发轮次的实际压力；这些不改变本轮「字段能力」的结论，但不能外推为生产稳定性证据。
- overwrite 测试是本地临时 SQLite + 替身；真实云是否会在某些失败路径返回可关联的 zone 文本，未验证，也不应依赖。

#### 6. 方案比较与用户裁决

##### 6.1 三个方向

| 维度 | A 逐目标最新覆盖 | B 查阅现有目标历史 | C 按站点和目标追溯历史 |
|---|---|---|---|
| 页面效果 | 站点状态卡片内展开每个物理目标：完整/不完整/无证据、原因；不显示时间、历史、增删数量 | 目标级日志列表，可按资源 ID 近似过滤；不是站点记录 | 站点卡片内按目标查看历史：每轮时间、结果、原因、版本；可查解绑前记录 |
| 数据来源 | 现有 `/api/edgeone/status.coverage` + `/api/targets` | 现有 `/api/sync/logs`（最多 100 条；库内 1000 条） | 新增持久表 + 新查询 API |
| 精确关联站点+目标 | 是（当前进程内最近一次 EdgeOne 轮） | 否（无 zone/本地 ID/来源/轮次） | 是（设计保证） |
| 时间 | 否（现有响应无逐目标时间） | 有目标事件时间，但目标身份不完整 | 有 |
| 当轮在途 | 不能逐目标；轮开始清空，目标完成才出现 | 无 | 可记录 round/attempt |
| 共享目标 | 每站点一条覆盖；物理执行一次 | 一行/物理目标；无站点归因 | 每站点+目标一行；执行次数可另记 |
| 增删数量 | 无 | 目标级合计；无法拆站点/来源 | 可存目标级；站点级需额外归因，不能默认承诺 |
| 旧记录迁移 | 不需要 | 旧记录无法精确归属 | 无法从 sync_logs 可靠回填，历史从新表开始 |
| 实施风险/成本 | 低；纯前端 | 中高；现有数据不足，近似展示会误导 | 中高；schema、落库、保留、查询、兼容 |
| 结论 | **用户选择，先做** | 不建议作为站点记录 | 如后续要历史，另行设计 |

##### 6.2 同一共享目标示例下三种方案能回答什么

设定：`zone-a`（443）和 `zone-b`（8443）共享物理目标 `tc_cvm · ap-guangzhou · sg-shared`；一轮执行一次，实际新增 2 条。

- **A**：`zone-a` 卡片展开一行 `tc_cvm · ap-guangzhou · sg-shared`，显示「最近一次 EdgeOne 轮覆盖完整」；`zone-b` 同样一行。每个站点 1/1，不会显示成每个站点各执行一次。没有时间、没有「新增 1 条」。如果目标失败，两站都显示无覆盖证据（原因码可能只有 `no_coverage`）。这能回答「每个绑定目标当前是否有覆盖证据」和「哪条原因属于哪个目标」，不能回答「上次成功是什么时候」「各站新增几条」。
- **B**：日志只有一行 `sg-shared`，`added=2`，没有 zone；无法知道 1+1 还是 2+0；如果两个站点都绑定，同一条日志不能拆给站点；旧日志没有 zone，按资源 ID 过滤仍可能跨地域/跨站点；如果目标失败，一行失败日志也不能说明哪个站点受影响。差异：它是「物理目标执行历史」，不是「站点历史」。
- **C**：在同一轮写入两行（`zone-a + sg-shared`、`zone-b + sg-shared`），带时间、完整/失败、原因、版本、目标级计数（或明确标记为 target 级）；可查改绑前记录。它才能回答「按站点和目标追溯」。若要求「每站新增几条」，还需在规划/写入阶段按站点归因；当前规划虽然有 `PlannedRule.SiteIDs`，实际写入是物理目标级，不能直接假造拆分。

##### 6.3 A 方案页面与实施

**页面效果**

- 在「站点运行状态」每个站点下增加可展开的「逐目标覆盖」区块；默认折叠，避免页面变长。
- 每个物理目标一行：
  - 复用 I11-09 的云资源标识和「目标记录 #N」。目标无法关联时显示「目标记录 #N」并提示「目标已不在云资源列表」。每个物理目标仍只展示一行。
  - 状态：`complete=true` →「最近一次可用覆盖完整」；`complete=false` 且有不完整原因 →「覆盖不完整」；`no_coverage` →「暂无该目标的回读证据」。
  - 由 I11-02 提供一套覆盖原因映射，按目标逐条显示，未知原因保留原码。I11-03 的展开说明引用这个覆盖区块，覆盖摘要与逐目标行使用同一份 `coverage`。
  - 共享说明：同一物理目标在多个站点出现时，各站独立一行；页面不显示「执行次数」，避免把一次执行误读成每站一次。
  - 安全组：对 CVM/ECS 行标明「安全组，规则影响组内关联实例」；Lighthouse/SWAS 标「实例」。
  - 时间/数量：A 不显示；明确「最近一次 EdgeOne 轮次」而不是「本轮」。只有以后接口增加 `observed_at`（进程内）后才可显示观测时间；该字段重启后丢失，若要跨重启必须走 C。
- `coverage=[]` 时显示「暂无可显示的目标覆盖记录」，现有接口无法区分无绑定目标与目标读取失败。已绑定目标返回 `no_coverage` 时，保留目标行并显示暂无回读证据。接口维持现有字段。

**拟涉及文件/接口**

- 前端：[EdgeOne.vue](webui/frontend/src/views/EdgeOne.vue)、[types.ts](webui/frontend/src/types.ts)（类型已具备，通常无需改）、[step14-ui.test.mjs](webui/frontend/tests/step14-ui.test.mjs) / [edgeone-ui.test.mjs](webui/frontend/tests/edgeone-ui.test.mjs)。
- 接口：`GET /api/edgeone/status`、`GET /api/targets` 均保持现有契约；不新增字段、不新增存储。
- 与 I11-03 同步共享覆盖摘要。仪表盘只展示摘要，EdgeOne 页负责逐目标明细。

**实施顺序**

1. 在 `EdgeOne.vue` 增加 reason 中文映射与逐目标行（先不改后端）。
2. 处理 `no_coverage`、空数组、目标 ID 找不到、共享目标/别名显示。
3. 增加前端回归：两目标、完整/不完整、无证据、别名/共享、目标缺失。
4. 运行既有 EdgeOne/Step14 测试与前端构建；验证页面无时间/数量/历史文案。
5. 若用户后续要求显示时间，再另立「给覆盖证明增加 observed_at」小项，不并入本步。

**后续验收断言（实施时）**

- 一个站点绑定两个不同物理目标时，API 两条覆盖原样进入页面两行；`complete`/`reasons` 按目标显示，不合并、不串行。
- 同一物理目标两个别名只显示一条；两个站点共享目标时各站各一行，但文案不声称分别执行。
- 成功目标显示「覆盖完整」；失败/未派发/重启后显示「无回读证据」，不显示「同步失败」「上次成功时间」或「新增 N 条」。
- 配置调整/重启/手动清理后旧覆盖不残留；DNS-only 轮不清空时页面仍标「最近一次 EdgeOne 轮次」。
- 状态 GET 仍零云查询、零同步、零业务写入；前端轮询/卸载无晚到覆盖。
- 安全组行有影响范围提示；CVM/ECS 不出现「单台主机已同步」类文案。

##### 6.4 B 方案评估（不实施）

- **能做什么**：在 Logs 页增加资源 ID 过滤，或从站点卡片跳到 Logs；页面显示目标级通用历史。
- **不能做什么**：日志没有站点、云类型/地域、本地目标 ID、来源或轮次；共享目标只有一行；旧记录不能可靠回填；安全组操作无法拆实例。
- **拟涉及文件/接口**：`Logs.vue`、`EdgeOne.vue`、`types.ts`；若要精确关联，必须改 `publishTargetResult`/`logwriter.go`/`SyncLog`/`sync_logs`/`Logs`，这已变成新历史设计，不是「查阅现有历史」。
- **验证点**：共享目标只出现一行；按资源 ID 过滤不跨站点误归因；旧记录标注「无站点信息」；不显示每站数量。
- **结论**：不建议作为 I11-02 的站点级实现；最多作为独立的目标级日志入口，需另行决定。

##### 6.5 C 方案评估（只研究，不实施）

- **记录对象/粒度**：建议 `site_target_sync_records` 一行 = 一个轮次 × 一个站点 × 一个物理目标（最终 attempt；重试不重复）。字段至少：`id`、`round_started_at`/`round_finished_at` 或稳定 round ID、`zone_id`、`target_key`、`target_ids`、`cloud_type`、`region`、`resource_id`、`provider`、`config_epoch`、`site_protocol`/`site_ports`/`site_address_family`、`complete`、`reasons`、`target_outcome`、`target_error`（安全文案）、`current_version`、`pending_version`、`attempts`、`duration_ms`、`created_at`。目标级 `added`/`deleted` 可存，但必须标 `scope=target`；站点级数量需额外规划/写入归因，不能由现有字段直接得出。
- **采集时点**：目标最终 attempt 结束后，无论成功/失败都记录；成功用 `siteProofs`，失败记录 `no proof` 与目标级错误；或由增强后的目标事件异步写入。必须在目标组/site 映射仍可读取时采集。
- **身份**：以 `TargetIdentity` 作 `target_key`，保存当时的 `target_ids`、云类型/地域/资源 ID，不依赖当前绑定；`zone_id` 是当时站点；不要用显示名或时间接近。
- **保留/查询**：新增按 `zone_id + created_at` 或 `target_key + created_at` 的索引；默认保留最近 N 轮/天数（需用户决定），插入时机会式裁剪；`GET /api/edgeone/sites/{zone}/target-history?limit=` 按需查询，不进入 5 秒状态轮询；历史页默认折叠/分页。
- **解绑/重绑**：记录不可变；按当时 zone 展示，可标「已解绑」；重绑同一物理目标时用 `target_key` 延续/并列，按时间排序；不把旧记录挂到新目标 ID 上。
- **旧记录迁移**：`sync_logs` 没有 zone，无法可靠回填；建议新表从实施日起，旧日志保留为「目标级历史（无站点信息）」，页面明确起始日期。不要尝试按资源 ID/时间猜测。
- **异步/重复/成本**：事件订阅异步写会存在进程崩溃丢记录、写入失败 WARN、乱序/重复风险；唯一键 `(round_id, zone_id, target_key)` 可去重。直接写会让同步路径承担 SQLite 写失败/延迟。读成本可通过索引+limit 控制，但不能在每次 `/api/edgeone/status` 轮询中查历史。
- **兼容**：新增 schema 版本迁移（当前 `store.go` 版本需递增）；旧客户端/导出包不受影响（历史不进入配置包）；新表可为空，旧记录没有回填。
- **拟涉及文件**：`config/store.go`/新 store 文件、`syncer/target.go`/`syncer/syncer.go`、`webui/api/edgeone_history.go` 或 `edgeone_status.go`、`webui/api/deps.go`、`EdgeOne.vue`、`types.ts`、相应 Go/前端测试。
- **实施顺序**：schema+store 读写 → 目标完成/失败采集（含 site 映射与失败行）→ 查询 API（分页/保留）→ 页面 → 重启/解绑/重复/保留回归。
- **验证点**：每轮每站每目标一行；成功/失败/无证明；共享目标两行且目标级计数不重复求和；别名合并；解绑后历史保留；重启后历史保留而当前覆盖清空；重复事件不产生重复行；裁剪边界；旧日志不进入站点历史；状态轮询不读历史。
- **结论**：C 是唯一能回答「按站点和目标追溯历史」的方向，但成本最高，且逐站点增删数量仍需额外归因；如果用户后续需要历史，应选择 C 而不是 B，并单独裁决保留期/记录粒度。

##### 6.6 用户裁决

- **2026-12-08 用户选择 A「逐目标最新覆盖」**。本轮只记录研究，不实施；不新增 schema/历史表，不改接口，不改产品代码。
- 选择 A 的理由：现有 API 已有精确的逐目标 `complete`/`reasons`，只是页面未展示；能解决「看不到某个站点下某个物理目标的覆盖情况/原因」，且不会把 `no_coverage` 误写成失败或历史；成本最低，不与 I11-03（确认文案）、I11-09（别名展示）冲突。
- B 暂不作为站点记录；如果需要目标级日志入口，需单独确认它可以接受「不是站点历史」。
- C 如未来需要，按 §6.5 另行决策记录粒度/保留范围/异步落库方式；旧 `sync_logs` 不迁移。

#### 7. 边界与后续

- 本轮结论来自源码静态追踪、仓库外 overlay 测试、临时 SQLite、内存替身和前端模板夹具；没有真实云、真实 TEO 确认、真实浏览器/产品二进制/前端构建、Docker/Linux/远端 CI 证据，不能外推为生产验收或长期稳定。
- 方案 A 此后经用户授权实施。 [实施与验证](#i11-02-implementation)
- 本轮不修改 `Issue11.md` 其他 I11 条目；I11-02 以外的并行研究记录不属于本任务。

<a id="i11-02-implementation"></a>

### I11-02 实施与验证（2026-12-09）

- **授权与基线**　用户选择在两页摘要追加缺证目标数并授权实施及更新文档。实施前为干净的 `beta / d2ccf48`，与本地 `origin/beta` 一致。
- **覆盖摘要**　EdgeOne 页与仪表盘共用一套显示逻辑。分子为 `coverage[].complete` 为真的数量，分母为接口已归并的物理目标行数。有 `no_coverage` 时追加缺证数，例如「最近一次可用覆盖 1/3 · 1 个目标暂无回读证据」。数组为空时显示「暂无可显示的目标覆盖记录」。有待更新版本时提示无法判断覆盖是否对应该版本。状态 GET 刷新失败时，若已有最近一次成功响应，则标明保留的是上次结果。 [共享覆盖摘要](webui/frontend/src/edgeoneCoverage.ts)
- **逐目标明细**　EdgeOne 页在每个站点下提供独立折叠的「逐目标覆盖」。各行分别显示完整、不完整或暂无回读证据。已知原因译成中文，未知原因保留原码。安全组行说明规则影响组内关联实例。站点绑定和覆盖明细沿用 I11-09 的云产品、地域、资源 ID 与「目标记录 #N」。云资源管理显示对应的「目标记录 ID」。列表缺项或物理身份和证明不匹配时，明细回退为本地目标记录 ID 并提示当前列表未找到对应目标。 [EdgeOne 页](webui/frontend/src/views/EdgeOne.vue) · [云资源管理](webui/frontend/src/views/Targets.vue)
- **数据边界与分工**　该功能展示进程内最近可用的正式回读证据。`no_coverage` 统一表达缺证，历史、逐目标时间及实际增删仍以现有数据源各自的粒度为准。展开使用当前页面已有数据。确认主状态、查询和过渡说明由 [I11-03](#i11-03-implementation) 交付。I11-09 后续验收仍包括规则选择、清理、模拟及压缩提示。
- **自动化验证**　新增 4 项前端回归，覆盖两页摘要一致性、逐目标原因与空态、目标身份回退、目标记录 ID、状态刷新失败与卸载。`make all` 通过，包含前端生产构建、216 项前端测试、12 个 Go 包的非缓存 race 测试、`go vet` 和二进制构建。`git diff --check` 通过。
- **本地浏览器验证**　Chrome 158 加载生产构建及回环 API 夹具。验证各站点默认折叠、点击只展开本站点、展开零额外请求、轮询后保留展开状态、两页摘要一致及云资源列表使用真实记录 ID；记录到的 API 请求均为 GET。
- **交付范围**　本轮为 `beta` 本地工作树修复。真实云、远端 CI 与部署尚待验证。

## I11-03 「待确认」的含义和触发条件不清楚

- **位置**　「EdgeOne 回源」页 →「站点运行状态」→「确认」。截图中同一行显示「覆盖 1/1」「待确认」「查询错误：无」，待更新版本显示「未知」。对应 `confirmationLabel`。 [EdgeOne.vue](webui/frontend/src/views/EdgeOne.vue)
- **原因**　前端对未命中「已生效」「已确认，等待生效」和「结果未知」的状态统一显示「待确认」，没有区分当前没有显示待更新版本和已有待更新版本但尚未确认。按现有流程，站点确认针对待更新版本，在正式同步中满足所有绑定目标的覆盖条件并重查版本和网段相符后才触发。截图不足以判断该站点何时会有确认动作。 [Build8 Step 10](Build8.md#step-10)
- **当前进度**　已在 `beta` 工作树实施。 [实施与验证](#i11-03-implementation)

### I11-03 研究记录（2026-12-08）

#### 研究基线与边界

- 分支 `beta`，HEAD `cd0375bb12745e1ee5fabc3fee85183c48327c71`。本任务开始时工作树与暂存区干净；研究期间 `Issue11.md` 另有其他 I11 条目的并行研究记录写入，本任务只编辑 I11-03 小节，不覆盖其他条目。
- 本机 Go `1.27.4 darwin/arm64`、Node `26.7.0`。Go 验证全部在仓库外 `/tmp/fwalizer-i11-03/` 编写，通过 `go test -overlay` 加载进 `syncer` 与 `webui/api` 测试包；前端验证使用仓库真实 SFC 和 `/tmp` 临时测试文件。没有修改产品代码、正式测试、依赖、schema 或数据库，没有构建镜像、提交、推送或部署。
- 只使用本地 TEO/Provider 替身、内存过渡表和临时 SQLite；没有访问真实腾讯云、真实 EdgeOne 确认接口、真实防火墙或真实业务数据库。下文的「实测」均指这些隔离验证；涉及真实云端时序的结论另标「未验证」。
- 仓库内没有找到该截图文件；本节按 I11-03 原记录中的文字描述复现，不把截图之外的画面当作证据。

#### 结论摘要

1. **「待确认」不是单一状态，而是前端兜底文案。** `confirmationLabel` 只排除了 `actual_effective`、`accepted`、`unknown` 三类，其余全部落到「待确认」；因此它同时覆盖「从未查询」「查询失败」「没有待更新版本」「有新版未确认」「确认前置被阻断」「已生效但重启后失去内存证据」等情况。它也不表示等待用户手动确认；页面和 API 都没有手动确认入口。
2. **截图中的组合最可能来自「成功查询、没有待更新版本」或「换版已生效、进程重启后又完成一次 EdgeOne 轮、没有追踪记录」。** 第二种解释需要重启后至少完成一次 EdgeOne 轮；单纯重启时覆盖为 0/1，不会出现 1/1。`覆盖 1/1` 只证明最近一次正式执行留下了完整目标证明，不证明该证明属于当前待更新版本；`待更新版本：未知` 只表示 `pending_version` 为空。两者同时出现时，因为 `Next == nil`，本轮不会发送确认。
3. **「查询错误：无」只表示 `last_query_error == ""`，不证明查询成功。** 从未查询、进程重启、查询成功、以及「准备查询失败但发送前重查成功」都会得到空错误；发送前重查成功还会覆盖准备阶段的查询错误。反过来，查询失败但旧缓存仍在有效期内时，正式轮仍可能完成目标回写并发送确认（见实测场景 M）。
4. **自动确认是一条多级安全链，不是页面或定时器直接触发。** 依次需要来源启用/到期/预检准入、站点仍有 `Next`、站点全部实际绑定目标在最终成功 attempt 中取得同轮覆盖、当前/待更新版本与规范网段摘要及配置代次一致、发送前重查仍一致、先提交 `unknown`、限速后最终准入仍有效，最后才调用 `ConfirmOriginACLUpdate`。成功且返回 RequestId 才记 `accepted`；超时/网络等结果未知时只读复查，不自动重发。
5. **现有字段足以做保守的多类主状态区分（下文按八类展示），但不足以证明「为什么还没发送」。** 前端可准确区分「尚未查询」「查询失败」「无待更新版本」「有新版本待确认」「已确认，等待生效」「确认结果未知」「已生效」，也能显示「正在追踪版本」；但不能仅凭响应证明覆盖证明对应当前待更新版、发送前重查是否通过、是否被预检/调度阻断，或 `unknown` 究竟是已发送还是本地保存失败。用户已裁决先采用「简洁主状态 + 可展开说明，沿用现有字段」，不扩展只读接口，并同步调整仪表盘。

#### 一、展示字段从哪里来

**1. 前端两页**

- `EdgeOne.vue` 的 `confirmationLabel` 优先级为：`actual_effective` → `已生效`；`confirmation_state === 'accepted'` → `已确认，等待生效`；`'unknown'` → `结果未知`；其余 → `待确认`。`versionLabel` 把空串显示为「未知」；`coverageLabel` 用 `coverage` 数组中 `complete` 的数量显示「覆盖 x/y」，并把 `reasons` 原样拼在分号后；`查询错误` 用 `last_query_error || '无'`。这些函数在 `EdgeOne.vue` 和 `Dashboard.vue` 中各有一份，判定完全相同。 [EdgeOne.vue](webui/frontend/src/views/EdgeOne.vue) · [Dashboard.vue](webui/frontend/src/views/Dashboard.vue)
- 两页都轮询 `GET /api/edgeone/status`（间隔 5 秒），不提供手动确认按钮，也没有提交确认的 POST/PUT。`GET` 只读本机配置、进程内运行状态和 SQLite 确认记录，不访问 TEO，不写缓存/覆盖/过渡/配置。 [edgeone_status.go](webui/api/edgeone_status.go)
- 两页也有差异：`EdgeOne.vue` 始终显示「查询错误：无」，并显示 `protected_cidrs` 与 `transition_error`；`Dashboard.vue` 只在 `last_query_error` 非空时显示查询错误，且只有 `/api/sync/status` 的 `edgeone.enabled` 为真时才渲染站点卡。两页都没有渲染 `last_confirmation_error`、`actual_confirmed`、`last_query_request_id` 或 `transition_updated_at`。
- 结论：同一站点在两页的主体文案相同；仪表盘不会显示更多确认原因，反而会隐藏「查询错误：无」和过渡错误。只改 EdgeOne 页会造成两页语义分叉。

**2. `GET /api/edgeone/status` 的合并顺序**

接口先读 SQLite 站点配置和全部过渡记录，再读进程内 `EdgeOneRuntimeStatus()` 与 `RoundCoverage()`，最后按 `zone_id` 组装；配置里有站点就一定输出一项，即使进程从未查询过。 [edgeone_status.go](webui/api/edgeone_status.go)

| 字段 | 来源 | 缺省/空值语义 |
| --- | --- | --- |
| `current_version` / `pending_version` | 进程内最近一次**成功**查询的 `CurrentVersion` / `Next.Version` | 空串「未知」；可能是从未查询、查询失败、成功查无 `Next`，或重启后尚未查询 |
| `last_query_at` | 进程内最后一次成功查询（含缓存回退时传入的原快照时间） | `null` 表示本进程没有成功查询记录；存在时是「最近成功查询」，不是「最近一次尝试」 |
| `last_query_request_id` | 最近一次成功查询的 TEO RequestId | 不显示；失败查询不会清空旧值 |
| `last_query_error` | 最近一次写入状态时的查询错误 | `""` 不证明查询成功；成功重查会把它清空 |
| `planned_active_at` | 最近成功快照的计划切换时间 | 可为 `null`；缓存回退保留 |
| `coverage` | `RoundCoverage()` 按站点绑定目标重算；无证明时写 `complete:false, reasons:["no_coverage"]` | 不是数据库记录；进程重启后为空，旧证明可能来自上一轮/上一版本 |
| `confirmation_state` | 有 SQLite 过渡行时取行值；否则进程值；再否则默认 `not_attempted` | 只有 `not_attempted/unknown/accepted`；默认 `not_attempted` 同时覆盖「没有待更新版本」「从未确认」「重置后可重试」等情况 |
| `confirmation_request_id` | 过渡行/进程内确认结果 | `accepted` 时是确认请求的 RequestId；`unknown` 可能为空 |
| `last_confirmation_error` | 进程内确认诊断；有 `unknown` 行且指纹不匹配时给固定文案 | 前端当前不显示 |
| `actual_effective` / `actual_active_at` / `actual_confirmed` | 进程内查询状态；`actual_confirmed` 来自当前版 `IsPlaned`（可选） | `actual_effective` 只在内存中；重启后丢失；`actual_confirmed` 前端不显示 |
| `transition_base_version` / `transition_pending_version` / `transition_updated_at` | SQLite 过渡行 | `base == pending` 时 `transition_pending_version` 输出空串；记录读取失败时另有 `transition_error` |
| `protected_cidrs` / `transition_error` | SQLite 行 + 进程内未落库保护 | 空数组表示已知无保护；`transition_error` 非空不能当作无保护 |
| 顶层 `enabled` / `effective` / `next_due_at` | `Status()` 的来源调度摘要 | 前端确认标签不使用；仪表盘用 `enabled` 决定是否显示卡片 |

- **进程内状态**：`edgeStatus`（版本、查询时间/错误、确认运行态、实际生效、过渡摘要）、`edgeCache`、`roundCoverage`、`confirmedMem`、`unsavedTransitions`。`EdgeOneRuntimeStatus()` 只复制进程状态，不读 SQLite；`RoundCoverage()` 只复制上一轮/本轮证明。 [edgeone_round.go](syncer/edgeone_round.go)
- **SQLite 过渡记录**：`edgeone_origin_transitions` 固定三种确认状态，保存 `base_version`、`pending_version`、`pending_cidrs_json`、`protected_cidrs_json`、`confirmation_request_id`、`updated_at`。它属于本机运行态，不进入配置包导出。 [store_edgeone_transition.go](config/store_edgeone_transition.go)
- **默认值**：没有运行时，站点字段是零值；`confirmation_state` 被接口补成 `not_attempted`；`coverage` 对每个绑定物理目标补 `no_coverage`；`protected_cidrs` 为 `[]`。因此「接口返回 200」不等于「已取得任何版本/查询证据」。

**赋值分支速查**

| 分支 | 实际写入/保留 | 页面含义 |
| --- | --- | --- |
| `queryErr == ""` 且 `Next != nil` | 清空错误、写 `LastQueryAt=queryAt`、RequestId、当前版、待更新版、计划时间；若待更新指纹变化，清空进程内确认状态/RequestId/诊断 | 成功查询；只有此时 `last_query_error` 必为空 |
| `queryErr == ""` 且 `Next == nil` | 同样写成功时间和当前版，但 `PendingVersion=""`；这个分支本身不清理确认状态 | 成功查无待更新版；`actual_effective` 另由追踪指纹决定 |
| `queryErr != ""` | 只写 `LastQueryError`；不清空旧 `LastQueryAt`、当前/待更新版、RequestId、覆盖证明 | 查询失败，但可能仍显示上次成功结果 |
| 发送前重查成功 | 与成功查询相同，会推进 `LastQueryAt` 并清空准备阶段的错误 | 即使本轮准备查询失败，最终也可能显示「查询错误：无」 |
| 无 SQLite 过渡行 | 接口把 `confirmation_state` 补为 `not_attempted`，`transition_*` 为空 | 不能区分「从未确认」「没有待更新版」「已生效后记录已释放」 |
| 过渡行 `unknown` | 接口输出 `unknown`；运行态指纹不匹配时给固定诊断 | 结果未知；不证明请求已发送 |
| 过渡行 `base == pending` | `transition_pending_version` 输出空串，但 `protected_cidrs` 可能仍有残留 | 当前没有活动待更新版，只有释放后的保护残留 |
| 过渡行 `base != pending` | `transition_pending_version` 输出待更新版本 | 本机过渡记录仍在追踪某个待更新版 |
| 待更新指纹变化 | 成功查询发现新指纹时清空运行态确认状态；`planEdgeOneTransition` 的新指纹分支把持久状态重置为 `not_attempted`（旧保护按规则保留） | 旧 accepted/unknown 不应套到新指纹；页面应重新判断 |

**3. 为什么 `待更新版本` 会是「未知」**

`pending_version` 只来自一次有效快照的 `snapshot.Next`。服务端解析规则是：`Status` 必须是 `online` 或 `updating`；当前版必须存在且有版本号；`NextOriginACL` 可以整体缺失；一旦存在，待更新版必须有版本号和有效的 `PlannedActiveTime`；两个地址族整体为空会报错；当前版 `ActiveTime`/`IsPlaned` 是可选诊断字段，缺失或格式异常不使查询失败。 [teo.go](provider/teo.go) · [teo_test.go](provider/teo_test.go)

因此 `pending_version == ""` 至少有四种来源：

1. 成功查询且云端确实没有待更新版（有效状态）；
2. 从未查询（进程没有状态）；
3. 查询失败且没有可回退快照（进程只有错误）；
4. 进程重启后只有 SQLite 过渡记录，还没有新查询。

接口的 `current_version`、`last_query_at`、`last_query_error`、`transition_pending_version` 可以部分区分它们，但单独的「待更新版本：未知」不能。

**4. `actual_effective` 的内存边界**

`setEdgeSiteQueryStatus` 在成功查询时计算：只有快照 `Next == nil`，且本轮传入的过渡记录仍是活动过渡（`base != pending`）并与当前版版本号/规范前缀完全匹配，才把当前指纹写入 `activationFingerprint` 并置 `actual_effective=true`。待更新版成为当前版后，`planEdgeOneTransition` 会删除已释放的过渡记录；同一进程内后续查询因 `activationFingerprint` 仍等于当前指纹而继续显示「已生效」。进程重启后内存指纹为空，SQLite 记录也已删除，再查询同一云端状态不会重新证明生效，`actual_effective` 回到 `false`。该行为有实测（场景 K/L），也是当前「重启后待确认」的一个真实来源。 [edgeone_round.go](syncer/edgeone_round.go) · [edgeone_protection.go](syncer/edgeone_protection.go)

`actual_confirmed` 只是当前版 `IsPlaned` 的可选值，页面没有使用；不能把 `actual_effective=true` 解释为「确认请求已受理」，也不能把 `actual_confirmed=null` 解释为「未确认」。

#### 二、自动确认何时才会发送

**1. 调度和来源准入**

- 只有正式 `Run` 的定时/触发/恢复轮会进入 `runScheduledRound`；EdgeOne 必须启用、总同步未暂停、未 Stop，并且本轮 `edgeDue` 为真。首次启用、新站点、手动触发、恢复会强制实际查询；仅 DNS 到期时可以复用有效 EdgeOne 缓存，但不会执行 EdgeOne 目标写入或确认。 [syncer.go](syncer/syncer.go) · [edgeone_round.go](syncer/edgeone_round.go)
- 强制查询失败时，如果最后成功快照仍属于当前站点/凭据、年龄小于 EdgeOne 间隔、未跨过已观察到的计划切换时间，可以回退使用并记录查询错误。该缓存回退仍可能被当作完整输入进入目标执行和确认；这不是「查询失败必然零确认」。
- 双开时全局预检必须先通过；单源 EdgeOne 时以 EdgeOne 输入完整为 `edgeWrite` 条件。预检阻断、数据不足、冲突读取失败都会让 `edgeWrite=false`，从而不进入目标执行，也不调用 `ConfirmEdgeOneSites`。 [edgeone_round.go](syncer/edgeone_round.go)

**2. 目标执行与站点证明**

- 只有 `edgeWrite` 为真才调用 `syncAllStateWithInput(..., edgeActive=true)`；它在轮前清空 `roundCoverage`，对每个物理目标执行目标链。 [syncer.go](syncer/syncer.go)
- 站点证明 `SiteCoverage` 记录 `Current`、`Pending`、`SnapshotDigest`、`ConfigEpoch`、`Complete`、`HasConflicts`、`Reasons`；只有最终成功 attempt 的证明会写入本轮覆盖。中间失败 attempt 的证明被丢弃；最后一次清理重试耗尽的 `success + cleanup_deferred` 例外仍保留证明。 [site_coverage.go](syncer/site_coverage.go) · [target.go](syncer/target.go)
- `siteProofsReady` 以站点全部**实际绑定物理目标**（按 `TargetIdentity` 去重）为分母，要求每个目标都有证明、`Complete && !HasConflicts`，并且 `Current`、`Pending`、`SnapshotDigest`、`ConfigEpoch` 与当前快照/代次完全一致。没有绑定目标或 `snapshot.Next == nil` 直接返回 false。 [edgeone_confirm.go](syncer/edgeone_confirm.go)

**3. 确认去重、重查与发送**

- `ConfirmEdgeOneSites` 在目标执行后运行；若来源关闭、总暂停、Stop、过渡存储未接线、站点数据不可用或 `Next == nil`，直接跳过。 [edgeone_confirm.go](syncer/edgeone_confirm.go)
- 同一指纹（待更新版本 + 规范前缀集合）已有 `accepted` 时跳过；已有 `unknown` 时只做一次只读 `DescribeOriginACL`，不重发；进程内 `confirmedMem` 命中时按已确认处理。accepted 的跳过发生在覆盖检查之前，因此不因本轮目标回读暂时失败而重发。
- 通过去重后，`confirmOneSite` 再读一次过渡记录，并额外执行一次 `DescribeOriginACL` 作为发送前重查；当前版本/规范前缀、待更新版本/规范前缀任一变化，零发送并留下「发送前重查发现版本或网段变化，本轮未发送」诊断。
- 重查通过后，先在协调器稳定区复核 `canConfirmEdgeOne`（未停止、运行时状态指针与配置代次一致、总同步与 EdgeOne 启用、当前站点绑定 key 未变），再持久化 `unknown` 和过渡保护；提交失败或 CAS 失败仍为零发送。
- TEO 客户端等待限速/预算后，在交给 SDK 前再次调用 `admit`，在稳定区复核同一组准入条件；准入撤销或限速等待超时属于 `NotSent`，客户端明确标记未交给 SDK。 [teo.go](provider/teo.go)
- 最终请求只以 `ZoneId` 调用；腾讯云确认接口没有版本条件参数。只有成功响应带非空 RequestId 才记 `accepted`。 [teo.go](provider/teo.go)

**4. 结果分类**

| 结果 | 持久化/运行态 | 是否允许再次尝试 |
| --- | --- | --- |
| 请求前明确未发送（NotSent：参数校验、限速等待超时、准入撤销） | 条件撤销本次 `unknown`，恢复 `not_attempted`；撤销失败则保留 `unknown` 并记诊断 | 可，下一轮重新核验覆盖/重查 |
| 服务端明确拒绝或权限不足 | 重置为 `not_attempted`，诊断「确认未执行或服务端明确拒绝，允许下一轮重试」 | 可，下一轮重新尝试 |
| 超时、网络错误、SDK 已接收但结果不可知 | 保持 `unknown`，诊断「确认结果未知（超时或网络错误）」 | 不可自动重发；只读复查，只有新指纹或明确未执行证据才重新准入 |
| 成功但 RequestId 为空/响应不完整 | 不记 `accepted`；按未知处理 | 不自动重发 |
| 成功且 RequestId 非空，但 `accepted` 保存失败 | SQLite 仍可能是 `unknown`，进程内 `confirmedMem` 记住已确认；运行态显示「确认成功但状态保存失败或指纹已变化」 | 同指纹本进程不重发；重启后只能按 `unknown` 只读复查 |
| `OperationDenied.LatestVersionNow` | 不记 `accepted`；只读复查当前状态；诊断「云端已是最新版本，未记录 accepted」 | 不伪造 accepted；复查失败或仍未切换时进入退避复查，复查已无待确认工作时跳过 |

- 需要强调：`unknown` 并不证明请求已经发出，也不证明没有发出；它可能来自发送后超时，也可能来自 accepted 保存失败、撤销失败或重启前的前置 `unknown`。页面没有足够信息区分。
- `accepted` 只证明腾讯云返回了 RequestId，不证明新版本已经成为当前版；还要继续观察 `Next == nil` 且当前版指纹匹配。

**5. 明确不会发送确认的情况**

- EdgeOne 未启用、总同步暂停、Stop、站点绑定被删/改、配置代次已变；
- 本轮预检阻断、EdgeOne 数据不完整、过渡表读取失败；
- 成功快照没有 `Next`；
- 任一实际绑定目标没有最终成功 attempt、证明不完整/有冲突、版本/摘要/代次不匹配；
- 同一指纹已是 `accepted` 或 `unknown`（`unknown` 只读复查）；
- 发送前重查发现版本或网段变化；
- `unknown` 前置提交失败；
- TEO 限速后最终准入撤销且明确未发送；
- 旧保护尚未保存、替换旧指纹会丢失保护证据而写入失败时，延后确认。

#### 三、状态对照表

下表把「用户可能看到的情况」「现有 API 证据」「当前文案」「建议主状态（用户已选方向，逐字仍可微调）」「是否可能发送确认」「证据来源」放在一起。`覆盖` 均指 `coverage` 数组的最近一轮结果；`最近查询` 在现有文案中指 `last_query_at`，实际上它是最近**成功**查询时间。

| # | 用户看到的情况 | 现有 API 可用证据 | 当前页面文案 | 候选主状态与说明 | 是否可能发送确认 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 本进程从未查询过 | `current_version=""`、`pending_version=""`、`last_query_at=null`、`last_query_error=""`、`confirmation_state=not_attempted`、`coverage=[{complete:false,reasons:["no_coverage"]}]` | 当前版本未知；待更新版本未知；最近查询暂无记录；覆盖 0/1；no_coverage；确认：待确认；查询错误：无 | **尚未查询**；说明「还没有取得 EdgeOne 版本信息，等待下一次正式同步查询」；不把空错误显示成「无」 | 否 | 实测 API 默认值 + 前端夹具 |
| 2 | 成功查询且没有待更新版 | 同 #1，但 `current_version="v1"`、`last_query_at` 非空、`last_query_error=""`、`coverage` 目标完整（1/1） | 当前版本 v1；待更新版本未知；最近查询有值；覆盖 1/1；确认：待确认；查询错误：无 | **无待更新版本**；说明「最近一次成功查询没有待更新版本，无需确认」；展开注明「刚完成换版后重启，不会保留已生效标记」 | 否：`snapshot.Next == nil` | 实测 syncer 场景 A、API 载荷、前端夹具 |
| 3 | 查询失败且没有旧观察 | `current_version=""`、`pending_version=""`、`last_query_at=null`、`last_query_error` 非空、`coverage` 为 no_coverage、`confirmation_state=not_attempted` | 待确认；查询错误：<安全错误>；最近查询暂无记录；覆盖 0/1；no_coverage | **查询失败**；说明「尚无可用的版本信息，等待重试」；显示最近错误 | 否：没有数据进入目标执行 | 实测 syncer 场景 C |
| 4 | 查询失败但保留上次成功观察 | `current_version="v1"`、`pending_version` 可能为空/非空、`last_query_at` 是旧的成功时间、`last_query_error` 非空、`coverage` 可能仍是上一轮 | 待确认/已确认等 + 查询错误 X；最近查询显示旧时间，容易被读成「本轮查询时间」 | **查询失败，显示上次结果**；把旧时间改称「最近成功查询」；展开显示失败原因 | 视情况：若旧缓存仍有效、有 `Next`、覆盖/重查/准入通过，仍可发送（场景 M）；无 `Next` 时不发送 | 实测场景 D（无 Next）与 M（有 Next 且最终发送） |
| 5 | 有待更新版但覆盖不足 | `pending_version="v2"`、`coverage` 0/1 或包含 `s1_uncovered`/`snapshot_unavailable`/`conflict` 等、`confirmation_state=not_attempted` | 待确认；覆盖 0/1；原始 reason | **有新版本待确认**；说明「已发现待更新版本 v2，最近一轮覆盖尚未完成」；展开显示逐目标原因 | 否：`siteProofsReady=false` | 实测 syncer 场景 F；既有 `TestStep10IncompleteCoverageSendsZero`、`TestStep10TwoBoundTargets/one_target_missing_sends_zero` |
| 6 | 有待更新版、页面 1/1，但本轮目标链被预检阻断，1/1 是上一版证明 | `pending_version="v2"`、`last_query_error=""`、`coverage` 为上一轮完整证明（其 `Pending` 为空，未返回给前端）、`confirmation_state=not_attempted`；EdgeOne 页只使用现有状态 GET | 待确认；覆盖 1/1；查询错误无；看起来「覆盖齐全但未确认」 | **有新版本待确认**，并显示「最近一次可用覆盖 1/1，无法判断是否对应待更新版本」 | 否（本轮）；下一轮预检解除并重新取得证明后才可能 | 实测 syncer 场景 E |
| 7 | 覆盖齐全、重查匹配、确认成功 | `pending_version="v2"`、`coverage` 1/1、`confirmation_state=accepted`、`confirmation_request_id` 非空 | 已确认，等待生效 | **已确认，等待生效**；显示 RequestId 和「等待 v2 成为当前版」 | 恰好发送一次；同指纹跨轮/重启不重发 | 实测场景 G/J；既有 `TestStep10HappyPathAndCrossRoundDedupe`、`TestStep10AcceptedFingerprintSurvivesRestart` |
| 8 | 发送前重查发现版本/网段变化 | 运行态 `pending_version` 可能已变成 v3；过渡行仍是 v2 `not_attempted`；`coverage` 是 v2 证明；`last_confirmation_error` 含「发送前重查」；`last_query_error=""` | 待确认；覆盖 1/1；查询错误无；诊断不显示 | **有新版本待确认**；展开显示「上次发送前重查发现变化，本轮未发送；等待下一轮重新规划」 | 否（本轮）；下一轮重新覆盖后可再尝试 | 实测场景 H |
| 9 | 确认超时/网络未知 | `confirmation_state=unknown`、`last_confirmation_error` 非空、`coverage` 可能完整、`pending_version` 仍在 | 结果未知 | **确认结果未知**；说明「请求结果未能确认，只会只读复查，不会自动重发」；展开显示安全诊断 | 已发送一次；不自动重发 | 实测场景 I；既有 `TestStep10TimeoutOnlyRechecks` |
| 10 | `unknown` 后重启 | SQLite 行 `unknown`，运行时版本/查询为空，`coverage` no_coverage，固定诊断「确认结果未知，需只读复查」 | 结果未知 + 覆盖 0/1；查询错误无；最近查询暂无记录 | **确认结果未知**；说明「本机只有未知记录，尚未复查」 | 否：只读复查 | 既有 `TestEdgeOneStatusReadsLocalStateOnly`、`TestStep10TimeoutOnlyRechecks` 的重启/新指纹分支 |
| 11 | 明确拒绝或权限不足 | 过渡行被重置为 `not_attempted`，`last_confirmation_error` 含「允许下一轮重试」，`coverage` 完整 | 待确认 | **有新版本待确认**；展开显示「上次未执行或服务端明确拒绝，下一轮可重试」 | 本轮未生效；下一轮可再次发送 | 实测场景 N |
| 12 | 明确未发送（限速等待超时/最终准入撤销） | `not_attempted` 或撤销失败时 `unknown`；`last_confirmation_error` 为对应安全文案；`coverage` 完整 | 待确认/结果未知 | **有新版本待确认**；展开区分「明确未发送」与「结果未知」 | 本轮零发送；下一轮可重新准入 | 静态 + 既有暂停/SDK 门槛回归；本轮未新增该路径 overlay |
| 13 | 重启后只有过渡记录（未尝试） | `current_version=""`、`pending_version=""`、`last_query_at=null`、`last_query_error=""`、`transition_pending_version="v2"`、`confirmation_state=not_attempted`、`coverage` no_coverage | 正在追踪版本 v2；待更新版本未知；覆盖 0/1；确认：待确认；查询错误：无 | **正在追踪版本 v2**；说明「本进程尚未查询，确认记录来自本机过渡表」 | 否：没有本轮快照/证明 | 实测前端夹具 + API 结构；`TestEdgeOneStatusReadsLocalStateOnly` 证明只读本机行 |
| 14 | 同进程观察到新版本已生效 | `actual_effective=true`、`current_version="v2"`、`pending_version=""`、`coverage` 1/1、过渡记录已删除 | 已生效 | **已生效**；说明「已观察到 v2 成为当前版且规范网段一致」 | 不再需要确认；旧 accepted 记录已释放 | 实测场景 K/L |
| 15 | 已生效后进程重启，并完成一次 EdgeOne 轮 | `actual_effective=false`、`current_version="v2"`、`pending_version=""`、`last_query_at` 非空、`last_query_error=""`、过渡记录为空、`coverage` 1/1 | 待确认；待更新版本未知；覆盖 1/1；查询错误无（就是截图组合的一种可能） | **无待更新版本**；展开注明「若刚完成换版，重启后不保留已生效标记」；不声称已生效 | 否：没有 `Next` | 实测场景 K + 前端夹具 |
| 16 | 有待更新版且覆盖 1/1，但确认尚未发送（无诊断） | `pending_version="v2"`、`coverage` 1/1、`confirmation_state=not_attempted`、`last_confirmation_error=""` | 待确认；覆盖 1/1；查询错误无 | **有新版本待确认**；说明「是否发送由正式同步的覆盖、重查和准入共同决定」；不写「即将确认」 | 可能在本轮稍后发送；也可能被调度/预检阻断；仅凭页面不能确定 | 静态推断（代码顺序）+ 实测 G/H 的边界；证据不足以区分 |
| 17 | `Next` 暂时消失但当前版尚未匹配 | `current_version="v1"`、`pending_version=""`、`transition_pending_version="v2"`、`confirmation_state=accepted/unknown`、`last_query_error=""` | 已确认/结果未知 + 正在追踪版本 v2 | **已确认，等待生效** 或 **确认结果未知**；说明「待更新版暂未出现，不会重发」 | 否：`Next == nil`；只读观察 | 既有 `TestBuild8PendingDisappearanceIsNotActivation` |
| 18 | 旧过渡记录与新待更新版同时存在 | 运行态 `pending_version="v3"`；SQLite 行 `pending_version="v2"`、`accepted`；接口仍把行状态覆盖到 v3 上 | 已确认，等待生效（对 v3 是误导） | 前端-only 无法可靠修正；需要接口按指纹关联或标记 `transition_state`。**单列证据缺口** | 实际是否发送由正式轮决定；该组合主要出现在过渡写入失败/状态读取窗口 | 实测 API 场景 `TestI1103StatusStaleTransitionOverlay`；来源为静态实现 + 临时表测试 |

补充：#15 的 `coverage 1/1` 只会在重启后再次完成一次 EdgeOne 轮时出现；单纯重启时 `roundCoverage` 为空，目标显示 `no_coverage`（与 I11-02 的重启行一致）。

补充：上表 #1/#2/#3/#4 的「覆盖」都可能显示 `暂无覆盖记录` 吗？真实接口对每个绑定目标至少返回一项 `no_coverage`，只有没有目标或目标表读取失败才返回空数组；因此正常配置下更常见的是「覆盖 0/1；no_coverage」，而不是「暂无覆盖记录」。前端当前把原始 reason 直接展示，`no_coverage`、`s1_uncovered` 等内部代码对用户不友好。

#### 四、现有响应无法区分的情况与证据缺口

1. **没有新版本 vs 已生效后重启。** 二者都可能是 `current_version="v2"`、`pending_version=""`、`last_query_at` 非空、`coverage` 1/1、`actual_effective=false`、无过渡记录。当前接口没有持久化「最近一次生效观察」，所以无法在后一种情况区分「从未有待更新版」与「刚完成换版」。用户已裁决：前端显示「无待更新版本」，不声称已生效。
2. **覆盖 1/1 是否属于当前待更新版。** `coverage` 只有目标级 `complete/reasons`，不输出证明对应的 `Current/Pending/SnapshotDigest/ConfigEpoch`，也不输出证明时间。页面无法判断 1/1 是本轮、上一轮还是上一版本；实测 #6 已构造出「待更新 v2 + 覆盖 1/1 + 确认不可能发送」。
3. **待更新版存在但未确认的原因。** `not_attempted` 可能是：本轮还没轮到、预检/覆盖未通过、发送前重查变化、明确未发送、明确拒绝后重置、`unknown` 前置提交失败。只有部分情况在 `last_confirmation_error` 留下诊断，而该字段当前不渲染。
4. **`unknown` 的真实含义。** 已发送但超时、响应缺 RequestId、accepted 保存失败、撤销失败、进程重启前的前置 `unknown` 都会是 `unknown`；接口没有「是否已交给 SDK」「是否已收到 2xx」的独立字段。
5. **`accepted` vs 实际生效。** accepted 只证明 RequestId；`actual_effective` 只在内存中成立，重启后丢失。已生效不证明确认曾被受理，已受理也不证明已生效。
6. **`查询错误：无` 的真实含义。** 它不证明查询成功；实测 M 中准备查询失败，但发送前重查成功后最终 `last_query_error` 为空。页面也没有「本轮查询失败但已用缓存」的字段。
7. **`last_query_at` 的标签。** 它实际是最近成功查询时间，缓存回退时保留原快照时间；页面写「最近查询」，在失败后容易被误解为本轮时间。
8. **旧过渡行与新待更新版的指纹关联。** `handleGetEdgeOneStatus` 按 `ZoneId` 直接套用 SQLite 行的 `confirmation_state`，没有校验行与运行态 `pending_version`/指纹是否一致；实测 #18 可以把 v2 的 accepted 显示到 v3 上。正常轮次会在 `planEdgeOneTransition` 中重置该行，但过渡写入失败或状态读取窗口仍可能出现。此问题不能靠前端文案修复。
9. **`actual_confirmed` 未使用。** 接口返回 `IsPlaned`，但页面未解释其语义；在真实云端 `IsPlaned` 缺失时它是 `null`，不能据此推断确认结果。
10. **覆盖原因代码未翻译。** `no_coverage`、`s1_uncovered`、`snapshot_unavailable`、`address_family_missing`、`conflict`、`unsupported` 等直接出现在页面；这与「待确认」无关，但会进一步降低可读性。

#### 五、截图能证明与不能证明什么

**能证明（按接口字段解释）**

- `覆盖 1/1`：接口在该次渲染时返回了一个绑定物理目标的 `coverage` 项，且 `complete && !has_conflicts`。覆盖来自 `RoundCoverage()`，所以本进程至少执行过一次 EdgeOne 目标轮（或页面测试夹具伪造了同样载荷）。
- `待确认`：渲染时 `actual_effective=false`，且 `confirmation_state` 不是 `accepted`/`unknown`（或为空/`not_attempted`）；它**不**证明「确认请求失败」，也**不**表示需要用户操作。
- `查询错误：无`：渲染时 `last_query_error == ""`；可能是成功、从未查询、重启后未查询，或后续成功重查覆盖了早先失败。
- `待更新版本：未知`：渲染时 `pending_version == ""`；可能是成功查无 `Next`、从未查询、查询失败无缓存，或重启仅过渡记录。

**不能证明**

- 不能证明当前版本是什么（截图没有给出 `current_version`）；不能证明最近一次查询成功；
- 不能证明过去没有发送过确认（accepted 行可能在版本生效后被释放删除）；
- 不能证明覆盖 1/1 属于当前待更新版或同一轮；
- 不能证明站点是否会再次出现 `Next`、何时会确认；
- 不能证明 EdgeOne 开关/总暂停/预检/绑定是否满足发送条件。
- 若截图确实是「当前进程成功查询且无待更新版」，则可推出本轮不会发送确认；若截图是「生效后重启」，同样不会发送。但这两种解释都不能从截图单独锁定。

**需要补取的证据**

- 同一时刻 `GET /api/edgeone/status` 的完整响应（至少 `current_version`、`pending_version`、`last_query_at`、`last_query_error`、`confirmation_state`、`confirmation_request_id`、`last_confirmation_error`、`transition_base_version`、`transition_pending_version`、`transition_updated_at`、`actual_effective`、`coverage`）；
- 最近一次正式轮的日志/目标结果，确认是否执行 EdgeOne 及目标是否成功；
- 同一待更新版本的站点覆盖证明（`SiteCoverage` 的版本/摘要/代次）；
- SQLite `edgeone_origin_transitions` 行与 `updated_at`；
- 若怀疑已确认，确认请求的 RequestId 与后续 `Next`/当前版观察记录。

#### 六、隔离验证记录

**基线**

```text
git rev-parse --abbrev-ref HEAD  -> beta
git rev-parse HEAD               -> cd0375bb12745e1ee5fabc3fee85183c48327c71
git status --porcelain           -> 开始时为空
```

**既有回归（实际运行）**

```text
go test ./provider -run 'TestTEOResponseConversionMatrix|TestTEOOriginACLCurrentPlanFields|TestTEOConfirmErrorEvidence' -race -count=1 -v
  -> PASS（含 21 个响应矩阵子用例、LatestVersionNow/PreSendTimeout/MissingRequestId、IsPlaned/ActiveTime）

go test ./syncer -run '^TestStep10HappyPathAndCrossRoundDedupe$' -race -count=1 -v
  -> PASS

go test ./syncer -run 'TestStep10(UnknownSaveFailureSendsZero|IncompleteCoverageSendsZero|AcceptedSaveFailureDoesNotResend|TimeoutOnlyRechecks|DNSFailureStillConfirmsCompleteEdgeOne|LatestVersionNowDoesNotMarkAccepted|RecheckPrefixChangeSendsZero|AcceptedFingerprintSurvivesRestart)$' -race -count=1 -v
  -> PASS

go test ./syncer -run 'TestStep10TwoBoundTargets|TestBuild8PendingDisappearanceIsNotActivation' -race -count=1 -v
  -> PASS（两目标全覆盖确认 1 次；缺一个目标确认 0 次；Next 消失但 current 未匹配不算生效）

go test ./webui/api -run 'TestEdgeOneStatus' -race -count=1 -v
  -> PASS（只读本机状态、未知诊断、nil 依赖 503）

cd webui/frontend && node --test --test-timeout=30000 tests/step14-ui.test.mjs
  -> 23/23 PASS

cd webui/frontend && node --test --test-timeout=30000 tests/edgeone-ui.test.mjs
  -> 11/11 PASS
```

**仓库外 overlay 实测**

```text
go test -overlay=/tmp/fwalizer-i11-03/overlay-syncer.json ./syncer \
  -run '^TestI1103' -race -count=1 -timeout=10m -v
  -> 14/14 PASS

go test -overlay=/tmp/fwalizer-i11-03/overlay-api.json ./webui/api \
  -run '^TestI1103' -race -count=1 -timeout=10m -v
  -> 4/4 PASS

cd webui/frontend && node --test --test-timeout=30000 /tmp/fwalizer-i11-03/ui_i11_03.test.mjs
  -> 11/11 PASS
```

Go overlay 用例随后以 `-race -count=2` 复跑，`syncer` 与 `webui/api` 包均 `ok`；前端临时文件再次单独运行，仍 11/11 PASS。未出现数据竞争或时序失败。

| 实测用例 | 断言要点 |
| --- | --- |
| `TestI1103SuccessNoPendingLooksLikeScreenshot` | 成功查询无 `Next`：确认 0 次；当前 v1、待更新空；`last_query_error` 空；覆盖证明完整且 `Pending=""`；无过渡行 |
| `TestI1103NeverQueriedHasNoRuntimeState` | 构造 Syncer 不触发 TEO；进程状态与覆盖为空 |
| `TestI1103QueryFailureWithoutObservation` | 查询失败：`last_query_error` 非空、`last_query_at` 为空、无版本/覆盖、确认 0 次 |
| `TestI1103QueryFailureKeepsOldObservation` | 失败但有效缓存：保留 v1、保留旧 `last_query_at`、RequestId 不被伪造、确认 0 次 |
| `TestI1103StaleCoverageWithPendingAndBlockedPreflight` | 预检重叠阻断：运行态待更新 v2，但覆盖证明仍是上一轮 `Pending=""` 的 1/1；确认 0 次 |
| `TestI1103PendingButCoverageIncompleteSendsZero` | 目标新增失败：无最终证明，确认 0 次 |
| `TestI1103FullCoverageSendsExactlyOnce` | 齐全覆盖 + 重查匹配：确认 1 次、accepted/RequestId 落库；同指纹下一轮仍 1 次 |
| `TestI1103RecheckChangeSendsZeroLeavesHiddenDiagnostic` | 准备 v2、重查 v3：确认 0 次；运行态显示 v3；`last_confirmation_error` 含「发送前重查」 |
| `TestI1103TimeoutUnknownThenReadOnly` | 超时：确认 1 次、`unknown`；下一轮只增加 Describe、不增加确认 |
| `TestI1103AcceptedSurvivesRestart` | accepted 行跨新 Syncer：确认 0 次 |
| `TestI1103EffectiveLostAfterRestart` | 同进程观察到 v2 生效且过渡行删除、`actual_effective=true`；重启后再执行一次正式轮，同一云端状态 `actual_effective=false`、无确认记录、覆盖仍 1/1 |
| `TestI1103EffectiveMemoryEvidenceOnly` | 同进程后续查询继续保留「已生效」内存观察 |
| `TestI1103QueryFailureCanStillConfirmWithFreshCache` | 首轮目标失败缓存快照；次轮准备查询失败但有效缓存回退、发送前重查成功：确认 1 次；最终 `last_query_error` 被重查成功清空 |
| `TestI1103ExplicitDeniedResetsAndRetries` | 明确拒绝：落库 `not_attempted` + 「允许下一轮重试」；下一轮再次发送（累计 2 次） |
| API `TestI1103StatusNeverQueriedDefaults` | 接口默认 `not_attempted`、`no_coverage`、空版本/时间/错误 |
| API `TestI1103StatusSuccessNoPendingPayload` | 截图相似载荷：v1/待更新空/查询时间/空错误/覆盖 1/1/not_attempted |
| API `TestI1103StatusStaleTransitionOverlay` | 旧 v2 accepted 覆盖到运行态 v3 上：响应出现 v3 + accepted + transition_pending v2，证明指纹未关联 |
| API `TestI1103StatusReadHasNoTEOOrWrite` | 真实 Syncer + TEO 计数替身：GET 前后 Describe/Confirm 均为 0；过渡/站点/目标数量不变 |
| 前端 `截图相似` | 真实 SFC 输出「覆盖 1/1」「待确认」「查询错误：无」「待更新版本 未知」 |
| 前端 `同样显示待确认（v2）` | 有 v2 时仍输出「待确认」，证明同一文案覆盖两种业务状态 |
| 前端 `从未查询` / `重启只有过渡记录` | 输出待确认/正在追踪/查询错误无；真实 API 下覆盖为 0/1 + `no_coverage` |
| 前端 `accepted/unknown/已生效` | 三态分别输出「已确认，等待生效」「结果未知」「已生效」 |
| 前端 `last_confirmation_error 不显示` | 输入含「发送前重查…」时页面不出现该诊断 |
| 前端 `覆盖原因直接显示内部代码` | 输出「覆盖 0/1；no_coverage」 |
| 前端 `仪表盘同一接口` | 仪表盘输出相同主状态，但不显示空查询错误；只读 GET |
| 前端 `页面访问只读` | EdgeOne/仪表盘访问只产生 GET；无 POST/PUT；轮询定时器存在 |

**失败与修正记录**

- 前端初次断言 `最近查询 2026` 失败：Node 的 `toLocaleString` 输出 `12/8/2026, 1:00:00 PM`，不是以年份开头。改为匹配本地化数字后通过。这说明页面时间使用浏览器本地格式，不是固定 ISO；不是产品故障。
- `TestI1103QueryFailureCanStillConfirmWithFreshCache` 初次断言「强制查询失败后 `last_query_error` 非空」失败：发送前重查成功后 `last_query_error` 被清空，最终页面可能显示「查询错误：无」。断言改为「确认 1 次 + 最终无错误」，并保留该行为为本轮发现。
- 没有执行产品构建、Docker、浏览器、真实云、真实 TEO 确认、真实 SQLite 业务库或远端 CI；这些结论不能外推。
- 未执行：真实 EdgeOne 待更新窗口、真实 `OperationDenied.LatestVersionNow`、真实确认 RequestId、真实生效时序；多目标「缺一个证明」使用既有 `TestStep10TwoBoundTargets`，本轮未重复构造真实双目标 overlay；`NotSent` 的撤销路径使用静态追踪和既有暂停/SDK 门槛回归，本轮未新增 overlay。

#### 七、方案比较

**方案 1：只调整现有字段的展示**

- 改动文件（预计）：`webui/frontend/src/views/EdgeOne.vue`、`webui/frontend/src/views/Dashboard.vue`，可新增一个共享的纯展示函数文件；`types.ts` 不需要新字段；Go/API/schema 不变。
- 可准确区分：已生效、accepted、unknown、尚未查询、查询失败、无待更新版本、有新版本待确认、正在追踪版本、覆盖 x/y 与 reason。
- 仍不能区分：覆盖证明属于哪一版/哪一轮；待更新版未确认的具体原因；预检/调度是否阻断；unknown 是已发送还是本地保存失败；已生效后重启与从未有待更新版；旧过渡行与新待更新版错配。
- 优点：最小改动、无接口兼容风险、不改变任何查询/确认/写入合同；符合当前「简单稳定」取舍。缺点：展开区只能显示「现有证据 + 保守说明」，不能承诺「将自动确认」。
- 实施顺序：共享显示函数 → EdgeOne 页主状态/展开区 → 仪表盘复用 → 前端行为回归；不改 Go/API。用户已选此方向，并要求配「简洁主状态 + 可展开说明」。

**方案 2：扩充只读状态响应**

- 最小字段建议：`query_state`（`never/ok/failed_with_observation/failed_without_observation`）、`coverage_state`（`none/incomplete/stale/complete_for_pending`，由服务端比较 `SiteCoverage.Current/Pending/SnapshotDigest/ConfigEpoch`）、`confirmation_phase`（`no_pending/waiting_pending/waiting_coverage/ready_not_sent/accepted/unknown/effective`），可选 `transition_state`（行与当前待更新版是否一致）。
- 证据来源：进程内 `edgeStatus`、`roundCoverage`、SQLite 过渡行；全部只读，不访问 TEO、不写库。旧客户端会忽略新增字段；`confirmation_state` 的旧枚举保持不变，避免破坏现有前端。
- 过渡记录与当前版本不一致时：接口应优先按指纹校验，不一致则不要把行状态套到运行态 `pending_version`；可返回 `transition_state=stale`，前端显示「本机确认记录属于上一版本，待重新核对」。
- 实施顺序：进程内状态/覆盖证明计算只读字段 → `edgeone_status.go` 输出 → `types.ts` → 两页显示 → API/前端回归。优点：能精确区分等待覆盖/等待确认/被阻断，能修复 #18 错配。缺点：改后端字段、增加兼容测试与前端类型；仍无法证明真实云端生效时序，且需要明确「最近一轮」语义。用户未选此方向。

**方案 3：简洁主状态 + 可展开说明**

- 主状态只回答「现在是什么情况」，例如：`尚未查询`、`查询失败`、`无待更新版本`、`有新版本待确认`、`正在追踪版本 v2`、`已确认，等待生效`、`确认结果未知`、`已生效`。
- 辅助一行回答「依据是什么」：`当前 v1 → 待更新 v2；最近成功查询 …；最近一轮覆盖 1/1`。
- 展开区回答「还差什么/系统在等什么」：查询错误、覆盖逐目标原因、确认 RequestId、`last_confirmation_error`、过渡记录更新时间、保护前缀，以及固定说明「自动确认只在正式同步满足覆盖/重查/准入时发送；页面不提供手动确认，也不会因打开页面触发查询」。
- 文案示例（可验证的输入/输出）：
  - `current_version="v1", pending_version="", last_query_at!=null, last_query_error="", coverage=1/1` → 主「**无待更新版本**」；副「当前 v1；最近成功查询 …；最近一轮覆盖 1/1」。
  - `current_version="", pending_version="", last_query_at=null, coverage=0/1 no_coverage` → 主「**尚未查询**」；副「还没有取得 EdgeOne 版本信息」；不显示「查询错误：无」。
  - `pending_version="v2", coverage=0/1` → 主「**有新版本待确认**」；副「已发现 v2，最近一轮覆盖 0/1，等待覆盖」。
  - `confirmation_state="accepted"` → 主「**已确认，等待生效**」；副「RequestId …；等待 v2 成为当前版」。
  - `confirmation_state="unknown"` → 主「**确认结果未知**」；副「只会只读复查，不会自动重发」。
  - `actual_effective=true` → 主「**已生效**」；副「已观察到 v2 成为当前版且网段一致」。
- 实施顺序：显示模型与文案 → EdgeOne 页展开区 → 仪表盘摘要 → 两页一致性/只读回归；与方案 1 组合即可落地，与方案 2 组合可把「等待覆盖/等待确认/被阻断」进一步精确化。
- 仪表盘：共用同一主状态与副文案；保留当前卡片摘要，不复制完整展开区，可从站点 ZoneId/按钮跳到 EdgeOne 页。用户已选「与 EdgeOne 页共用同一主状态和文案」。
- 三种方案共同边界：不改变正式调度、确认去重、只读复查和既有安全门；不因文案变化增加 TEO 查询、重发确认、持久化确认结果或人工确认入口；页面轮询频率和只读 GET 保持；证据不足时宁可显示「待查/最近一轮」，也不把推测写成「已满足/即将确认」。

**推荐结论**：在现有字段已能区分多类主状态、且用户当前没有「精确说明为什么还没发送」需求的前提下，推荐方案 1 + 方案 3（简洁主状态 + 可展开说明，沿用现有字段）。理由是：它直接解决截图中的「无待更新版本却显示待确认」和「查询错误无却可能未查询」两个误导，同时完全不改后端、不增加请求/确认/写入风险；覆盖是否属于当前待更新版、预检是否阻断等无法证明的原因，用「最近一轮」和「以正式同步为准」保守表达，留待方案 2 在确有需要时再扩展。若用户后续需要一次看清「等待覆盖/等待确认/被预检阻断」，再按方案 2 的只读字段单独裁决，不与本轮文案修改捆绑。

#### 八、用户裁决（2026-12-08）

- **展示方案**：选择「简洁主状态 + 可展开说明，沿用现有字段（推荐）」。即只改前端展示，不扩展 `/api/edgeone/status`，不新增 Go 字段、schema 或迁移；证据不足处用保守文案，不承诺自动确认。
- **仪表盘**：选择「与 EdgeOne 页共用同一主状态和文案（推荐）」。两页使用同一套显示模型；仪表盘保持摘要，不出现「待确认」与 EdgeOne 页新文案不一致。
- **重启后的生效语义**：选择「显示『无待更新版本』，不声称已生效（推荐）」。不新增持久化；展开说明「若刚完成换版，重启后不保留已生效标记」。
- 本轮只记录裁决，不实施；后续实施需另一次明确授权。用户裁决没有改变正式调度、确认去重、只读复查或任何安全门；也不新增查询、确认或人工确认入口。

**补充裁决（2026-12-09）**

- 最近成功查询显示待更新 v3、本机确认记录属于 v2 时，以 v3 决定主状态，另列 v2 的本机记录。比较依据为公开的两个版本号，网段指纹关联仍缺少接口证据。
- EdgeOne 页展开后显示后端已脱敏的 `last_confirmation_error`，标为「最近确认诊断」。同一展开区显示 `actual_confirmed` 的三态，注明它是当前版本生效前的云端标记。
- 仪表盘保留共用摘要和 EdgeOne 详情链接。逐目标原因复用 I11-02 已交付的中文映射与未知值回退。
- 用户授权实施与同步更新文档。最终展示与验证见 [实施记录](#i11-03-implementation)。

#### 九、原拟实施与验收路径（2026-12-08）

1. **共享显示模型**：新增一个纯前端函数（建议 `webui/frontend/src/edgeoneStatus.ts`，或放在现有工具目录）接收 `EdgeOneSiteStatus`，返回 `{ key, label, tone, summary, details }`。所有判定只使用现有字段：`actual_effective`、`confirmation_state`、`pending_version`、`transition_pending_version`、`current_version`、`last_query_at`、`last_query_error`、`coverage`、`confirmation_request_id`、`last_confirmation_error`、`transition_updated_at`、`protected_cidrs`。
   建议主状态优先级：`actual_effective` → 已生效；`accepted` → 已确认，等待生效；`unknown` → 确认结果未知；`last_query_error` 非空 → 查询失败（保留上次结果/无可用结果）；无 `last_query_at`、无 `current_version`、无 `transition_pending_version` → 尚未查询；`pending_version` 非空 → 有新版本待确认；`transition_pending_version` 非空 → 正在追踪版本；其余 → 无待更新版本。优先级必须在实现测试中逐项断言，避免「有新版待确认」被覆盖失败态。
2. **EdgeOne.vue**：用主状态标签替换 `confirmationLabel` 的兜底，把「最近查询」改为「最近成功查询」，有成功查询记录且无最新错误时才显示「查询错误：无」。增加可展开的查询、确认、过渡和保护说明。逐目标覆盖及原因复用 I11-02 区块。
3. **Dashboard.vue**：复用 EdgeOne 页同一套确认主状态、查询摘要和「最近一次可用覆盖 x/y」摘要，保留跳转 EdgeOne 页。覆盖摘要依据 `coverage`，有待更新版时注明无法判断该证明是否对应此版本。
4. **不改后端**：不新增字段、不改 `confirmation_state` 枚举、不改 `EdgeOneSiteStatus` JSON、不改 TEO/调度/确认/去重/只读复查；页面仍只轮询同一 GET，仍无手动确认按钮。
5. **测试**：新增或扩展前端行为测试，覆盖上表 #1～#17 的载荷，包括 #6 的覆盖版本无法判断。断言两页同一载荷输出同一主状态和覆盖摘要。页面挂载、轮询、展开状态说明及逐目标覆盖继续只读现有 GET，不触发确认、测算或写请求。保留现有 `step14-ui`、`edgeone-ui` 回归。真实浏览器与真实云端留独立验收。
6. **门禁**：`cd webui/frontend && node --test --test-timeout=30000 tests/step14-ui.test.mjs`、`node --test --test-timeout=30000 tests/edgeone-ui.test.mjs`、`npm --prefix webui/frontend run build`；如无 Go 改动，不需要以 Go 全仓门禁替代前端验证，但仍应在合并前确认 `git diff` 只含前端与文档。
7. **验收判据**：
   - 截图相似载荷显示「无待更新版本」和「最近一次可用覆盖 1/1」。有待更新版且覆盖仍为 1/1 时，两页均注明无法判断证明是否对应待更新版本。
   - 有 v2 且未确认时显示「有新版本待确认」，不承诺「即将确认」。
   - 从未查询/查询失败分别显示「尚未查询」「查询失败」，不把空错误显示成「无」。
   - accepted/unknown/effective 三态与当前一致且更明确；重启后不误称「已生效」。
   - 两页对同一载荷主状态一致；页面访问不产生 TEO 查询、确认或任何写请求。
   - 不新增手动确认入口，不因展开/折叠或页面轮询改变确认行为。
8. **回滚**：改动仅前端显示层；回滚只需恢复视图/共享函数，不涉及数据、SQLite 迁移或云端状态。若后续发现需要精确原因，再按方案 2 单独裁决 API 扩展。

#### 十、合同与未验证边界

- 历史合同要求「站点结果未知、明确待确认、已确认和已生效分别可辨识」（Build8 Step 14），也要求 `GET /api/edgeone/status` 只读本机、不访问腾讯云（Build8 Step 10）；本轮没有改变这些合同。当前实现的「待确认」兜底使「明确待确认」与「无待更新版本/尚未查询」混在一起，这是 UI 语义缺口，不是安全门缺失。
- 自动确认的正式合同仍以 `AGENTS.md` Build8 Step 10/11 和 `Build8.md` Step 10 为准：只有最终成功 attempt 的证明可参与；同一指纹跨轮/重启去重；未知只读复查；明确未执行才重置；发送前重查和最终准入不可绕过。本轮没有修改这些条件。
- 未验证：真实 TEO 的 `Next`/`IsPlaned`/`LatestVersionNow` 返回形状与时序、真实等待窗口、真实确认 RequestId、真实生效与旧网段释放、真实浏览器视觉、产品二进制、Linux/Docker、远端 CI。真实 EdgeOne 的 `ActiveTime`/`IsPlaned` 缺失或异常在当前解析中保持 `nil`，页面也没有把它们当作确认证据。
- 未验证风险：`actual_effective` 的内存边界可能让用户在重启后把「刚生效」读成「无待更新版本」；本轮用户已接受该保守语义，但实施时应把说明写进展开区，不能把「无待更新版本」写成「未确认」或「已生效」。
- 旧过渡行与当前待更新版错配（#18）的完整校验需要网段指纹。2026-12-09 裁决定稿允许前端在版本号明确不同时单独标记旧记录。同版本号的网段差异仍属于接口层的证据缺口。

<a id="i11-03-implementation"></a>

### I11-03 实施与验证（2026-12-09）

- **实施基线**　干净的 `beta / 63128dc`。两页共用状态与查询摘要，覆盖摘要复用 I11-02。优先使用已观察到的生效结果或适用的本机确认记录，同时保留任何最新查询失败提示；其余按查询失败、待更新版本、追踪版本、成功查无待更新版本或尚未查询判定。版本和最近成功查询时间来自同一次成功观察。读取状态接口失败仍由页面单独提示。 [共享状态函数](webui/frontend/src/edgeoneStatus.ts)
- **站点详情**　EdgeOne 页每站点默认折叠「查询与确认说明」，显示查询错误、查询与本机确认请求 ID、最近确认诊断、当前版本生效前确认的云端标记，以及过渡记录与保护。`IsPlaned` 的真、假与无可用值分别显示「是」「否」「暂无可用值」。逐目标覆盖独立折叠。仪表盘通过「查看站点详情」进入 EdgeOne 页。 [EdgeOne 页](webui/frontend/src/views/EdgeOne.vue) · [仪表盘](webui/frontend/src/views/Dashboard.vue)
- **证据边界**　最近可用覆盖不能归到待更新版本。版本号不同的本机确认记录单独标记，版本号相同仍缺少前端可核验的网段指纹。重启后成功查无待更新版本时显示「无待更新版本」，生效状态需重新观察。页面沿用 5 秒只读查询、现有接口字段和正式同步自动确认合同。
- **自动化验证**　前端新增两项行为回归，以真实组件覆盖 20 种状态载荷、两页摘要一致、只读轮询、诊断详情和 `IsPlaned` 三态。专项 `test:step14` 29 项及 `test:dashboard` 20 项通过。`make all` 通过，含生产前端构建、218 项前端测试、12 个 Go 包的非缓存 race 测试、`go vet` 和二进制构建。`git diff --check` 通过。 [前端回归](webui/frontend/tests/step14-ui.test.mjs)
- **本地浏览器**　Chrome 158 使用生产前端构建及回环 API 夹具。确认两页的状态、查询与覆盖摘要一致，仪表盘链接可达，站点说明和逐目标覆盖独立折叠；展开详情无额外请求，轮询失败保留上次响应，恢复后保留展开状态。共收到 12 次 API GET，零写请求。真实腾讯云、远端 CI 与部署未执行。

## I11-04 模拟测试直接展开完整 IP 范围

- **位置**　「模拟测试」页 →「执行单元」→「实例策略压缩」→ 协议和端口的额外 IPv4 范围。 [CompressionPreview.vue](webui/frontend/src/components/CompressionPreview.vue)
- **原问题**　组件曾在每个端口的统计后直接用 `Ranges.join` 输出完整范围列表。地址段多时占据大量篇幅。用户要求此处默认收起完整范围。
- **既定要求**　默认不直接展示全部范围。用户裁决保留完整范围入口，采用「整块折叠」：默认收起，一个入口展开后按端口列出全部范围。

### I11-04 研究记录（2026-12-08）

#### 1. 基线与边界

- 取证开始于 2026-12-08 13:21（UTC+8）：分支 `beta`，HEAD `cd0375bb12745e1ee5fabc3fee85183c48327c71`，本地 `origin/beta` 为 `2dedd91`。`git status --short`、`git diff`、`git diff --cached` 均无输出，工作树和暂存区干净。
- 写回时 `Issue11.md` 已出现并行的 I11-01、I11-02 等研究记录；本项只替换原 I11-04 条目，未改动其他条目。若后续并行任务继续修改本文件，以「只改 I11-04」为准复核差异。
- 本机 Go `1.27.4 darwin/arm64`、Node `26.7.0`；前端 `node_modules` 已就绪。临时 Go 用例放在仓库外 `/tmp/i11-04/`，通过 `go test -overlay` 作为 `syncer` 测试包中的临时文件加载；前端临时用例放在 `/tmp/i11-04/frontend-fixture.test.mjs`，通过既有 `compiled-component.mjs` 编译真实 SFC。两份临时用例均未进入仓库。
- 未修改产品代码、正式测试源码、依赖、配置、SQLite schema 或前端构建产物；未运行产品构建、镜像、Docker、真实云、真实 TEO 确认、真实浏览器或部署。下文明确区分「实测」「静态推断」「历史证据」「候选方案尚未验证」。

#### 2. 数据链路

1. `CompressionPreview.vue` 第 20 行显示 `current_extra_ipv4`、`extra_ipv4`、`max_extra_run`；第 22 行遍历 `compression.per_port`，用 `Ranges.join(', ')` 把该端口全部范围拼成一行；第 23～25 行随后才显示 `blockers`、`warnings` 和 `rows` 表。 [CompressionPreview.vue](webui/frontend/src/components/CompressionPreview.vue)
2. `dryRunCompressionForUnit` 先用 `cctx.Coverage` 填 `CurrentExtraIPv4`、`ExtraIPv4`、`MaxExtraRun` 和 `PerPort`；关闭压缩且存在可压缩站点时，复制上下文、置 `Enabled=true` 后重算假设计划；最后若 `current.Plan.Risk.Complete`，用计划风险覆盖 `extra_ipv4`、`max_extra_run` 和 `per_port`。证据不足时提前返回，峰值等字段保持 null。 [dryrun_compression.go](syncer/dryrun_compression.go)
3. `cctx.Coverage` 由 `CompressionCoverageFromRules` 基于**当前 S0 快照**计算；`cctx.Plan.Risk` 由纯压缩规划器基于同一 S0、站点输入和计划行计算。 [compression.go](syncer/compression.go) · [compression_runtime.go](provider/compression_runtime.go)
4. `CompressionRisk` 的 `PerPort` 来自 `compressionRiskModel.summarize`：先按协议端口区间计算 `plannedAtPort - authorizedAtPort ∪ oldExtra`，生成逐端口 `ExtraIPv4`、`MaxExtraRun`、`Ranges`；再把所有区间并集为 `total`，生成全局 `ExtraIPv4` 和 `MaxExtraRun`。 [compression_risk.go](provider/compression_risk.go)
5. DTO 字段在 `DryRunCompression` 中定义；`per_port` 和 `rows` 始终是非 null 数组，数值字段用指针表达 null。 [dryrun_edgeone.go](syncer/dryrun_edgeone.go)
6. `CompressionPortRisk` 没有 JSON tag，序列化字段名为 `Protocol`、`Port`、`ExtraIPv4`、`MaxExtraRun`、`Ranges`；前端 `types.ts` 按同名大写字段读取。 [compression.go](provider/compression.go) · [types.ts](webui/frontend/src/types.ts)

#### 3. 统计口径

| 展示值 | 数据来源 | 属于当前快照还是模拟计划 | 口径 |
| --- | --- | --- | --- |
| `current_extra_ipv4` | `cctx.Coverage.ExtraIPv4` | 当前快照 | 当前 S0 中当前 TAG 的额外 IPv4 数量，跨协议端口并集去重 |
| `extra_ipv4` | 优先 `Plan.Risk.ExtraIPv4`，否则初始 coverage 值 | 计划（关闭态为假设启用计划） | 计划峰值额外 IPv4 数量；与 `current_extra_ipv4` 不是同一时点 |
| `max_extra_run` | 优先 `Plan.Risk.MaxExtraRun`，否则 coverage 值 | 计划或当前快照回退 | 全局额外地址并集中最长连续段的地址数，不是逐端口最大值之和 |
| `per_port[].ExtraIPv4` | `Plan.Risk.PerPort` 或 coverage `PerPort` | 计划或当前快照回退 | 单个协议端口区间内额外 IPv4 地址数 |
| `per_port[].MaxExtraRun` | 同上 | 同上 | 该协议端口区间内最长连续段的地址数 |
| `per_port[].Ranges` | 同上 | 同上 | 该区间内所有互不重叠的闭区间 `起始地址-结束地址`，不是 CIDR 列表 |
| `compression.rows` | `current.Selected.Rows` | 模拟计划 | 拟新增或复用的物理 Lighthouse 规则行，含协议、端口、CIDR、复用/有损标志 |

口径细节：

- `per_port` 的 `Protocol`/`Port` 是 `splitCompressionPorts` 按输入端口首尾切分后的**区间段**，不保证等于站点原始端口表达式。例如站点端口 `80,443` 会得到 `TCP / 80` 和 `TCP / 443` 两段；不同授权的端口范围可能在边界处继续拆分。没有额外地址的授权端口也会出现一条 `ExtraIPv4=0`、`MaxExtraRun=0`、`Ranges=[]` 的记录。
- `Ranges` 是规范化后的闭区间；单地址显示为 `x-x`，不是 `x/32`。一个范围可以包含大量地址，所以「范围条数」不等于「额外地址数」。范围条数为 `Ranges.length`；当前 API 没有单独字段，页面也没有显示这个数字。
- 逐端口 `ExtraIPv4` 不是全局去重后的数量。同一地址同时出现在 TCP 80 和 TCP 443 时，两条逐端口记录各计一次；全局 `ExtraIPv4` 对所有协议端口区间取并集，只计一次。
- 全局 `MaxExtraRun` 也在并集上计算。两个端口分别有相邻的 128 地址段时，逐端口最大连续段各为 128，但并集可合并为 256；实测见第 6 节。
- 旧 TAG 残留通过 `part.oldExtra` 计入逐端口和全局风险；手工规则不抵扣。`Ranges` 可能同时包含旧残留和本轮计划扩张。
- `Ranges` 是逐端口列表，不做全局去重；同一范围字符串可能在多个端口下重复出现，这正是逐端口风险视角，不应在页面上误认为全局总范围就是这些字符串的简单拼接。

#### 4. 未知、空数组与确认没有额外地址

| 情形 | 响应特征 | 当前页面表现 |
| --- | --- | --- |
| 证据不足（快照/站点/规划不完整） | `extra_ipv4=null`、`max_extra_run=null`、`current_extra_ipv4` 可能 null；`per_port=[]`；`mode="unknown"` 或 `peak=null`；通常有 warning/blocker | 全局计数显示「未知」；不渲染逐端口行；顶部显示「规划证据不足或存在阻断」。`risk_limit` 若来自设置，仍可能显示一个确定的数字（例如 0），不能据此推断额外地址为零 |
| 已知没有额外地址，存在授权端口 | `extra_ipv4=0`、`max_extra_run=0`；`per_port` 有记录，每项 `ExtraIPv4=0`、`Ranges=[]` | 全局显示 0；每个端口显示「额外 0，最大连续 0；范围 无」 |
| 已知没有额外地址，没有可计算端口 | `extra_ipv4=0`、`max_extra_run=0`；`per_port=[]` | 全局显示 0；没有逐端口行；仅看 `per_port` 无法与「未知」区分，必须结合全局 nullable 字段 |
| `Ranges` 缺失、为 null 或空数组，但 `ExtraIPv4>0`（异常/旧响应） | 当前 Go 后端不会生成这种组合；前端类型仍允许 `Ranges: string[]` | `Ranges?.join(', ') || '无'` 会显示「范围 无」，与正数地址数并列。该行为由前端夹具实测，不代表当前后端正常输出 |

结论：

- 正常响应中，**未知不等于零**：全局 `extra_ipv4` 为 null 时页面显示「未知」；已知零为 0。`per_port=[]` 本身有歧义（未知或没有可计算端口），必须结合全局字段和 `peak`/`mode`。
- 逐端口条目存在且 `ExtraIPv4=0`、`Ranges=[]` 时，「无」是准确的确认零；但当前页面把「无」写在每一条零额外端口上，容易和真正的未知混在一起。
- 当前回退条件 `Ranges?.join(', ') || '无'` 不能区分「空数组（已确认无范围）」「字段缺失/旧版本」「无法解析」。若响应异常或字段被省略，页面会把未知显示成「无」，这是需要在收口中避免的边界；不能仅靠这个表达式作为风险判断。
- 风险警告不是组件计算的：`CompressionPreview.vue` 只渲染后端 `blockers`/`warnings`。实测构造 `risk_limit=10`、`extra_ipv4=20` 且 `blockers=[]` 时，页面只显示「风险额度 10」「峰值额外 IPv4 20」，不显示超限警告；加入 `risk_limit_exceeded` blocker 后才显示红色告警。若需要「数量超过额度」的提示，应复用后端现有 blocker 语义，不要在前端另算一套阈值。
- 实测 one-range DTO 中曾出现 `risk_limit=0`、`extra_ipv4=16`、`blockers=[]`：这来自旧残留可被清理/替换的路径，不能仅凭数字判断风险计算错误；但页面没有解释这一点，说明「范围摘要」不能替代对当前/峰值、旧残留和后端阻断结论的说明。

#### 5. 与 I11-06 的区别

- `per_port[].Ranges` 是**额外放行风险**：当前授权之外、由旧残留或计划扩张产生的地址范围，用于判断绕过 EdgeOne 的回源暴露。
- `compression.rows` 是**拟写入或复用的物理规则**：每条是协议、端口、CIDR、复用/有损标志，用于查看压缩计划，不是额外地址范围列表。
- 两者数量、内容和用途都不同。实测 one-range：`rows` 只有 1 条计划行 `203.0.113.0/24 TCP 80,443`，而风险范围是 `TCP/443` 下的 `198.51.100.0/28`，`TCP/80` 为零。把 `rows` 表移到 EdgeOne 页或默认折叠（I11-06）不会解决本条的额外范围展示问题；反过来，收起 `per_port.Ranges` 也不能替代压缩规则明细。
- `rows` 表当前在 `CompressionPreview.vue` 第 25 行，只要有行就直接渲染；这是 I11-06 的范围，本项不改变它的语义。

#### 6. 实测证据

**既有测试（本次实际执行，均通过）**

```text
go test ./provider -run '^(TestBuild9S2RiskCrossPortAndResidue|TestBuild9S3RiskSubsetPerProtocolAndPort)$' -v -count=1
go test ./syncer -run '^TestBuild9S3DryRun' -v -count=1
cd webui/frontend && node --test --test-timeout=30000 tests/build9-step6.test.mjs
```

- provider 两项风险回归通过，证明跨端口去重与逐协议端口比较。
- syncer 六项 `TestBuild9S3DryRun*` 通过，覆盖正式/模拟同计划、关闭态假设、状态读取失败、DDNS 同轮预算、收窄残留和站点不可用时的未知峰值。
- `build9-step6.test.mjs` 19 项通过；其中第 104 行目前直接断言 `TCP / 443.*192.0.2.4`，即默认页面必须出现完整范围。改为默认收起后这条断言必须同步调整。

**仓库外 Go overlay：真实 DryRun DTO 形状**

用 `go test -overlay` 把 `/tmp/i11-04/i11_dryrun_test.go` 注入 `syncer` 包，使用 `newProbeProvider`、`step3State`、`step10TEO` 等既有夹具，不访问真实云。输出如下（节选关键字段）：

| 场景 | `per_port` | 全局 | 说明 |
| --- | --- | --- | --- |
| one-range | TCP 80：0/0/[]；TCP 443：16/16/1 条 | `current=16`、`extra=16`、`max=16` | 一个 `/28` 旧残留；零额外端口也出现「范围 无」 |
| many-ranges-same-port | TCP 80：0/0/[]；TCP 443：20/1/20 条 | `current=20`、`extra=20`、`max=1` | 20 个互不相邻 `/32`；20 条范围全部返回 |
| multi-port-dedup | TCP 80：16/16/1 条；TCP 443：16/16/1 条 | `current=16`、`extra=16`、`max=16` | 同一 `/28` 出现在两个端口，逐端口各 16，全局去重为 16 |
| cross-port-union-run | TCP 80：128/128/1 条；TCP 443：128/128/1 条 | `current=256`、`extra=256`、`max=256` | 两个相邻 `/25` 分属不同端口，全局连续段合并为 256 |
| known-zero | TCP 80：0/0/[]；TCP 443：0/0/[] | `current=0`、`extra=0`、`max=0` | 确认零；页面出现两条「范围 无」 |
| unknown-snapshot | `[]` | 全部 null；`mode="unknown"` | 证据不足；不出现逐端口行 |
| disabled-assumed | TCP 80：0/0/[]；TCP 443：16/16/1 条 | `current=16`、`extra=16`、`max=16`；`assumed=true` | 关闭态按同一 S0 假设启用重算；`current_extra_ipv4` 仍是当前快照 |

**仓库外前端夹具：真实 SFC 渲染**

用 `node --test` 运行 `/tmp/i11-04/frontend-fixture.test.mjs`，11 项全部通过；夹具直接喂入上面的真实 DTO：

- 同端口 20 条范围：20 个范围字符串全部进入文本；文本 880 字符；没有「还有 N 条」「范围数」或折叠提示。
- 40 个端口 × 每个 12 条范围：480 条范围全部渲染；文本 13,655 字符；没有折叠或截断。这个规模是压力夹具，不是真实云样本，但足以说明当前 DOM/文本随范围条数线性增长。
- one-range：336 字符；`TCP / 80` 显示「范围 无」，`TCP / 443` 完整显示范围；全局 16。
- known-zero：两条「范围 无」，全局 0，未显示「未知」。
- unknown-snapshot：文本包含「当前额外 IPv4 未知」「峰值额外 IPv4 未知」「最大连续额外地址数 未知」，没有逐端口「范围 无」，顶部显示证据不足/阻断提示；同时仍显示设置中的「风险额度 0」。
- disabled-assumed：显示「已关闭」「假设启用的只读测算」，并直接展开假设计划的完整范围。
- 前端回退：构造 `ExtraIPv4=8` 但 `Ranges` 缺失或 null，页面显示「额外 8，最大连续 8；范围 无」；构造 `ExtraIPv4=0`、`Ranges=[]` 时同样显示「无」。前者证明回退会把缺失当无，后者是确认零。
- 风险警告：`risk_limit=10`、`extra_ipv4=20`、`blockers=[]` 时没有超限告警；加入 `risk_limit_exceeded` blocker 后显示「risk_limit_exceeded：额外放行 20 个 IPv4，超过额度 10」。
- 页面接线：`DryRunResults.vue` 在完成态把压缩 DTO 原样传给 `CompressionPreview`；子组件夹具只验证了 props 传递，真实文本验证由直接挂载组件完成。

**当前页面的实际表现**

- 一次渲染全部范围：`v-for` 遍历所有 `per_port`，每行 `Ranges.join` 输出全部字符串；没有折叠、分页、截断、范围条数或「还有」提示。
- 计数：全局显示当前/峰值额外 IPv4 和最大连续地址数；逐端口显示额外地址数、最大连续地址数和范围字符串。没有单独显示范围条数，也没有显示「范围较集中/较分散」等派生摘要。
- 风险警告：`blockers` 在第 22 行的范围列表**之后**才渲染；范围很长时，红色阻断/风险告警会被推到页面很下方。非假设态顶部 `NAlert` 只在 `!dataComplete || peak == null || blockers.length` 时给出「规划证据不足或存在阻断」；它不是 `extra_ipv4 > risk_limit` 的阈值判断。假设态优先显示假设启用提示。
- 未知：null 显示「未知」，不会显示成零；但 `per_port=[]` 时不渲染任何逐端口行，无法从逐端口区域单独看出「未知」。
- 零：确认零显示 0；有授权端口时还会逐条显示「范围 无」，可能造成「到处是无」的噪声。
- 风险额度：显式额度模式显示「风险额度 X」；自动风险模式不显示该词，只显示当前/峰值额外 IPv4。实际是否超限仍由后端 blocker 决定。

**历史真实样本**

Build9 Step 8 的 2026-12-08 真实只读复算给出了另一数量级：有损计划 88 条物理行、TCP 80/443 合并去重后额外 24,056,800 个 IPv4、最长连续额外段 1,459,968 个地址。该样本本轮未重跑，只作为「范围条数与地址数不可互相替代、页面可能很长」的历史证据，不当作本次实测。 [Build9 Step 8](Build9.md#step-8)

#### 7. 候选方案比较

| 方案 | 页面示例 | 完整范围可否查阅 | 很多端口时的表现 | 拟涉及文件 | 保留现有 API 与风险计算 |
| --- | --- | --- | --- | --- | --- |
| A. 只保留每端口风险摘要 | `TCP / 443：额外 16 个地址，最大连续 16，共 1 条范围` | 否 | 每端口一条摘要，随端口数线性增长，但每条很短 | `CompressionPreview.vue`、`build9-step6.test.mjs`（更新现有范围断言），可加新前端用例 | 是；`per_port` 已有全部字段，范围条数由 `Ranges.length` 派生 |
| B. 整块默认折叠（用户裁决） | 摘要行 + `查看全部额外范围（2 个端口 / 21 条）`；展开后按端口列出 | 是，展开后完整 | 默认只显示摘要和一个入口；展开后一次显示全部，多端口时仍可能很长 | `CompressionPreview.vue`、`build9-step6.test.mjs`、可加 `i11-04.test.mjs`；不需要 Go/API | 是；只做展示层分组和开关 |
| C. 每端口默认折叠 | `TCP / 443：额外 16 个地址，最大连续 16，共 1 条 [查看]` | 是，按端口展开 | 默认和展开都以单端口为粒度，最适合很多端口；控件数量随端口数增长 | 同 B；可选拆出小型子组件 | 是；同 B |
| D. 少量示例 + 明确剩余数量 | `范围 198.51.100.0-198.51.100.15；另有 19 条` | 否（或只能再看固定少量） | 每端口固定最多 1～2 条，默认较短；仍随端口数增长 | 同 A | 是；范围条数可派生 |

逐项说明：

- A 最简洁，也最容易把「未知/零」统一成明确文案；但用户无法核对具体地址段，遇到「额外 16 个地址」无法判断是否包含敏感网段。适合只关心数量、不关心具体范围的场景。
- B 是用户选择的方案：默认不展示全部，保留一个完整入口；优点是入口唯一、实现简单、完整可查；缺点是展开后仍可能一次出现大量范围，需要按端口分组，最好给展开区加最大高度/滚动，避免把整页撑开。
- C 是研究推荐：多端口时默认和展开都以单端口为粒度，最不容易一次展开过长；缺点是每个风险端口都有一个控件，视觉上更碎。用户未选择 C，本文保留比较，不把 C 写成已裁决。
- D 的「示例」是任意选择，可能恰好隐藏关键范围；若采用，必须明确「仅示例、非全部」，且不能把它写成完整范围可查。

四种方案都能保留现有 `per_port`、`ExtraIPv4`、`MaxExtraRun`、`Ranges` 和风险计算；不需要改 Go DTO、Provider、SQLite 或 API。范围条数可由前端 `Ranges.length` 求和，不需要新字段。

#### 8. 推荐与用户裁决

研究推荐：**C 每端口折叠**。理由是多端口时默认页面和展开范围都以单端口为单位，最符合「默认不直接展示全部」且完整可查；代价是控件数量随端口增加。

2026-12-08 用户在本轮提问中选择：**B 整块折叠**。即：

- 默认不显示任何完整范围字符串；
- 在每个实例的额外放行摘要内提供一个入口，展开后按端口列出该实例的全部范围；
- 不采用每端口各自折叠，也不采用「只显示摘要」或「少量示例」。

该选择确定了保留完整入口并采用单一整块入口；具体放在摘要区的位置按以下建议落地，作为实施默认，不再单独提问。相较推荐 C，它牺牲多端口时的局部展开粒度，换取单一入口和更少的重复控件。实现时应按以下方式落地，避免把「整块折叠」做成一次展开整页：

1. **位置**：放在全局「当前/峰值额外 IPv4、最大连续额外地址数」段落之后、逐端口摘要之前；该区块只保留这一个入口，不再为每个端口增加按钮。入口文案包含端口数和范围条数，例如 `查看全部额外范围（2 个端口 / 21 条）`。
2. **默认摘要**：逐端口仍显示 `协议 / 端口：额外 N，最大连续 M，共 K 条范围`；默认不输出 `Ranges` 字符串。零额外端口显示「无额外地址」而不是「范围 无」，避免多条无意义「无」。
3. **展开内容**：按端口分组，每组标题含协议/端口，正文按原顺序列出全部范围；范围条数应与 `per_port` 的 `Ranges.length` 之和一致。展开区建议设置最大高度和滚动，防止多端口时把页面撑得过长。
4. **未知/零**：`extra_ipv4` 为 null 时不显示入口，显示「范围明细未知」；`extra_ipv4=0` 时显示「无额外范围」一次，不显示入口；不要用 `Ranges?.join(', ') || '无'` 把缺失字段当成确认零。
5. **风险警告**：把现有 `blockers`/`warnings` 放在范围入口之前或紧邻全局计数，确保折叠后仍先看到阻断；不要在前端新增 `peak > risk_limit` 判断，保留后端 `risk_limit_exceeded` 语义。若需要解释「旧残留可清理」路径，使用现有文案，不另造结论。
6. **不改 API**：`per_port` 已包含完整信息，范围条数由前端派生；无需新增 `range_count`、`ranges_total` 等字段。若后续 I11-06 把 `rows` 表移到 EdgeOne 页，本项的范围入口仍留在模拟测试页的压缩预览内；把风险范围也搬到 EdgeOne 页会需要新的数据来源/接口，不属于本条的最小改动。

2026-12-08 研究阶段完成方案裁决。后续实现与取证见 [实施记录](#i11-04-implementation)。

#### 9. 后续验收断言

实施后至少验证：

1. **默认收起**：默认文本不包含任何 `per_port[].Ranges` 字符串；逐端口摘要包含额外地址数、最大连续数、范围条数。每个有已知非零范围的实例摘要只出现一个入口。
2. **完整可查**：点击入口后，该实例所有 `Ranges` 元素各出现一次，按端口分组，顺序与 `per_port` 一致。再次点击收起后范围字符串消失，其他实例的展开状态不受影响。入口文案的条数等于该实例各端口 `Ranges.length` 之和。
3. **未知不冒充零/无**：`extra_ipv4=null`、`per_port=[]` 时显示「未知」/「范围明细未知」，不显示「范围 无」，不显示入口；`Ranges` 缺失或 null 时不能显示成确认无范围。
4. **确认零**：`extra_ipv4=0`、有零额外端口时显示 0 和「无额外地址」，不显示逐端口「范围 无」；没有可计算端口且全局为 0 时显示「无额外范围」。
5. **大量范围与多端口**：20 条同端口范围、40 端口 × 12 条范围两种夹具默认页面不出现范围字符串；展开后可完整查阅且不丢条；收起后恢复；范围条数/顺序稳定。
6. **去重口径不变**：同一地址出现在 TCP 80/443 时逐端口各 16、全局 16；两个相邻 `/25` 分属不同端口时逐端口最大 128、全局最大 256；这些数字不由展示层重新计算。
7. **风险警告**：`blockers` 中的 `risk_limit_exceeded` 仍显示；范围收起不隐藏阻断/警告；不新增前端阈值判断，也不把 `risk_limit=0` 且存在旧残留的情况误报为新超限。
8. **I11-06 不受影响**：`compression.rows` 表仍按自己的位置/折叠规则展示；本项只改 `per_port.Ranges` 的呈现，不合并两者。
9. **测试与 API**：更新 `build9-step6.test.mjs` 第 104 行现有范围断言；新增 I11-04 前端用例覆盖上述 1～8；Go DTO、Provider、SQLite、API 和现有风险测试不改。候选实现若需要新组件，应保持 `DryRunResults` 到 `CompressionPreview` 的 DTO 原样传递。

#### 10. 证据边界

- **实测**：仓库外 Go overlay 的真实 DryRun DTO 形状（one/many/multi-port/zero/unknown/assumed）；真实 SFC 的 11 项前端夹具（含 480 条范围、缺失 `Ranges`、风险 blocker）；既有 provider 2 项、syncer 6 项、`build9-step6` 19 项回归。
- **静态推断**：`per_port` 最终来自计划风险而非始终来自当前快照；`Plan.Risk.Complete=false` 时 `per_port`/`extra_ipv4` 回退到 coverage，页面仍标为「峰值」；`blockers` 当前排在范围之后；`Ranges?.join || '无'` 对缺失字段的处理。以上由源码和前端夹具推导，未构造完整生产链路逐项验证。
- **历史证据**：Build9 Step 8 的 88 行、24,056,800 个额外 IPv4、最长 1,459,968 地址的真实样本；本轮未重跑。
- **未验证**：候选 B 的实际组件代码、折叠交互和浏览器布局；真实云、真实 TEO、真实浏览器、产品构建、Docker/Linux、远端 CI 与完整前端套件。临时夹具的合成规模不代表生产数据上限。
- 本项没有修改产品代码或正式测试，只更新 `Issue11.md` 的 I11-04；仓库内其他并行研究条目保持原样。

<a id="i11-04-implementation"></a>

### I11-04 实施与验证（2026-12-09）

- **实施基线**　干净的 `beta / 9f63cef`。用户授权实施方案 B 并同步文档，选择沿用现有接口与中性文案。先落实 I11-05 的状态和告警，再实现范围折叠。
- **范围入口**　每个物理 Lighthouse 实例默认显示风险计数与逐协议端口摘要。范围入口包含有明细的协议端口区间数和范围条数。展开后按接口顺序显示全部范围，长列表在区块内滚动。各实例独立展开，收起后移除范围列表。阻断和警告始终在入口之前。 [压缩预览组件](webui/frontend/src/components/CompressionPreview.vue)
- **统计口径**　「当前额外 IPv4」和「本次额外放行 IPv4」分别显示现有字段。后端可能用当前快照风险回填本次结果，即使规则容量峰值已知且执行单元的数据完整。入口、总数和连续段因此使用中性名称。范围条数按各协议端口累加，跨端口重复的范围各自保留，全局计数继续由后端按地址并集计算。 [Dry Run 取数](syncer/dryrun_compression.go)
- **空态**　确认零时显示「无额外范围」，有明确零的端口标为「无额外地址」。无可用明细时显示「范围明细未知」。部分有额外地址的端口缺明细时，标出该端口未知，其余范围通过「查看已知额外范围」进入。
- **变更边界**　沿用现有 Dry Run 响应、Provider 规则和风险判定、SQLite 及正式同步安全门。物理 CIDR 规则表仍独立展示，迁移由 I11-06 负责。
- **本地门禁**　`make all` 通过，包含生产前端构建、223 项前端回归、12 个 Go 包的 race 测试、`go vet` 和二进制构建。前端专项覆盖单端口 20 条、40 端口共 480 条、范围顺序和跨端口重复、零与未知及告警顺序。
- **过程验证**　`go test -tags=step16 ./tests/process -run '^TestBuild9S7' -race -count=1 -v -timeout=8m` 的 6 项测试通过。真实 Chrome 在本地回环云替身的产品页面验证默认折叠、两个端口的 4 条范围完整显示及收起。另用当前组件在 375 px 视口验证键盘展开、480 条的滚动和两实例互不影响。
- **验收范围**　外部云、远端 CI、镜像和部署留待发布验收。

## I11-05 「有效规划：normal」提示含义不清楚

- **位置**　「模拟测试」页 →「执行单元」→「实例策略压缩」。原文为「有效规划：normal；仍需正式 S1/S2 回读与站点确认安全门。」 [CompressionPreview.vue](webui/frontend/src/components/CompressionPreview.vue)
- **原问题**　组件曾直接显示压缩容量规划的内部模式 `normal`（常态容量模式），并附上正式同步回读和站点确认的术语。页面没有解释这些词，也没有说明这行提示对当前模拟结果意味着什么。 [compression.go](provider/compression.go)

### I11-05 研究记录（2026-12-08）

#### 基线与范围

- 分支 `beta`，HEAD `cd0375bb12745e1ee5fabc3fee85183c48327c71`，上游 `origin/beta` ahead 1、behind 0；本轮开始时工作树与暂存区干净。回写时 `Issue11.md` 已有其他 I11 条目的并行研究记录；本轮只替换本小节，未改动其他条目。
- 本机 Go `1.27.4 darwin/arm64`、Node `26.7.0`。Go 侧在仓库外 `/tmp/i11_05_fixtures_test.go` 编写临时用例，通过 `go test -overlay` 加载进 `syncer` 测试包；前端用现有 `tests/helpers/compiled-component.mjs` 挂载真实 SFC。没有修改产品代码、正式测试、依赖、配置或数据库。
- 本轮只运行定向测试，没有运行产品二进制、真实浏览器、Docker/Linux、真实云/TEO 或远端 CI，也没有提交、推送或部署。下文区分「现有代码静态推导」「仓外实测」「既有测试证据」。

#### 触发条件

`DryRunResults.vue` 只在 `execution_units[].compression.applicable` 为真时挂载压缩预览，并把执行单元的 `data_complete` 传入。组件内的最终分支顺序是：

1. `compression.assumed` 为真：显示「假设启用的只读测算」信息提示，不再进入后续分支。
2. 否则 `!dataComplete || compression.peak == null || compression.blockers.length > 0`：显示「规划证据不足或存在阻断」警告。
3. 以上都不成立：显示 `有效规划：{{ compression.mode }}；仍需正式 S1/S2 回读与站点确认安全门。`

因此原文出现必须同时满足：**不是关闭态假设测算**、**执行单元的 `data_complete` 为真**、**压缩峰值可计算**、**压缩阻断列表为空**。`data_complete` 只覆盖站点输入、目标规则 DNS 输入和压缩状态读取，不覆盖压缩规划是否真正可执行；`peak != null` 也只表示容量规划拿到了 S0 版本、站点输入和可计算的峰值。反过来，`assumed` 分支会遮住「证据不足」警告；阻断和未知状态则由上面的警告分支遮住，永远不会显示 `blocked` 或 `unknown` 原文。

#### normal 实际说明什么

`provider/compression.go` 的 `EvaluateCompressionCapacity` 先令 `normalCap = 100 - reserved`、`normalBudget = max(0, normalCap - S0 - otherNew)`、`peak = S0 + otherNew + addRows`（`addRows` 是拟新增压缩物理行，复用行不计数）。只有以下条件全部成立才保持 `normal`：

- `peak <= 100`；
- `otherNewRows <= max(0, normalCap - S0)`；
- `addRows <= normalBudget`；
- 不满足「零新增且 `S0 > normalCap`」这一会转为 `cleanup_only` 的特殊条件。

所以 `normal` 的实际含义只是：**容量判定没有触发借用预留、仅可清理或阻断**。它还包括零新增：`normal_zero_add` 中 S0=1、压缩新增 0、峰值 1，仍是 `normal`；`enabled_no_eligible` 中压缩已开启但没有适用站点、压缩新增 0，也仍是 `normal`。`normal` 不表示：

- 本次一定已有新增、已写入、已覆盖或可确认版本；`add_rows`、`rows` 是模拟计划，`coverage_ready` 是另一个执行单元字段，压缩 DTO 没有站点版本或确认状态；
- 风险额度、站点确认、S1/S2 回读已经通过；这些是正式同步的后续安全门；
- 一定存在可执行的压缩表示；启用但没有 EdgeOne 活跃站点、没有合格站点，或只有复用行时，`syncer/compression.go` 的早退分支仍可能留下 `normal`，但 `rows` 为空或全部为复用行。

关闭态另有 `disabled` 模式：`buildCompressionPlan` 在 `!Enabled` 时直接使用容量判定并覆盖为 `disabled`；若存在合格站点，Dry Run 会改用「假设启用」副本，`assumed=true`，此时 `mode` 来自假设计划，而不是实际关闭态。没有合格站点时，`assumed` 不会触发，最终分支可能显示「有效规划：disabled」，与同一组件标题「已关闭」自相矛盾。

#### 模式来源与可见性

| 模式 | 产生条件（`provider/compression.go` / `syncer/compression.go`） | 现有页面 |
| --- | --- | --- |
| `normal` | `EvaluateCompressionCapacity` 默认值，且未落入借用、仅可清理、阻断；包括零新增。启用但 EdgeOne 不活跃或无合格站点时，`buildCompressionPlan` 早退也可能留下 `normal`。 | 可进入最终「有效规划」行；零新增和无适用站点也会显示。 |
| `borrow` | 峰值不超过硬上限 100，但 `addRows > normalBudget`；当前版新增不超过常态预算，存在待更新版本，待更新增量覆盖超出常态上限的部分，且清理证据可信、预计清理后回到常态上限以内；`borrowed = peak - normalCap`。 | 可进入最终「有效规划」行；当前没有提示色，借用额度只在下方指标行显示。 |
| `cleanup_only` | 两个来源：容量判定中零新增且 `S0 > normalCap`；或 `prepareCompressionCleanupOnly` 在无选中方案、其他新增为 0、覆盖和风险证据满足时找到可删行。 | 可进入最终「有效规划」行；前者可能没有任何清理候选。 |
| `blocked` | 峰值超过 100、同轮其他新增超过常态预算、当前版新增超过预算、无待更新版本、待更新增量不足、清理证据不可信/清理后仍超常态上限、风险额度、无合规候选、相反动作、规划搜索不完整、DNS/冲突等。 | 不进入最终行；被警告分支和逐条阻断提示替代。 |
| `disabled` | `PlanLighthouseCompression` 在关闭且未假设启用时早退；`buildCompressionPlan` 在 `!Enabled` 时覆盖。存在合格站点时由假设启用副本替代。 | 关闭且无合格站点、数据完整、峰值可算、无阻断时，可进入最终行并显示 `disabled`。 |
| `unknown` | `emptyDryRunCompression` 的骨架（`cctx == nil`，组件不挂载）；或快照读取失败时 `dryRunUnknown` 返回的骨架。 | 不进入最终行；由于 `data_complete=false` 或 `peak=null`，被警告分支遮住。 |

`assumed` 不是模式，而是 `DryRunCompression.assumed` 标志。它表示当前开关关闭、但用同一 S0 和站点数据按「假设启用」重算；`enabled` 仍为 false，`mode`、`add_rows`、`peak`、`borrowed` 来自假设计划，`s0_rows`、`current_extra_ipv4`、`pending_*` 仍来自当前快照。当前组件的 `assumed` 信息提示是 `v-if` 第一分支，所以即使假设测算的 `peak` 为 null 或存在阻断，也先显示信息提示，下面的阻断错误仍会出现，但「证据不足」警告不会出现。

#### 实测结果

仓外临时用例 `TestI11_05Fixtures` 使用现有测试夹具构造 11 个 Dry Run 执行单元，输出实际 DTO，再用 `CompressionPreview.vue` 渲染。下表是实际字段和当前提示（`—` 表示 null；「当前提示」列省略固定的「；仍需正式 S1/S2 回读与站点确认安全门」后缀）：

| fixture | data_complete | S0 | 同轮其他新增 | 压缩新增 | 常态上限/预留/硬上限 | 常态预算 | 峰值 | 借用 | 预计清理/清理后 | mode | 当前提示 |
| --- | --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | --- | --- | --- |
| 常态零新增 | true | 1 | 0 | 0 | 96/4/100 | 95 | 1 | 0 | 0/1 | normal | `有效规划：normal` |
| 常态有新增 | true | 0 | 0 | 1 | 96/4/100 | 96 | 1 | 0 | 0/1 | normal | `有效规划：normal` |
| 同轮其他新增 | true | 8 | 1 | 1 | 96/4/100 | 87 | 10 | 0 | 0/10 | normal | `有效规划：normal` |
| 借用预留 | true | 96 | 0 | 4 | 96/4/100 | 0 | 100 | 4 | 6/94 | borrow | `有效规划：borrow` |
| 仅可清理 | true | 97 | 0 | 0 | 96/4/100 | 0 | 97 | 0 | 0/97 | cleanup_only | `有效规划：cleanup_only` |
| 阻断 | true | 100 | 0 | 0 | 96/4/100 | 0 | 101 | 0 | —/— | blocked | 警告 + `no_compliant_candidate`、`hard_quota_exceeded` |
| 数据未知 | false | 0 | 0 | 0 | 96/4/100 | — | — | — | —/— | normal | 警告 + `snapshot_incomplete` |
| 快照失败 | false | 0 | 0 | 0 | 96/4/100 | — | — | — | —/— | unknown | 仅警告，`unknown` 不显示 |
| 关闭态假设 | true | 0 | 0 | 1（假设） | 96/4/100 | 96 | 1 | 0 | 0/1 | normal | 假设启用信息提示，`normal` 不显示 |
| 关闭且无合格站点 | true | 1 | 0 | 0 | 96/4/100 | 99 | 1 | 0 | 0/1 | disabled | `有效规划：disabled` |
| 开启但无合格站点 | true | 1 | 0 | 0 | 96/4/100 | 95 | 1 | 0 | 0/1 | normal | `有效规划：normal` |

补充观察：

- `normal_zero_add` 和 `enabled_no_eligible` 证明 `normal` 包括零新增，也证明「有 `normal`」不等于「压缩实际参与了本次计划」。
- `normal_add`、`normal_other_new`、`borrow` 的 `coverage_ready=false`，当前快照尚未覆盖模拟计划，但仍显示「有效规划」；`normal_zero_add`、`cleanup_only` 的 `coverage_ready=true`。这直接说明该行不是覆盖完整、可执行或可确认版本的结论。
- `cleanup_only` fixture 的 `expected_cleanup=0`、`residual_rows=0`，说明该模式可以只表示「当前已超过常态上限」，不能据此写「有规则可清理」；只有 `residual_rows > 0` 或 `expected_cleanup > 0` 才能说找到候选。
- `disabled` fixture 的 `normal_budget=99`，而 `normal_cap=96`，因为关闭分支用硬上限计算剩余名额；这是组件指标行的独立偏差，候选文案不应基于该字段宣称「常态预算」。
- 阻断 fixture 的 `unit.transition_peak=100` 而 `compression.peak=101`：前者按实际拟新增动作计算，后者按容量判定计算；不要用一个替代另一个。
- 现有前端回归 `build9-step6.test.mjs` 的 fixture 使用 `mode:'lossless'`，不是 `provider/compression.go` 的真实模式，且只断言 `/有效规划/`；它不会发现 `normal`、`disabled` 或 `Code` 文案问题。`tests/process/testdata/step7/browser.mjs:69` 也等待「有效规划」，改文案时必须同步更新。

#### 当前提示被隐藏或覆盖的条件

- `assumed=true`：信息提示优先，隐藏「证据不足」警告；阻断错误仍逐条显示。
- `data_complete=false`：警告分支优先，隐藏 `normal`/`cleanup_only`/`disabled` 等最终行。
- `peak=null`：即使 `data_complete=true`、`blockers` 为空（例如快照读取失败），也进入警告分支；`mode` 可能是 `unknown` 或 `normal`，但不会显示。
- `blockers.length > 0`：进入警告分支；`blocked` 模式本身不会显示，只显示统一警告和逐条 `Code：Message`。
- `mode=unknown`：只有 `data_complete=false` 或 `peak=null` 时才可能出现；当前组件不会把 `unknown` 作为可执行结论显示。

#### 候选文案（用户裁决 B：只在异常时提示）

用户选择 **B. 只在异常时提示**。正常容量、关闭且无合格站点不新增结论行；借用、仅可清理、阻断、数据不足以及关闭态假设保留提示。这样页面不再显示 `normal`、`borrow`、`cleanup_only`、`disabled`、`unknown` 或 `S1/S2`，但正常状态会保持安静。

| 可见状态 | 显示方式 | 候选文案 | 依赖字段 |
| --- | --- | --- | --- |
| 正常容量（含零新增、无合格站点） | 不新增结论行；保留标题「实例策略压缩：已开启/已关闭」和下方指标 | — | `mode=normal`，`add_rows`、`peak`、`normal_budget` 仅作指标 |
| 借用预留 | warning 提示 | `模拟预计借用 {borrowed} 条预留，共存峰值 {peak}/{hard_cap}；预计清理 {expected_cleanup} 条后为 {expected_after} 条。` | `mode=borrow`、`borrowed`、`peak`、`hard_cap`、`expected_cleanup`、`expected_after` |
| 仅可清理 | warning 提示 | `当前已有 {s0_rows} 条，超过常态上限 {normal_cap}；本次模拟不新增普通规则，需先处理现有超额。`；`residual_rows > 0` 时追加 `找到 {residual_rows} 条清理候选。` | `mode=cleanup_only`、`s0_rows`、`normal_cap`、`residual_rows` |
| 阻断 | error 提示 + 逐条原因 | `本次压缩计划存在阻断，不能按当前方案执行；原因见下方。` 原因只显示 `blockers[].Message`，不再显示 `Code`。 | `blockers`、`data_complete`、`peak` |
| 数据不足 | warning 提示 | `模拟数据不完整，暂时无法判断压缩容量；结果仅供参考。` | `!data_complete || peak == null` |
| 关闭态假设 | info 提示；如有异常再追加 warning/error | `压缩当前关闭；以下为假设开启的试算，不会改变实际计划。` 假设测算借用/阻断/数据不足时，文案加「试算」前缀，例如 `试算预计借用 ...`。 | `assumed`、`enabled`、`mode`、`peak`、`blockers` |
| 关闭且无合格站点 | 不新增结论行 | — | `enabled=false && assumed=false`；标题已显示「已关闭」 |
| 未知模式 | 不显示 `mode`；走数据不足提示 | 同「数据不足」 | `mode=unknown`、`peak=null`、`data_complete` |

实现时建议把提示拆成独立的 `v-if`，而不是当前 `v-if / v-else-if / v-else` 链：`assumed` 信息提示不应遮住数据不足或阻断；阻断/数据不足也不应互斥到只剩一种。正常状态只保留现有标题和指标，不显示任何「计划有效」结论。

风险：B 方案下，正常容量没有任何结论行，用户只能从「已开启」和指标推断；如果产品希望明确告诉用户「本次无需借用预留」，应改用 A 方案。该风险属于用户已选择的展示取舍，I11-08 重构结果页时应重新评估。

#### 三种写法比较与裁决

| 方案 | 行为 | 优点 | 缺点 |
| --- | --- | --- | --- |
| A. 保留一行中文结论 | 所有状态都给一句短结论，如「模拟预计在正常容量内，无需借用预留」；异常时加提示色 | 不静默，最直接回答用户「这次会怎样」；改动仍小 | 正常状态也多一行；零新增/无站点时句子可能显得空泛 |
| B. 只在异常时提示（用户选择） | 借用、仅可清理、阻断、数据不足、假设测算才提示；正常容量不显示结论 | 页面最安静；与用户「只在有问题时提示」的诉求一致 | 正常状态可能被误读为没有评估；需要靠标题和指标补充 |
| C. 短主状态 + 按需展开 | 顶部显示「正常容量/需借用/数据不足/已阻断」短状态，容量与原因折叠 | 最适合 I11-08 的整体重构，信息层级清楚 | 需要新增折叠组件和交互，回归面最大；阻断原因不应默认隐藏 |

2026-12-08 用户选择 **B**。后续实现与取证见 [实施记录](#i11-05-implementation)。A 与 C 保留为当时的比较方案。

#### 与 I11-08 的衔接

- I11-08 要统一结果页的标题、状态、提示和区块顺序；本项应先固定一组可复用的状态词：`模拟预计`、`正常容量`、`借用预留`、`仅可清理`、`数据不完整`、`压缩关闭 · 试算`，不要再把 `normal`、`borrow`、`cleanup_only`、`S1/S2` 暴露给用户。
- I11-08 若把容量明细折叠或移到「查看详情」，建议保留一个始终可见的中性标题（例如「实例策略压缩：已开启」），否则 B 方案下正常状态就没有状态结论；是否在 I11-08 增加「未发现容量问题」正向结论，需要届时重新裁决。
- 本项只改 `CompressionPreview.vue` 的状态/提示区域，不改变 I11-04 的范围列表和 I11-06 的 CIDR 表位置；三者同文件，实施时应按 I11-05 → I11-04/I11-06 的顺序或分次提交，避免同一模板区块冲突。
- I11-05 负责压缩状态映射及其验收，I11-08 直接复用。压缩关闭的 `compression.assumed` 提示与 I11-01 的 EdgeOne 假设启用分开，两者同时出现时分别说明。

#### 最小改动路径

1. `webui/frontend/src/components/CompressionPreview.vue`：把第 15～17 行的 `v-if` 链改为独立的假设提示、数据不足提示、阻断提示、借用提示和仅可清理提示；`normal` 与 `disabled` 不输出结论行；阻断和警告只显示 `Message`，不显示内部 `Code`。不需要修改 `DryRunCompression` DTO、API、`provider` 或 `syncer`。
2. `webui/frontend/tests/build9-step6.test.mjs`：把 fixture 的 `mode: 'lossless'` 改为真实 `normal`，断言页面不再出现 `有效规划`、`normal`、`borrow`、`cleanup_only`、`disabled`；新增借用、仅可清理、阻断、数据不足、关闭假设和关闭无站点用例。
3. `tests/process/testdata/step7/browser.mjs:69`：当前等待文本是 `有效规划`；B 方案下正常状态没有这行，必须改为稳定的「实例策略压缩」或其他仍会出现的文本，并在 Step 7 浏览器回归中重新验证。
4. 可选：在 I11-08 中提取共享的压缩状态文案函数，避免本组件和后续结果总览各写一套；本轮不引入新抽象。

#### 验收路径

- 定向 Go：`go test ./provider -run '^TestBuild9S2' -count=1`、`go test ./syncer -run '^TestBuild9S3DryRun' -count=1`；本轮均通过。
- 前端：`cd webui/frontend && node --test tests/build9-step6.test.mjs`；本轮 19 项通过。改造后应新增/调整断言覆盖上述状态矩阵。
- 浏览器/过程：`go test -tags=step16 ./tests/process -run '^TestBuild9S7'`（需要本地 Chrome/回环替身，本轮未运行）；重点检查正常状态不再等待 `有效规划`，借用/阻断/数据不足仍显示提示。
- 静态验收：`grep -R "有效规划\|S1/S2\|compression.mode\|：normal\|：borrow\|：cleanup_only\|：disabled" webui/frontend/src/components/CompressionPreview.vue` 应无面向用户的命中；阻断详情不应再出现 `Code：Message` 形式。
- 手工矩阵：正常零新增、正常有新增、借用、仅可清理、阻断、站点数据未知、关闭态假设、关闭且无合格站点各看一次；确认没有「模拟预计已执行」「已确认站点版本」等暗示。
- 收尾：本轮新增内容应只落在本小节；`git diff -- Issue11.md` 中其他条目的并行研究记录不属于本轮改动。`git diff --check` 无输出。本轮未提交、未推送、未部署，也未修改产品代码或正式测试。

#### 本轮边界

- 本记录只研究并回写 `Issue11.md` 的 I11-05；候选文案未实施，`CompressionPreview.vue`、测试、API、`provider`、`syncer` 均未改动。
- 实测来自仓外 overlay、内存/回环替身和前端 SFC 挂载，不代表真实腾讯云、真实 TEO 站点确认、真实浏览器、Docker、Linux 或远端 CI 通过；不能外推为生产验收。

<a id="i11-05-implementation"></a>

### I11-05 实施与验证（2026-12-09）

- **异常提示**　正常容量与关闭且无试算时保留标题和指标，省略结论行。假设开启、数据不足、阻断、借用预留和仅清理分别显示中文提示。假设开启与数据不足、阻断可以同时可见。后端阻断及警告显示消息，内部代码从页面移除。
- **仅清理文案**　后端也可因现存额外放行风险转入仅清理。页面只在当前条数高于常态上限时提示超出上限，仅在有残留候选时提及候选数量。压缩试算提示与 I11-01 的 EdgeOne 假设参与提示各自说明。
- **关闭态预算（用户裁决）**　压缩关闭且无开启试算时，按硬上限算出的剩余名额已由「预计清理后空位」显示，隐藏重复的「常态新增预算」。压缩开启或假设开启试算时显示「常态新增预算」。本项属于模拟页展示调整，沿用现有接口字段和容量算法。
- **回归**　压缩组件测试覆盖正常、关闭、试算、未知、阻断、借用和仅清理。Step 7 过程脚本用压缩标题和结果指标判定模拟已完成。 [前端测试](webui/frontend/tests/build9-step6.test.mjs) · [浏览器脚本](tests/process/testdata/step7/browser.mjs)
- **关闭态预算复验**　新增断言在旧实现上复现「常态新增预算 99」和「预计清理后空位 99」同时出现。修复后关闭态保留 99 条预计空位，开启和试算态均显示各自的常态新增预算。`make all` 通过，包含前端构建、223 项前端测试、12 个 Go 包的非缓存 race 测试、`go vet` 和二进制构建。Step 7 本地回环替身的 6 项进程测试通过，包含 Chrome 浏览器用例。

## I11-06 压缩 CIDR 明细表展示位置与默认展开不合适

- **位置**　当前在「模拟测试」页 →「执行单元」→「实例策略压缩」，表头为「协议」「端口」「CIDR」「使用方式」「表示」。用户指定的展示位置为「EdgeOne 回源」页。 [DryRunResults.vue](webui/frontend/src/components/DryRunResults.vue) · [CompressionPreview.vue](webui/frontend/src/components/CompressionPreview.vue)
- **原因**　该表由模拟结果内的压缩预览组件渲染，只要有明细行就直接展开。用户要求在「EdgeOne 回源」页展示，并默认折叠。

### I11-06 研究记录（2026-12-08）

#### 1. 基线与范围

- **基线**　分支 `beta`，HEAD `cd0375bb12745e1ee5fabc3fee85183c48327c71`，相对本地 `origin/beta` ahead 1；研究开始时工作树与暂存区干净。研究过程中 `Issue11.md` 出现了并行任务写入的 I11-01、I11-02、I11-03、I11-04、I11-05、I11-07、I11-08、I11-09 等研究记录；这些不是本任务写入，本轮原样保留，只在本节追加 I11-06。回写前 `git status` 显示 `Issue11.md` 为未暂存修改；回写后仍只有该文件被修改。
- **环境与边界**　Go `1.27.4 darwin/arm64`、Node `26.7.0`。临时 Go 验证全部在仓库外 `/tmp/fwalizer-i1106/`（`git archive HEAD` 的副本）编写；没有修改产品代码、正式测试、依赖、配置或数据库，没有运行产品构建、真实云、真实 TEO 确认/换版、真实浏览器、Docker、提交或部署。下文分别标注「实测」「静态推导」「未验证」。
- **本轮性质**　只研究并记录，不实施。第 8 节记录用户裁决，第 9 节是后续实施设计，其中的接口和测试尚未存在。

#### 2. 结论摘要

1. 这张表的数据不是按站点生成，而是按**物理 Lighthouse 实例**生成：本地别名先按 `cloud_type + region + resource_id` 归并，实例再汇总所有绑定到任一别名的站点；`execution_units[]` 与 `compression.rows` 都是这个物理单元的计划。 [target_group.go](syncer/target_group.go#L12-L82) · [syncer.go](syncer/syncer.go#L1155-L1367)
2. 一条压缩物理行可以同时覆盖多个站点，多个站点的授权在规划器内按协议/端口/地址集合合并；现有 DTO 不输出 `CompressionRow.Covered`，因此**不能把单条规则安全归因给单个站点**。即使输出 `Covered`，一条行也可能对应多个站点，只能写「影响站点」，不能写「归属站点」。本节用临时测试证明了两站点同前缀同端口会合并成一条行。 [compression_authorization.go](provider/compression_authorization.go#L36-L174) · [compression.go](provider/compression.go#L538-L582)
3. 现有五列来源：协议、端口、CIDR 来自站点配置 + TEO 当前/待更新网段 + 压缩规划；「使用方式」的 `reused` 来自本次 Lighthouse S0 快照中是否存在协议/端口语义与 CIDR 相同的 ACCEPT + EdgeOne TAG 行；「表示」的 `lossy` 是规划前缀是否超出精确授权地址（额外 IPv4）。`serves_current`/`serves_next`、`description` 已在 DTO 中但页面没有显示。 [dryrun_edgeone.go](syncer/dryrun_edgeone.go#L43-L87) · [dryrun_compression.go](syncer/dryrun_compression.go#L16-L70)
4. `reused=true` 能证明「本次模拟读取的 S0 中已经存在一条可复用的同功能行」，比纯规划多一层 S0 证据；但它不能证明该行属于哪个站点、服务哪个版本、现在仍在、不是旧残留，也不能替代一次独立的云端规则回读。DryRun 响应没有 `computed_at`、S0 revision 或站点快照观察时间，页面只能显示本地完成时间，无法证明数据年龄。 [syncer.go](syncer/syncer.go#L1047-L1055) · [types.ts](webui/frontend/src/types.ts#L399-L428)
5. 现有接口已经能提供绑定、站点版本、实例压缩设置和全量模拟行，但没有一个接口同时提供「按物理实例的压缩行 + 读取时间/S0 版本 + 数据完整状态」。EdgeOne 页目前只轮询本机 `/api/edgeone/status`，不读云；直接复用全量 DryRun 则代价高，且 EdgeOne 关闭时不会返回站点/行。因此「搬过去」不能只改组件位置，必须决定数据来源。
6. 以下状态必须分开：**拟新增**（`reused=false`，只在计划中）、**模拟复用**（`reused=true`，S0 已存在）、**关闭态假设**（`assumed=true`，整个压缩计划是「如果启用」的测算，实际计划为精确规则）、**已有压缩残留**（`pending_review`/`residual_rows`，不是 `rows`）、**实查云规则**（本次未做；只有清理预览或未来独立回读能回答）。
7. 用户裁决（2026-12-08）：明细**按物理 Lighthouse 实例分组**；允许在 EdgeOne 页**显式点击发起按实例窄查询**；行使用**两态 + 来源/时间标记**（拟新增 / 复用（S0 已存在）），**不新增云端现有规则回读**。因此本记录推荐并细化一条新的只读接口，而不是把全量 DryRun 结果偷偷带到页面，也不把「复用」写成「已查实当前云端存在」。
8. 模拟结果页继续保留容量、峰值、风险、清理后空位、阻断/告警等摘要；只把 CIDR 明细表移走。I11-04 的逐端口 `Ranges` 仍单独记录，不并入本次表格；I11-05 的文案和 I11-07 的空表处理也不在本项内。

#### 3. 字段来源与证明边界

##### 3.1 五列的实际来源

| 列 | 值来源 | 能说明什么 | 不能说明什么 |
| --- | --- | --- | --- |
| 协议 | `site.Protocol` 归一化；`TCP`/`UDP`/`TCP+UDP`/`ALL` 展开，ICMP 只告警不压缩 | 该物理行服务的协议 | 不表示云端已有该行，也不表示只属于某个站点 |
| 端口 | `site.Ports` 归一化、合并后的线格式表达式，可把多个站点/端口合并成一条 | 该行覆盖的端口集合 | 不等于任一站点原始端口字符串；不能据此反推单站点 |
| CIDR | 当前/待更新 `OriginACLVersion.Prefixes` 的精确前缀，或有损搜索产生的父前缀 | 规划要覆盖/扩张的 IPv4 地址范围 | 不代表该前缀当前在云端存在；IPv6 不进入压缩 |
| 使用方式 | `row.Reused`：`newCompressionPlanner` 从 S0 快照建立 `owned` 映射，按协议、端口语义、CIDR 匹配 ACCEPT + `[EdgeOneTag]` 行 | `false` = 计划新增；`true` = 本次 S0 快照已有同功能行，计划复用 | 不能证明站点/版本归属、规则创建者、当前仍在、不是残留；没有读取时间/revision |
| 表示 | `row.Lossy`：`!group.addresses.containsPrefix(prefix)`，即行前缀超出精确授权地址集合 | 无损覆盖；有损扩张会放行额外 IPv4 | 不是云端字段；`reused+lossy` 表示复用了旧的扩张行，不代表本轮新扩张 |

补充：`CompressionRow` 还有 `Action`（固定 `ACCEPT`）、`Description`（`RenderDescription(..., EdgeOneTag, "")`，即 `[TAG]`）、`ServesCurrent`、`ServesNext`、`Covered`。DTO 输出 `Description`、`ServesCurrent`、`ServesNext`，不输出 `Action` 和 `Covered`；前端只消费五列，`description`、`serves_*` 均未显示。 [provider/compression.go](provider/compression.go#L67-L79) · [dryrun_edgeone.go](syncer/dryrun_edgeone.go#L77-L87) · [CompressionPreview.vue](webui/frontend/src/components/CompressionPreview.vue#L6-L10)

##### 3.2 `reused`、`lossy`、版本标记分别能证明什么

- **`reused=true`**：DryRun 在本次请求中调用目标 Provider 的 `GetSnapshot`，S0 中确有同协议/端口语义/CIDR 的 EdgeOne TAG ACCEPT 行；规划器选择不新增，直接复用。它是「S0 读取时已存在」的证据，但不是「当前云端仍存在」的独立回读，也不是「这条行由这个站点产生」的证明。Lighthouse 没有稳定 `RuleID`，删除按完整规则定义定位，进一步限制了跨读取的稳定身份。 [provider/tc_lighthouse.go](provider/tc_lighthouse.go#L90-L180) · [compression.go](provider/compression.go#L538-L582)
- **`lossy=true`**：该行 CIDR 比精确授权集合更宽，会额外放行 IPv4；如果同时 `reused=true`，说明这条旧扩张行被本轮计划复用，额外的暴露本来就存在，而不是本轮新增的。风险额度、最大连续额外地址和 `per_port.Ranges` 是另一层汇总，不能从单行 `lossy` 反推全部风险。
- **`serves_current` / `serves_next`**：规划层覆盖标记，表示该行覆盖了当前版和/或待更新版授权；两者可以同时为真。它们不是云端规则版本，也不是站点的版本属性。`serves_next && !serves_current` 会进入「待更新版增量」，参与借用/峰值；当前页面没有显示这两个字段。 [compression.go](provider/compression.go#L538-L582)
- **`DryRunSite.current_version` / `pending_version`**：来自本次模拟使用的 TEO 快照（可能是正式缓存，也可能是本次只读查询）；它们是 EdgeOne 源站防护 ACL 的版本，不是 Lighthouse 防火墙的 `FirewallVersion`。 [dryrun_edgeone.go](syncer/dryrun_edgeone.go#L320-L365)
- **`assumed` / `enabled`**：`enabled=false` 且 `assumed=true` 表示当前实例设置关闭，`rows` 是从同一 S0 重新计算的「如果启用」测算；此时 `unit.planned_add` 是关闭态的实际精确新增，和 `compression.add_rows` 不是一回事。 [dryrun_compression.go](syncer/dryrun_compression.go#L16-L70) · [compression.go](syncer/compression.go#L194-L230)
- **`pending_review` / `residual_rows`**：实例级观察。`pending_review` 表示关闭后仍有残留待复查；`residual_rows` 是压缩清理候选数。它们不是 `rows` 的一部分，旧残留行可能完全不出现在计划表中。 [compression.go](syncer/compression.go#L497-L510) · [dryrun_edgeone.go](syncer/dryrun_edgeone.go#L43-L75)

##### 3.3 五个容易混淆的状态

| 状态 | 数据形态 | 如何识别 | 页面上应怎么写 |
| --- | --- | --- | --- |
| 拟新增 | 计划行，`reused=false` | 本次 S0 没有同功能行 | 「拟新增（模拟，不写入）」 |
| 模拟复用 | 计划行，`reused=true` | 本次 S0 已有同功能行 | 「复用（本次测算读取的 S0 已存在）」 |
| 关闭态假设 | `assumed=true`，`enabled=false` | 实例压缩设置关闭但仍有可压缩站点 | 顶部「假设启用（实际关闭）」；所有行都是测算，不是当前执行计划 |
| 已有压缩残留 | `pending_review`、`residual_rows`，或 S0 中未被选中的旧行 | 残留计数/待复查；不在 `rows` | 「残留候选 N 条（不是本表行）」；需要正式回读/清理 |
| 实查云规则 | 独立回读的云端规则快照 | 只有读取时间 + S0/规则列表能证明 | 本次不做；不能把「复用」写成「已查实当前存在」 |

#### 4. 生成范围：按物理实例，不按站点

- `targetGroups` 把 `state.Providers` 按 `config.TargetIdentity` 归并；同一物理实例的多个本地别名进入一个 `targetGroup`，`targetIDs` 保留全部别名，`primary` 取最小 target ID 的 Provider，快照只读一次。 [target_group.go](syncer/target_group.go#L12-L82)
- 站点通过 `provider.SelectEdgeOneSitesForIdentity` 选中：只要站点的任一 `target_id` 映射到该物理身份，整个站点（包括它绑定的其他实例的目标 ID）就进入该单元。一个站点可以同时绑定多个物理实例，因此会出现在多个执行单元里。 [provider/plan.go](provider/plan.go#L166-L200)
- `compressionContextFor` 在正常接线（Store 可用）时只在该 Lighthouse 物理实例存在已保存压缩设置或待复查状态时返回非 nil；没有设置时 `applicable=false`，即使站点已绑定也没有任何压缩行（未接线/读取失败另有 `StateErr` 路径）。 [syncer/compression.go](syncer/compression.go#L73-L130)
- `buildCompressionAuthorizations` 把所有站点、当前/待更新版本的授权按协议/端口集合分池，`CompressionRow.Covered` 记录多个 `ZoneID + Version + VersionKind + Prefix + Protocol + PortItem`；`rows` 按协议/端口/CIDR 排序去重。临时测试 `TestI1106OneRowCoversTwoSites` 证明两站点同前缀同端口时 `Covered` 同时包含两个 ZoneID，最终只有一条物理行。 [compression_authorization.go](provider/compression_authorization.go#L36-L174)
- 因此同一实例多条规则的「站点归属」不可靠：一行可能由多个站点共同产生，也可能只是为某个站点覆盖；一个站点也可能依赖多个实例。**可安全归因的最小单位是物理 Lighthouse 实例 + EdgeOne TAG 模块**，不是本地目标别名，也不是单个站点。页面若按实例展示，应写「影响站点：zone-a、zone-b」，不能写「属于 zone-a」。
- 别名（同实例多条本地目标记录）同样不能拆：它们共享同一云端防火墙，规则没有本地 target ID。按实例展示天然合并别名；按别名展示会重复同一份行。

#### 5. 现有接口与页面能提供什么

| 接口/页面 | 包含 | 不包含/边界 |
| --- | --- | --- |
| `GET /api/settings` | `edgeone_enabled`、`edgeone_tag`、`edgeone_interval` 等模块设置 | 不含实例压缩设置、站点绑定、版本、CIDR |
| `GET /api/targets` | 本地目标/别名、云类型/地域/资源 ID | 不含压缩设置、版本、CIDR |
| `GET /api/edgeone/sites` | 站点 `zone_id`、`target_ids`、协议、端口、地址族 | 不含运行版本、覆盖、压缩设置、CIDR |
| `GET /api/edgeone/status` | 站点当前/待更新版本、最近查询时间/请求 ID/错误、逐物理目标覆盖 `complete/reasons`、确认状态、过渡保护 | 只读本机状态，不访问腾讯云；不含压缩设置/行、规则级 CIDR；`coverage` 是站点×物理目标证明，不是规则 |
| `GET /api/targets/{id}/lighthouse-compression` | 实例 `enabled`、`extra_ipv4_allow`、`reserved_rules`、`pending_review`、别名 `target_ids` | 不含版本、CIDR、行；未保存设置时仍回显默认预留量，无法从响应区分「未保存」与「已保存关闭」 |
| `POST /api/sync/dryrun` | 全量模拟：`results`、`preflight`、`execution_units[]`、`compression.rows`、站点版本、覆盖/清理/阻断 | 无请求体；读取全部目标/DNS/TEO；不含 `computed_at`、S0 revision、站点快照观察时间；行不含站点归属 |
| `POST /api/edgeone/firewall-cleanup/preview` | 实际 EdgeOne TAG 规则行、`revision`、`rules_read`、站点配置、可删/跳过/未读 | 清理操作专用（10 分钟预览、一次性标识），不是展示接口；站点只有配置，没有当前/待更新版本；不回答压缩计划 |
| `GET /api/sync/status` | 来源启用/生效、下次到期、最近轮次、预检摘要 | 不含站点版本、压缩设置、规则行 |

页面现状：
- EdgeOne 页 `loadAll` 读取设置、目标、站点；`loadStatus` 每 5 秒读 `/api/edgeone/status`；站点卡片只显示绑定、协议/端口/地址族和 `LighthouseBindingHints`；运行状态只显示版本、覆盖汇总、确认、查询错误和过渡保护。**没有任何压缩 CIDR 表**。 [EdgeOne.vue](webui/frontend/src/views/EdgeOne.vue#L50-L98) · [EdgeOne.vue](webui/frontend/src/views/EdgeOne.vue#L240-L336)
- `LighthouseBindingHints` 按站点绑定的物理实例读取实例设置，显示开关/预留/待复查，并提供「查看模拟」和「前往实例设置」；它不取行，也不展示行。 [LighthouseBindingHints.vue](webui/frontend/src/components/LighthouseBindingHints.vue#L9-L51)
- 模拟页的 `CompressionPreview` 只要有 `rows` 就直接渲染 `NDataTable`；`DryRunResults` 把它放在每个执行单元卡片内。表格没有折叠，也不分实例/站点。 [CompressionPreview.vue](webui/frontend/src/components/CompressionPreview.vue#L12-L26) · [DryRunResults.vue](webui/frontend/src/components/DryRunResults.vue#L213-L247)
- 因此 EdgeOne 页「已有」的信息足以显示实例、绑定站点、站点版本、开关/待复查和覆盖；缺的是**实例级压缩行 + 读取时间/S0 版本 + 数据完整状态**。后者必须新增读取或从模拟结果带入。

#### 6. 实测：数据形态与只读计数

本轮在仓库外副本新增 11 个 `syncer` 临时用例和 1 个 `provider` 临时用例，全部使用内存 Provider/TEO 替身、纯规划器和临时状态；没有真实云。命令与结果：
- `go test ./syncer ./provider -run 'TestI1106' -count=1` → 两个包 `ok`。
- `go test ./syncer -run 'TestI1106' -race -count=1` → `ok`。
- 既有 `go test ./syncer -run 'TestBuild9S3DryRun' -count=1 -v` → 6 个用例通过；既有 `go test ./provider -run 'TestBuild9S2LosslessMergeAndPorts|TestBuild9S2DifferentAuthSetsNoMerge|TestBuild9S2OtherTagNotReused|TestBuild9S2EquivalentFullPortCountsPhysicalRows' -count=1` → 4 个用例通过；既有 `go test ./webui/api -run 'TestEdgeOneStatusReadsLocalStateOnly|TestBuild9S1CompressionAPIAndAliases|TestBuild9S1UpdateOneAliasKeepsOtherSettings' -count=1` → 3 个用例通过。
- 既有前端 `node scripts/test-frontend.mjs edgeone step14` → 34 pass / 0 fail。

| 场景 | 实测结果 | 只读计数 |
| --- | --- | --- |
| 单站点单实例 | 1 个执行单元、1 条行；`reused=false`、`serves_current=true`、`serves_next=false`、`lossy=false`；`planned_add=1` | S0=1、Create/Delete=0、TEO describe=1/confirm=0、压缩状态 save/delete=0 |
| S0 已有同功能行 | 1 条行、`reused=true`、`add_rows=0`、`planned_add=0`、`rules_read=1` | S0=1、Create/Delete=0 |
| 同实例多别名 | 2 个目标结果、1 个执行单元、`target_ids=[0,1]`；主别名 S0=1，次别名 S0=0；行只出现一次 | 次别名无读/写 |
| 多站点共享实例 | 1 个单元、2 个站点；不同授权集合产生 2 条行；同前缀同端口合并为 1 条行；`provider` 测试证明该行 `Covered` 同时含两个 ZoneID | 行无 zone 字段；DTO 无法拆分 |
| 没有保存压缩设置 | `compression.applicable=false`、`enabled=false`、`rows=[]`；精确计划仍有 `planned_add>0` | S0=1；没有压缩上下文 |
| 压缩设置关闭 | `enabled=false`、`assumed=true`、1 条假设行、`add_rows=1`；当前 `planned_add=2`（精确规则） | 零云写/零确认/零状态写 |
| EdgeOne 模块关闭 | 站点和行都为 0；TEO 不查询；本用例没有 DNS 规则，S0=0 | TEO=0；Create/Delete=0 |
| 已有残留 | `residual_rows=1`，但 `rows` 只有新的 `/24` 替换行；旧 `/16` 残留不出现在计划表 | 残留计数与行分离 |
| 新鲜 TEO 缓存（30 分钟，1 小时间隔） | 使用缓存版本/前缀；TEO describe=0；响应没有缓存年龄字段 | S0=1 |
| 过期 TEO 缓存（2 小时） | 重新查询 TEO；行使用新前缀/版本；describe=1 | S0=1 |
| 修改绑定后重新运行 | 第二次 DryRun 行端口变为 `8443`；两次 S0=2、TEO=2 | 无服务端结果缓存；旧响应只是调用方对象 |

关键临时用例名：`TestI1106SingleSiteSingleInstance`、`TestI1106ReusedRowComesFromS0Snapshot`、`TestI1106SameInstanceAliasesOnePhysicalRead`、`TestI1106MultiSiteSharedInstanceRowsMergeSites`、`TestI1106NoSavedCompressionSettingsHasNoRows`、`TestI1106DisabledAssumedPlanAndActualPlanDiffer`、`TestI1106DryRunReusesFreshEdgeCacheAndHidesAge`、`TestI1106StaleEdgeCacheQueriesTEO`、`TestI1106RerunReflectsChangedBinding`、`TestI1106EdgeOneModuleDisabledSuppressesSiteRows`、`TestI1106ResidualRulesAreNotPlanRows`、`TestI1106OneRowCoversTwoSites`。这些用例在仓库外副本，不能作为产品测试存在；后续实施需把等价断言落到正式测试文件。

已确认的限制：
- DryRun 没有服务端结果缓存；重新运行会重新读 S0/TEO（TEO 可能命中正式缓存）。前端 `useDryRun` 只在组件内保存结果，离开模拟页或刷新即丢失；页面只显示本地 `lastFinishedAt`，没有日期/服务端时间。 [useDryRun.ts](webui/frontend/src/composables/useDryRun.ts#L6-L38)
- 站点快照可以来自正式缓存：`edgeCacheFresh` 在站点身份/凭据不变、间隔未到、计划切换时间未到时复用；间隔可以是小时级（默认 72h），DryRun 不写缓存，也不在响应里输出缓存观察时间。临时测试证明 30 分钟缓存被复用且 TEO=0，2 小时缓存按 1 小时间隔过期后 TEO=1。 [edgeone_round.go](syncer/edgeone_round.go#L168-L184) · [dryrun_edgeone.go](syncer/dryrun_edgeone.go#L204-L240)
- 本项没有改产品代码，也没有真实云端证据；临时测试的两包 `ok` 不外推为全仓、浏览器或真实环境通过。

#### 7. 方案比较

##### 7.1 路径 A：从已完成的模拟带入

- **页面入口**　EdgeOne 页默认折叠的「压缩 CIDR 明细」；数据来自模拟页最近一次完成的 `POST /api/sync/dryrun`，由共享前端状态（模块级 store 或 `sessionStorage`）保存。
- **数据来源**　`execution_units[].compression.rows`；按实例 `target_key` 分组，站点用 `unit.sites`。
- **状态失效**　结果只在本地；刷新（memory）即丢；`sessionStorage` 可跨刷新但无服务端时间、无输入指纹。绑定/设置/开关变化后无法可靠判断旧结果是否仍对应当前配置；只能清除或标「可能过期」。
- **查询成本**　EdgeOne 页零云请求；模拟页成本不变。首次访问或未执行模拟时没有数据。
- **拟涉及文件**　`webui/frontend/src/composables/useDryRun.ts` 或新增 store、`RunTest.vue`、`DryRunResults.vue`、`EdgeOne.vue`、新 `CompressionCIDRTable.vue`、`types.ts`；若要可靠过期标记，还需后端给 DryRun 响应加 `computed_at`/输入摘要。
- **测试断言**　模拟完成后 store 更新；EdgeOne 页首屏/展开零请求；有结果显示时间和来源；刷新/离页丢失或标记；修改绑定后旧结果不冒充新结果；晚到模拟响应不覆盖新结果；失败不覆盖上次成功。
- **评价**　改动最小、零新增云读取，但「首次访问看不到」「刷新丢失」「过期不可证」是硬边界；只能作为辅助，不足以单独满足「EdgeOne 页有明细」的目标。

##### 7.2 路径 B：在 EdgeOne 页显式复用全量模拟

- **页面入口**　EdgeOne 页默认折叠区域内，每个物理实例一个「只读测算」按钮；点击调用现有 `POST /api/sync/dryrun`（无请求体），前端按 `target_key` 过滤出该实例的 `execution_units[]`。
- **数据来源**　全量 DryRun：所有目标 S0、所有站点 TEO（或正式缓存）、全部 DNS 解析、全部预检；结果含完整 `results`/`units`，页面只取所需实例。
- **状态失效**　与 DryRun 相同：无服务端时间/版本；点击即读；页面本地结果在配置变化后需清除；关闭 EdgeOne 时无站点/行（I11-01 现状）。
- **查询成本**　高：读取全部平台目标；Lighthouse/SWAS 每个物理目标之间至少 5 秒冷却；TEO 按站点；DNS 全局；可能有数十秒到分钟级等待。`dryRunMu` 忙时返回 409。
- **拟涉及文件**　`EdgeOne.vue`、新 `CompressionCIDRTable.vue`、`CompressionPreview.vue`（移除表）、`DryRunResults.vue`（可能不再需要行）、`useDryRun.ts`（复用请求）、`types.ts`；后端零改动（除非加时间/版本字段）。
- **测试断言**　点击只发一次 POST；无自动请求；按实例过滤正确；加载/409/失败/离页晚到；关闭 EdgeOne 时无行且提示原因；零写/零确认计数沿用现有 DryRun 断言；模拟页摘要仍在。
- **评价**　实现风险最低、与模拟页完全同源，但把「全量模拟」放在 EdgeOne 页代价高、语义重；用户已选择更窄的按实例查询，因此本路径作为回退方案保留。

##### 7.3 路径 C：新增按实例只读窄查询（用户选择）

- **页面入口**　EdgeOne 页默认折叠区域，每个物理实例一个「只读测算此实例」按钮；展开本身不查询。
- **数据来源**　只读读取该实例绑定的站点（TEO 快照，优先复用正式缓存）、该实例 Lighthouse S0、以及压缩规划所需的 DNS 输入；复用正式同源的 `PlanTarget`/`planAttempt`/`buildCompressionPlan`，只返回该实例的压缩行。
- **状态失效**　响应带服务端 `computed_at`、S0 revision、站点快照 `observed_at`/`cache_reused`；页面在绑定保存/删除、开关切换、实例设置变化后清除或标「配置已变更，请重新测算」；不自动刷新，不做服务端缓存。
- **查询成本**　一个实例一次 Lighthouse S0（受 5 秒冷却）+ 每站点一次 TEO（缓存有效时为 0）+ DNS（启用且需要时）。不读其他平台目标、不做全局预检、不做清理/确认；比全量模拟小，但比纯静态展示大。
- **拟涉及文件**　后端新增 `syncer` 只读方法（复用现有规划，不复制公式）、`webui/api` 新 handler/route、响应 DTO；前端 `EdgeOne.vue`、新 `CompressionCIDRTable.vue`、`CompressionPreview.vue`、`types.ts`；测试新增 Go/前端用例。
- **测试断言**　见第 9、10 节；核心是「同一个实例/站点/S0 下与正式同源行一致」「零写/零确认/零事件」「无设置/关闭/模块关闭/站点不可用/阻断/缓存/别名/多站点」和「请求范围校验」。
- **评价**　最符合用户选择：数据按实例、查询边界清楚、可返回时间/版本；代价是新增后端接口和一致性测试。必须避免复制规划逻辑，否则会与正式/模拟漂移。

##### 7.4 路径 D：只读回读云端现有规则

- **页面入口**　另一个独立的「云端现有规则」折叠区，按实例显式读取；不混入压缩计划表。
- **数据来源**　目标 Provider 的 S0，按 `tag.IsOwned(description, EdgeOneTag)` 过滤；可返回 `revision`、`rules_read`、规则行、绑定站点配置。现有清理预览已经做过类似读取（`/api/edgeone/firewall-cleanup/preview`），但它是清理授权的一次性预览，不是展示接口。 [edgeone_cleanup.go](webui/api/edgeone_cleanup.go#L200-L245)
- **状态失效**　读取即快照；必须显示读取时间/revision；用户重新读取才更新。没有 TTL 就不能长期当「当前」。
- **查询成本**　一个实例一次 S0，无 TEO、无 DNS；比窄压缩查询更便宜。
- **拟涉及文件**　若复用清理预览，需要前端清理语义/预览 ID，不建议；更合适的是新增只读规则接口 + 展示组件；或后续把清理预览拆出只读部分。
- **测试断言**　实际行、TAG 过滤、revision/read time、别名合并、零写/零确认、空/失败/权限；明确不输出站点归属。
- **评价**　它回答的是「现在云端有哪些规则」，与原模拟表回答的「按当前输入计划新增/复用哪些行」不同。它不能给出拟新增行、容量/借用、未来版本覆盖，也不能安全归因到单站点。用户选择不做此路径；只在本记录保留设计边界。

##### 7.5 首屏默认折叠与自动请求分别评估

- **默认折叠**　用户要求且推荐：`NCollapse`/折叠卡片默认全部收起，收起时不渲染 `NDataTable`。首屏只保留现有 `/api/settings`、`/api/targets`、`/api/edgeone/sites`、`/api/edgeone/status` 和实例压缩设置读取，不新增云查询。
- **页面加载自动查询**　不推荐：页面已有 5 秒状态轮询；再加 TEO/Lighthouse 读取会让打开页面变成隐式云端操作，且慢查询会拖住首屏。按用户选择，必须显式点击。
- **展开时自动查询**　也不推荐：展开只是查看意图，不等于同意读取云端；若自动，多个实例/多次折叠会反复产生读取。展开后显示「尚未测算」和按钮。
- **切换站点/实例**　按实例分区后不需要全局站点切换；每个实例独立按钮/结果。若后续增加站点筛选，切换时必须丢弃旧实例的晚到响应或明确标为旧结果。
- **晚到响应**　用 `pageActive` + 每实例 `sequence`；卸载、切换、重新点击时旧响应不得覆盖新结果或发提示。现有 `EdgeOne.vue`/`LighthouseBindingHints`/`EdgeOneCleanup` 已有同类守卫可复用。 [EdgeOne.vue](webui/frontend/src/views/EdgeOne.vue#L14-L21) · [LighthouseBindingHints.vue](webui/frontend/src/components/LighthouseBindingHints.vue#L19-L37)
- **缺数据**　区分「未测算」「实例未保存压缩设置」「无绑定站点/非 Lighthouse」「站点快照不可用」「S0 读取失败」「压缩阻断」「无适用站点（IPv6/ICMP）」；任何一种都不渲染 `No Data` 空表，直接给出原因和可执行入口（前往实例设置/查看完整模拟）。
- **保留模拟页摘要**　`CompressionPreview` 保留 `enabled/assumed`、占用/新增/上限/预算/峰值/借用/清理后空位、风险/额外 IPv4、待复查/残留、阻断/告警；只移除 `rows` 的 `NDataTable`。I11-04 的 `per_port.Ranges` 不进入新表；I11-05 的措辞和 I11-07 的空表另行处理。

#### 8. 用户裁决（2026-12-08）

本轮提问后用户选择：

1. **明细范围：按物理 Lighthouse 实例分组。** 每个实例一组，列出全部绑定站点；行是正式同源的合并计划，不拆分到单站点。
2. **查询许可：允许在 EdgeOne 页显式点击，新增按实例只读窄查询。** 不复用全量模拟按钮，不自动查询；本设计按一次一个物理实例（页面有多个实例时逐个点击）。
3. **状态标注：两态 + 来源/时间标记。** 行标「拟新增（模拟）」/「复用（S0 已存在）」，显示测算时间、S0 版本和实际开关；不新增独立的「云端现有规则」列表回读，也不在同一张表混入「云端实查存在」三态。窄查询仍只读该实例 S0、绑定站点 TEO 快照及所需 DNS 输入（与正式/全量模拟同源）；S0 仅作为计划输入和 `reused` 的证明，不作为「云端当前规则」展示。

这三个选择共同确定：需要一个新的只读接口，但接口只回答实例级压缩计划，不回答云端当前全部规则；`reused` 只能按「本次 S0 快照」解释，不能写成「已查实当前云端存在」。

#### 9. 按裁决的实施设计（未实施）

##### 9.1 页面结构

- 在 `EdgeOne.vue` 的「站点与目标绑定」与「删除 EdgeOne TAG 规则」之间新增一个 `NCard`/`NCollapse`：「压缩 CIDR 明细（默认折叠）」。
- 折叠头只显示标题和一句「按物理 Lighthouse 实例只读测算，不写入云端」；默认 `expandedNames=[]`，收起时不渲染行表。
- 展开后按物理实例列出区块；每个区块标题为 `region · resource_id`，附：
  - 本地别名 `target_ids`（按 I11-09 A 显示为「目标记录 #N」）；绑定站点 ZoneID 列表；
  - 实例压缩设置状态（已保存/未保存、开启/关闭、预留量、待复查）；
  - 实际 `edgeone_enabled` 开关状态；
  - 按钮「只读测算此实例」；
  - 测算后的时间和 S0 版本、站点版本（来自缓存时标明）、行表。
- 行表列保持「协议」「端口」「CIDR」「使用方式」「表示」；使用方式值为「拟新增（模拟）」/「复用（S0 已存在）」；表示值为「无损」/「有损扩张」。不新增服务版本列（用户选择两态），但区块头部显示站点的当前/待更新版本，供理解换版。
- 每个实例区块顶部固定提示：「该实例上的行由全部绑定站点合并生成，不能拆分到单个站点；同实例别名共享同一防火墙。」
- EdgeOne 页的按实例测算接口和入口可用后，由 I11-06 移除模拟页 `CompressionPreview.vue` 的 CIDR 行表并切换至「EdgeOne 回源页 → 压缩 CIDR 明细」入口。若 I11-08 先交付，资源卡内保留默认收起的旧行表，待此步迁移。模拟页继续显示容量摘要、额外放行范围和 `blockers/warnings`。

##### 9.2 接口边界

- 新增只读 `POST /api/edgeone/compression-preview`（名称可调整；POST 用于携带请求体和显式同意，响应沿用 `writeJSON` 的 `no-store`）。
- 请求体严格 JSON：`{"target_ids":[1,2]}`；必填、非空、去重；不得有 `all`、`zone_ids`、`tag` 等未知字段；未知字段/空数组/非法 JSON → 400。一次只能归并到一个物理身份；多个身份 → 400「一次只能测算一个物理实例」。
- 校验：
  - 每个 ID 必须存在且 `cloud_type=tc_lighthouse`；否则 400。
  - 归并后必须恰好一个物理身份；别名可以多个。
  - 该实例必须至少绑定一个现有 EdgeOne 站点；否则 400「该实例未绑定 EdgeOne 站点」。
  - 运行时不就绪/缺 Store → 503；已有 DryRun/测算在途 → 409（复用 `dryRunMu`，避免并发读同一冷却表）。
- 查询范围：该实例绑定的全部站点 + 该实例 S0 + 压缩规划所需的 DNS 输入。不读取其他平台目标，不做全局地址冲突/准入，不读清理候选，不调用 TEO 确认，不写 SQLite/缓存/正式状态。
- DNS 依赖：`compressionDNSInput` 使用本轮 `dnsData.addresses`；如果 DNS 功能开启而窄查询不提供 DNS 输入，`DNSComplete=false`，有损方案会被 `dns_incomplete_lossy_blocked` 保守阻断，与正式/全量模拟可能不同。为保持「同一计划」，DNS 开启且存在适用规则时，窄查询应复用与全量 DryRun 相同的**全部适用域名**解析输入（正式路径使用的也是全局 `dnsData.addresses`）；若产品决定不解析 DNS，则响应和页面必须明确写「仅无损/与正式可能不同」，不能宣称同源。用户选择的是按实例窄查询，不是「忽略 DNS」；本设计按「需要时解析同一 DNS 输入」处理。该 DNS 解析范围是实施默认而非用户裁决已逐字确认：若产品不接受额外 DNS 读取，必须明确写「仅无损/与正式可能不同」。
- 全局预检不评估：响应明确 `global_preflight: "not_evaluated"`；页面提示「本表只回答压缩计划，不替代完整模拟/地址冲突预检；正式同步仍可能因全局条件阻断」。这与全量 DryRun 的 `preflight` 是不同问题。
- EdgeOne 关闭态：窄查询跟随 [I11-01 已实施的 DryRun 语义](#i11-01-implementation)，即有有效绑定时按启用假设纳入，并复用 `simulation` 和 warning。若响应提供 `module_enabled=false`，该值只表示真实开关。窄查询仍待单独实施，正式轮继续受真实开关门控。
- 压缩设置缺失：先查实例设置是否存在；未保存时返回 `configured=false`、`status=unconfigured`、`rows=[]`，**不读云**，页面提示「该实例尚未保存压缩设置」并链接 `/targets?compression=<id>`。不要用默认预留量伪造一个计划。未保存实例是否应默认按「关闭态假设」测算，本记录不裁决；当前建议先返回未配置，避免把默认值当成用户选择。
- 压缩设置关闭：返回 `enabled=false`、`assumed=true`、`rows` 为假设启用测算；页面用「假设启用（实际关闭）」横幅。当前正式实际计划是精确规则，不因测算改变。
- 站点快照不可用/S0 读取失败：返回 200 的实例结果，`status=data_unavailable`/`snapshot_failed`，`rows=[]`，带稳定原因和 `data_complete=false`；不要 500，也不要把未知显示成零。
- 计划阻断/无适用站点：`status=blocked`/`not_applicable`，带 `blockers/warnings`；行表为空但有原因，不渲染 `No Data`。
- 响应建议字段：
  - `instance: {cloud_type, region, resource_id, target_ids[]}`；
  - `simulation` 沿用 I11-01 语义，`module_enabled` 表示实际 EdgeOne 开关；
  - `configured`, `enabled`, `assumed`, `pending_review`, `residual_rows` 表示该实例压缩设置与测算状态；
  - `computed_at`, `s0_revision`, `rules_read`, `data_complete`, `status`；
  - `sites[]: {zone_id, current_version, pending_version, observed_at, cache_reused, data_complete, reasons[]}`；
  - `rows[]: {protocol, port, cidr, reused, serves_current, serves_next, lossy, description}`；
  - `blockers[]`, `warnings[]`, `global_preflight:"not_evaluated"`。
- 不返回 `per_port.Ranges`；不返回全量容量/风险（继续留在模拟页）。若要给区块一个计数，只返回计划行数和 `add_rows`，不搬容量判断。

##### 9.3 标签与时间

- 行级只有两态：
  - `reused=false` → 「拟新增（模拟）」；
  - `reused=true` → 「复用（S0 已存在）」。
- 区块头部显示「只读测算 · 计算于 <本地时间> · 实例 S0 版本 <revision>」；站点版本来自缓存时显示「站点数据来自缓存（观察于 ...）」。
- `assumed=true` → 固定「假设启用（实际关闭）」；`module_enabled=false` → 固定「EdgeOne 回源实际关闭；本表仅只读测算」。页面同时复用 [I11-01 的 `simulation` 与 warning](#i11-01-implementation)，以区分实际开关和本次假设。
- `pending_review`/`residual_rows` → 「压缩残留待复查/候选 N 条（不是本表行）」。
- 不写「已查实当前云端存在」；`reused` 只解释为「本次测算读取的 S0 中已存在」。本项不新增独立的「当前云端规则列表」回读；窄查询读取 S0/TEO/DNS 仅用于生成同一压缩计划，不作为当前规则展示。需要独立的云端规则回读时，另行设计（本项不做）。

##### 9.4 等待、失效与晚到

- 点击后按钮 loading，文案「正在读取实例规则与站点版本；Lighthouse 读取可能等待 5 秒冷却」；期间禁用该实例按钮，其他实例互不影响。
- 请求失败：显示 HTTP 错误；409 显示「模拟/测算正在进行，请稍后」；403/404/400 显示具体校验错误；不自动重试。
- 页面卸载、切换实例、再次点击、绑定保存/删除、开关切换、实例设置变化：递增每实例 sequence，丢弃旧响应；清空或标「配置已变更，请重新测算」。
- 结果不持久化；刷新即丢。不自动定时刷新；用户需要时再点。
- 晚到响应不得在已卸载页面发提示，不得覆盖新实例/新配置的结果（复用现有 `active`/`sequence` 模式）。

##### 9.5 拟涉及文件

- 后端：
  - `syncer/` 新增只读方法（建议 `edgeone_compression_preview.go`），复用 `targetGroups`/`compressionContextFor`/`PlanTarget`/`planAttempt`/`buildCompressionPlan`/`dryRunCompressionForUnit` 的同一逻辑；若 `DryRun` 的单元构造不可直接复用，先抽出 `dryRunGroup` 辅助，禁止复制公式。
  - `webui/api/edgeone_compression.go`（新 handler）、`webui/api/deps.go`（路由）。
  - 如需把 409 复用 `dryRunMu`，在 `syncer` 暴露只读方法时持有同一锁；不要新增第二套并发读锁。
- 前端：
  - `webui/frontend/src/views/EdgeOne.vue`（折叠区、实例分组、按钮、状态/晚到/失效）；
  - 新增 `webui/frontend/src/components/CompressionCIDRTable.vue`（纯展示，默认无表）；
  - `webui/frontend/src/components/CompressionPreview.vue`（移除行表，保留摘要/阻断，加链接）；
  - `webui/frontend/src/components/DryRunResults.vue`（不再需要行表入口，保留单元摘要）；
  - `webui/frontend/src/types.ts`（新响应类型；`DryRunCompression` 不动或仅为共享字段）。
- 测试：
  - `syncer` 新用例（或 `build9_step3_dryrun_test.go` 扩展）：单实例/别名/多站点/无设置/关闭/模块关闭/站点不可用/S0 失败/阻断/缓存/请求范围/零写/与正式行一致/DNS 有损对照。
  - `webui/api` 新 handler 测试：严格 JSON、400/409/503、别名归并、多身份拒绝、未绑定拒绝、响应字段、`no-store`。
  - `webui/frontend/tests/edgeone-ui.test.mjs`：默认折叠、无自动请求、展开不请求、点击一次、实例过滤、加载/失败/晚到、配置变更清空、无设置/阻断/假设/模块关闭、表格标签/时间、行数/无 `Ranges`。
  - `build9-step6.test.mjs` / `dryrun-state.test.mjs`：模拟页移除行表后摘要仍在；既有压缩四态回归不因移动表格失效。
  - 可选 `tests/process` 浏览器：真实折叠/点击/晚到；本轮不要求。

##### 9.6 页面测试断言（后续实施验收）

1. 首屏：EdgeOne 页挂载后没有 `/api/edgeone/compression-preview` 调用；折叠区关闭；DOM 无压缩行表。
2. 展开：不产生请求；显示各实例区块/「尚未测算」/按钮；无绑定站点时显示原因。
3. 点击：只发一次 POST，body 的 `target_ids` 是该实例别名并去重；loading；响应后只更新该实例；其他实例不变。
4. 标签：`reused=false` → 拟新增；`reused=true` → 复用（S0 已存在）；顶部显示计算时间/S0 版本；`assumed`/`module_enabled=false` 有对应横幅。
5. 多站点/别名：一个实例只出现一个区块；站点列表完整；行不按站点重复；有「不能拆分到单站点」提示。
6. 晚到/切换：卸载或重新点击后旧响应不更新、不发提示；绑定保存/开关切换后旧结果被清除或标记过期。
7. 缺数据：未保存设置 → 未保存提示且零云请求；站点不可用/S0 失败/阻断 → 原因文本，不出现 `No Data` 空表；模块关闭 → 实际关闭横幅但只读测算仍可用（按 I11-01 B）。
8. 范围：空数组/多个物理身份/非 Lighthouse/未绑定 → 400 且零云请求；在途 → 409；`no-store`。
9. 计数：后端测试断言 S0/TEO 次数、Create/Delete/Confirm=0、压缩状态/缓存/事件写=0。
10. 迁移完成后，模拟页仅保留摘要、额外放行范围和阻断提示，链接可到达 EdgeOne 页的新测算入口，旧 CIDR 行表不再渲染。若 I11-08 提前交付，验证旧表默认收起且仍可查阅。保留既有无变更、数据不足和重叠回归。

#### 10. 后续验证默认折叠、数据归属和请求边界的路径

- **默认折叠**：先用无网络夹具挂载 `EdgeOne.vue`，断言行表和预览接口均未出现；展开后仍为零请求；只有按钮点击才有一次请求。再用真实浏览器复核折叠状态在路由切换/刷新后的表现（刷新后应回到收起、结果丢失，不出现旧表）。
- **数据归属**：用 `provider` 级测试固定「两站点同授权合并一行、`Covered` 含两个 ZoneID」；用 `syncer` 级测试固定「一个实例一个单元、多站点行合并、别名只读一次」；用 UI 测试固定「一个实例一个区块，不按站点重复，提示不能拆分」。任何后续改动若新增 per-row `zone_id`/`site_id`，必须同时证明一行只属于一个站点；否则只能作为 `covered_sites` 集合展示。
- **请求边界**：表驱动测试请求体（空/缺字段/未知字段/多身份/非 Lighthouse/未绑定/别名重复/正常），断言 400/409/503/200 与云读取次数；DNS 开启时增加「有损方案与全量模拟一致」和「省略 DNS 时保守阻断」两条对照；关闭态增加「模块关闭仍只读测算、正式零写入」和「I11-01 裁决变化时跟随」两条。
- **与模拟页一致性**：在实际 EdgeOne 启用且压缩启用/关闭语义相同的前提下，同一 S0/站点/设置下窄查询的 `rows` 必须与正式 `planAttempt`/`DryRun` 的对应实例行一致；用现有 `TestBuild9S3DryRunCompressionMatchesFormalNoSideEffects` 的「模拟=正式」思路扩展。模块关闭时只验证同一「假设启用」口径下的规划，不声称与当前正式计划一致；若窄查询省略 DNS/全局预检，一致性断言只覆盖压缩行本身，并单独断言差异提示存在。
- **回归**：后续实施后至少运行 `go test ./syncer ./webui/api -run 'TestI1106|TestBuild9S3|TestEdgeOne' -race`、前端 `node scripts/test-frontend.mjs edgeone step14` 和新增用例；真实云/浏览器/Linux/Docker 另行安排。

#### 11. 未验证与边界

- 本轮**没有实施**新接口、页面折叠、行表移动或任何正式测试；第 9 节是设计，不是已完成行为。
- 没有真实腾讯云 Lighthouse/TEO 读取、真实凭据/权限失败、真实站点规模/限速、真实浏览器、产品二进制/API、Linux/Docker、远端 CI 或发布证据。
- 现有 DryRun 响应没有 `computed_at`、S0 revision、站点快照观察时间；本轮只证明这些字段缺失会导致页面无法自证新鲜度，不把本地时间当服务端时间。
- `reused` 只证明本次 S0 存在，不证明云端正拥有；本项按用户选择不新增云端回读，因此「已查实当前存在」在 EdgeOne 表中仍不可得。需要时只能走清理预览或另立只读回读事项。
- 同一实例的规则无法安全归因到单站点；本项按实例展示解决，不承诺站点级拆分。若未来要站点级，只能做「该站点单独测算」的假设结果，并明确不等同正式计划。
- I11-01 的关闭态语义、I11-04 的 `per_port.Ranges`、I11-05 的文案、I11-07 的空表处理均不在本项内；本项只处理压缩 CIDR 明细表的位置、默认折叠和数据来源。
- 临时验证在 `/tmp/fwalizer-i1106/`，不是产品测试文件；后续实施必须把等价断言落到仓库正式测试，并以真实环境另行验收。

#### 12. 回写核对

- **回写前**　`git status`：`Issue11.md` 未暂存修改；工作树中的 I11-01、I11-02、I11-03、I11-04、I11-05、I11-07、I11-08、I11-09 记录为并行任务已有内容，本轮未修改。
- **回写后核对（核对时结果）**　`git status --porcelain=v2` 只有 `1 .M N... ... Issue11.md`，没有暂存、其他文件或未跟踪文件；`git diff --check` 无输出；`git diff -- Issue11.md` 的整文件 diff 同时包含并行任务的研究记录，本任务只新增本节 I11-06 研究记录（标题至下一个 `## I11-07` 之前），未改其他小节；整文件 `git diff --numstat` 会随并行写入变化，不作为本任务行数。未暂存、未提交、未推送、未部署。

### I11-06 现行代码复核与方案细化（2026-12-09）

本节基于 `beta / e142a38`，沿用 12 月 8 日的方案 C。之前关于「EdgeOne 关闭时无压缩行」和「DryRun 缺站点观察时间」的结论只适用于原研究基线。I11-01 已实现有效绑定下的关闭态假设，并在 `sites[]` 返回 `observed_at`、`data_source`、`reused`。新接口可以复用这套证据语义。实例 S0 版本与服务端测算完成时间仍需由新接口返回。 [dryrun_edgeone.go](syncer/dryrun_edgeone.go)

#### 实施边界

1. **一个物理实例、一次显式测算。** `POST /api/edgeone/compression-preview` 使用现有严格 JSON 解码器。`target_ids` 用于定位实例，校验所有提交 ID 同属一个已绑定站点的 Lighthouse 物理身份。只提交一个有效别名也要纳入同一实例的全部别名、绑定站点与适用规则。使用同一份运行时快照完成校验与规划。共享全量模拟的并发门与 Lighthouse 读取冷却，争用返回 409。
2. **共享实例规划。** 站点准备函数接收选中的站点范围，直接复用正式缓存有效期、查询证据及只读过渡保护。DNS 解析输入与实例规则输入各自按用途选取。共享 S0 冷却、实例基础规划输入和现有压缩规划，沿用 I11-01 模块关闭假设及实例压缩关闭试算。`global_preflight: "not_evaluated"` 固定表达这次查询只计算实例压缩行。即使站点、DNS、S0 与设置相同，预览和正式输出也只在来源参与条件相同时可对照。
3. **空态和证据。** 用明确状态表示未配置、无适用输入、站点资料不足、S0 失败、压缩阻断和仅清理。缺证据的行数/版本用未知表示，空行集只呈现状态与原因。`pending_review` 来自本机实例状态。若需返回残留候选数，从同一 S0 计算并明确是候选。`computed_at` 表示计划完成时刻，站点缓存显示原观察时刻，复用行仅证实本次 Lighthouse S0 已存在。模块关闭与实例压缩关闭是两个独立开关，两种假设可同时展示。
4. **一次切换入口。** EdgeOne 页新增默认折叠区，挂载、轮询和展开均不会触发测算。按物理实例展示目标记录及绑定站点，每组独立发起请求和展示结果。保存绑定、切换开关或离页时立即使相关结果及在途响应失效。可用现有本机状态轮询的配置代次识别其他页面发布的配置变化。入口可用后，同一批移除模拟页 CIDR 行表并增加跳转，模拟页继续展示容量、逐端口额外放行范围、残留和阻断原因。

#### 本轮验证

- 仓库外 Go overlay 复跑、更新原 I11-06 夹具。其中关闭态改用有效正数目标 ID，缓存断言核对 I11-01 观察时间。共 14 个顶层用例通过 `-race`，包括共享实例合并、别名只读一次、关闭态假设和两组新增对照。
- **跨实例 DNS 对照。** 只给另一实例配置域名，当前实例有 95 条 S0 规则，候选有损压缩需要扩大到 `/24`。域名解析地址在额外范围之外时生成这条有损行，落入额外范围时有损候选被排除。两次本实例的 DNS 新增数均为零。
- **按实例读取对照。** 临时组装现有只读规划函数，同一实例两个别名各绑一个站点。测算只读取该实例的一份 S0、两个绑定站点，另一实例 S0 和别名额外读取为零。全局允许双源时，行与全量模拟相同；另一实例的站点快照不可用时，全量预检阻断 EdgeOne，实例测算仍能给出行。夹具中云端增删、TEO 确认和压缩状态写入均为零。
- 既有 `syncer`、`provider`、`webui/api` 定向 race 回归通过，前端 EdgeOne / Step 14 共 40 项通过。验证对象为当前代码与仓库外夹具。正式接口、页面迁移、真实浏览器和真实云为后续实施验收。

#### 用户裁决（2026-12-09）

- 用户选择两项推荐并授权正式修复与文档同步。DNS 开启时解析全部适用域名，实例同轮新增只计算本实例的适用规则。
- 实例从未保存压缩设置时返回「未配置」，提示去实例设置，在调用 Lighthouse、TEO 或 DNS 前结束。

<a id="i11-06-implementation"></a>

### I11-06 实施与验证（2026-12-09）

- **实施基线**　`beta / e142a38`，本地相对 `origin/beta` ahead 4。实施前工作树已有本节研究补记。
- **后端**　`POST /api/edgeone/compression-preview` 按同一运行时快照校验并归并实例；共享全量模拟的防重入门、Lighthouse 冷却和基础规划输入，调用现有压缩规划。只查询选中实例和其站点，命中新鲜正式缓存时沿用原观察时刻。过渡保护与残留候选从本机证据及本次 S0 计算；测算不提交业务状态。站点或本实例 DNS 输入不足时直接给出资料不足原因。其他适用域名资料不足时，有损扩张保持保守阻断。响应标记 `global_preflight: "not_evaluated"`，配置在测算中变化时返回 409。 [预览逻辑](syncer/edgeone_compression_preview.go) · [API](webui/api/edgeone_compression_preview.go)
- **前端**　EdgeOne 页默认折叠，展开后只在实例按钮点击时测算。展示实例合并范围、站点版本和来源、双重关闭态假设、快照版本及行级新增/复用；空态显示原因。页面变更绑定或开关时清除结果，既有本机状态轮询也会使较旧配置代次的测算失效。模拟页改为明细入口，仍使用原有完整模拟响应和风险摘要。 [实例明细组件](webui/frontend/src/components/EdgeOneCompressionDetails.vue) · [模拟压缩摘要](webui/frontend/src/components/CompressionPreview.vue)
- **回归**　新增 Go/API 和前端行为回归，覆盖实例范围校验、两别名两站点、跨实例 DNS、有损阻断、两个关闭态、证据缺失、并发和冷却、配置失效、零写、默认折叠和摘要迁移。真实 Chrome 配合独立进程、临时 SQLite 与回环 Lighthouse/TEO 核对实际导航、按需请求、未配置空态和有损 CIDR 行。真实云和发布作为独立验收。
- **本地门禁**　`make all` 通过，含 225 项前端测试、12 个 Go 包的非缓存 race 测试、vet 和产品构建。`go test ./syncer ./webui/api -race -run '^TestI1106' -count=10` 通过。`go test -tags=step16 ./tests/process -run '^TestBuild9S7Browser$' -race -count=1 -v -timeout=5m` 通过。`git diff --check` 通过。

## I11-07 模拟结果为空时仍渲染整张表格

- **位置**　「模拟测试」页 → 目标规则明细。截图中的「已由外部规则满足」和「待新增」仍显示表头和 `No Data` 空态。 [DryRunResults.vue](webui/frontend/src/components/DryRunResults.vue)
- **原因**　组件对这些明细区块直接渲染表格，空数组也传给表格组件。用户要求空内容直接显示「无变更」或「无数据」。
- **实施状态**　已独立落实方案 A。五个区块保留标题，空区块显示对应的一行提示。以下研究记录保留实施前的代码和夹具证据。 [实施与验证](#i11-07-implementation)

### I11-07 研究记录（2026-12-08）

#### 研究基线与范围

- 研究启动时 `beta / cd0375bb12745e1ee5fabc3fee85183c48327c71`，相对本地 `origin/beta` ahead 1；工作树与暂存区干净。取证期间 `Issue11.md` 已出现其他问题的研究记录（取证开始时约 1304 行新增，后续仍有并发追加），属于本轮开始后出现的既有改动；本轮原样保留，只在 I11-07 下追加记录。仓库内最终只计划修改 `Issue11.md`。
- 已读 [AGENTS.md](AGENTS.md) 中模拟测试请求阶段、空结果语义、前端 UI 规范及 [Issue11.md](Issue11.md) 的 I11-07 条目。结论来自源码、既有测试、真实 Naive UI SSR 渲染和仓库外临时 fixture；没有修改产品代码、测试源码、依赖、配置或数据库，没有提交、推送或部署。
- 本机 Go `1.27.4 darwin/arm64`、Node `26.7.0`。临时 fixture 位于仓库外 `/tmp/i11-07/`：前端用 Vite SSR 加载真实 `DryRunResults.vue` 与真实 `naive-ui`，Go 用 `go test -overlay` 把临时测试加载进 `syncer` 包，不写入仓库。
- **未执行**：真实浏览器、真实四云、真实 EdgeOne 版本确认接口、真实 DNS 上游、Linux/Docker、当前 revision 远端 CI/GHCR。下列“实测”只证明前端渲染和 Go 规划语义，不等于真实云或产品进程验收。

#### 结论摘要

1. 根因不是“表格组件不能处理空数组”，而是 `DryRunResults.vue` 在 `hasTargetPlan(item)` 为真时**无条件渲染五张 `NDataTable`**：`desired`、`satisfied_by_owned`、`satisfied_by_external`、`to_add`、`cleanup_candidates`。空数组仍进入表格，Naive UI 继续渲染表头，并在表体显示默认 `No Data`。
2. `No Data` 的英文来自 Naive UI 默认 enUS：`App.vue` 的 `NConfigProvider` 未设置 `locale`，enUS 的 `Empty.description` 是 `No Data`。这不是后端字段或翻译缺失。
3. `hasTargetPlan` 只判断“有没有适用来源”（`domains` 或 `edgeone_sites`），不判断“计划数据是否可用”或“是否有变更”。`sharedTargetKey` 只判断“无直接来源的本地别名是否与其他本地目标共用物理目标”。两者都不应该被改成“有没有变更”的谓词。
4. 空数组有截然不同的含义：快照读取失败、DNS 部分失败、EdgeOne 站点不可用、无适用规则、共享物理目标、正常零变更、只有外部匹配、只有清理候选、平台无法实施，以及压缩计划导致的 results/execution_units 差异。**单个空数组不能证明没有预计变更。**
5. 现有 `dryrun-state.test.mjs` 和 `step14-ui.test.mjs` 使用 `NDataTable` 桩，只检查表格节点是否存在、`data` 里有没有行，**没有检查表头、`No Data` 或空态文案**；因此该缺陷在既有前端回归中不可见。`syncer/dryrun_test.go` 证明的是数组非 null 与规划语义，也不检查 UI 空态。
6. 用户在本轮选定：**逐区块单行提示**。保留五个区块标题，空数组时隐藏对应 `NDataTable`，在标题下显示一行状态提示；不在 I11-07 合并成目标级摘要，也不新增目标级「无变更」横幅。聚合与整页结构留给 I11-08。

#### 一、目标卡片与五个明细区块

`DryRunResults.vue` 的目标卡片在 `status === 'completed'` 且 `results` 非空时逐项渲染。卡片外层的分支顺序是：

1. `sharedTargetKey(item)`：显示「共用物理目标」及「查看共同执行单元」按钮，不渲染明细表。
2. 否则 `!hasTargetPlan(item)`：显示「无适用规则」标签和「正式同步将跳过此目标」，不渲染明细表。
3. 否则进入明细区：先显示 `item.error`（如有）、来源域名/站点，再**固定渲染五张表**。

| 区块 / 字段 | 当前实际渲染条件 | 数据来源 | 空数组的直接来源 | 空数组的含义 | 能否据此说“无变更” |
| --- | --- | --- | --- | --- | --- |
| 所需功能（`desired`） | 外层 `hasTargetPlan` 为真即渲染；无行时表头 + `No Data` | `provider.PlanTarget` 的完整期望集 | 快照读取失败（planner 未运行）；DNS 全部失败/为空；EdgeOne 站点不可用或该地址族合法为空；未生成任何期望 | 没有可展示的期望功能；可能是数据不可用，也可能是当前来源确实没有可展开的期望 | 否 |
| 已由 TAG 规则满足（`satisfied_by_owned`） | 同上 | 每个 `desired` key 被当前 TAG 精确满足的 `PlanMatch` | 没有 `desired` key 被 TAG 规则精确匹配；`desired` 为空时必然为空；陈旧 TAG 规则可能仍在 `cleanup_candidates` | “没有匹配记录”，不是“没有 TAG 规则” | 否 |
| 已由外部规则满足（`satisfied_by_external`） | 同上；标题明确「只读，永不改动」 | 每个 `desired` key 被非本工具 TAG 的规则精确匹配的 `PlanMatch` | 没有任何外部规则精确匹配 `desired`；`desired` 为空时必然为空 | 仅说明“本次所需功能没有被外部规则精确匹配”；不代表没有其他人工规则，也不代表整体无变更 | 否 |
| 待新增（`to_add`） | 同上；`:data="item.to_add?.length ? item.to_add : emptyChange()"`，三元分支两边都是 `[]` | 基础 planner 的 `plan.ToAdd` | 所有可实施期望已被 TAG/外部覆盖；仅剩平台无法实施项；快照失败；跨 TAG 冲突；EdgeOne/压缩范围被基础计划排除 | 可能是“无需新增”，也可能是“数据不可用/覆盖未证” | 仅强条件下 |
| 清理候选（`cleanup_candidates`） | 同上；`:data="item.cleanup_candidates?.length ? item.cleanup_candidates : emptyChange()"` | 基础 planner 的 `plan.CleanupCandidates` | 快照中不存在“所有 key 都不在 `desired`”的 owned TAG 规则；快照失败；`cleanup_candidates` 可能被压缩规划接管 | 可能是“未发现可清理项”，也可能是“快照不可用”或“压缩候选在执行单元” | 仅强条件下 |

补充：

- `cleanup_deferred`、`unsupported`、`conflicts`、`dns_errors` 已经用 `v-if` 按非空显示，不会产生空表；它们是空态文案必须保留的错误/原因分区，不能因隐藏表格而一起隐藏。
- 顶部统计条按 `results` 数组求和，存在 `execution_units` 时 `待新增`/`清理候选` 改用 unit 汇总。统计值仍是“数组计数”，不是“数据完整性”或“无变更”结论；快照失败时 `待新增 0` 与 `错误 1` 要一起读。
- `emptyChange()` 只返回 `[]`，没有改变渲染路径；它容易让人误以为已经有空态处理，实际只是把空数组再传一次。

#### 二、空态的三种层级

必须区分以下三件事，它们的文案不能互相替代：

1. **单个明细表为空**：目标仍有适用来源（`hasTargetPlan` 为真），只是某个数组为空。当前 bug 就在这一层：五张表照常渲染，空表显示表头 + `No Data`。
2. **整个目标没有适用规则**：`hasTargetPlan` 为假且没有共享物理目标；显示「无适用规则」和「正式同步将跳过此目标」，不渲染任何明细表。这是“不适用”，不是“无变更”。
3. **整次请求未返回结果**：`status === 'completed'` 但 `results.length === 0`；显示「本次未返回目标预览，请检查目标配置及页面提示」，并保留后端 `warnings`。这是“没有可展示的目标”，不是“所有目标无变更”。

另外还有一种“不渲染表格”的合法状态：**共享物理目标**。本地目标没有直接来源，但其 `execution_target_key` 与另一个有适用来源的本地目标相同；显示「共用物理目标」和「查看共同执行单元」，明细在执行单元汇总中。它不是“无适用规则”，也不是“无变更”。

#### 三、请求阶段与后端空数组合同

`useDryRun.ts` 固定四阶段，`completed` 只表示收到可展示响应，不表示所有目标正常：

| 阶段 | 前端行为 | 空数组能否证明无变更 |
| --- | --- | --- |
| `idle` | 显示「尚未执行模拟测试」，不渲染统计/目标卡片 | 不适用 |
| `running` | 开始时清空 `results`、`warnings`、`preflight`、`executionUnits`；只显示等待提示；页面入口 `loading` 阻止重复点击 | 否；旧结果已清空，本次尚未返回 |
| `completed` | `results`/`warnings` 用 `|| []` 归一，`execution_units` 仅在数组时接收，`preflight` 用 `|| null`；空结果保留中性提示和后端 warnings | 不能一概而论；`results=[]` 一定不能证明 |
| `failed` | HTTP 409/500/503 或网络错误进入失败；本次结果已清空，错误原因持久显示，可重试；页面通知错误 | 否；请求未完成 |

后端合同（[syncer.go](syncer/syncer.go) 与 [dryrun_test.go](syncer/dryrun_test.go)）：

- `DryRunResponse.Results`、`Warnings`、`ExecutionUnits` 初始化均为 `[]`；`DryRunResult` 的 11 个数组字段由 `emptyDryRunResult` 固定为非 nil 空数组；`PlanTarget` 也从空数组开始追加。`TestDryRun_ArraysNeverNull` 用结构化 JSON 检查顶层和目标层数组的存在、非 `null` 与数组类型，并对 `null`/缺失/对象类型做负向控制。
- 空数组只表示该字段“没有追加元素”，不自动表示“输入完整”。同一响应里可能同时有 `error`、`dns_errors`、`cleanup_deferred`、`unsupported`、`conflicts` 或 `warnings`。
- `state == nil`：`results` 为空并带「运行时状态尚未就绪」warning；零目标还会带「暂无云资源目标…」；DNS 开启但零域名规则还会带「暂无域名规则…」warning。`results=[]` 与“没有任何变更”无关。
- 云快照读取失败：每个本地目标得到 `emptyDryRunResult` 骨架，`Domains` 仍可回显本地规则域名，`Error` 为读取错误，`Desired`/`ToAdd`/`CleanupCandidates`/`CleanupDeferred`/`DNSErrors` 等均为空；planner 没有运行。
- DNS 失败：`PlanTarget` 把失败/空解析写入 `DNSErrors` 并跳过该规则，`Desired` 可能为空或只剩成功解析的部分；`CoverageReady` 为 false，`CleanupDeferred` 至少包含 DNS 与覆盖门原因。
- 仅 EdgeOne 站点不可用：`Domains` 为空、`EdgeOneSites` 非空、`Error` 为空；`Desired` 为空，`CleanupDeferred` 含 `edgeone_unavailable`、`desired_empty`、`coverage_not_ready` 等门原因；`DryRunResult` **没有 `edgeone_errors` 字段**，站点层面的不可用只能在执行单元 `sites[].data_complete/reasons` 或清理延后原因中看到。
- 共享物理目标：无直接来源的别名仍会得到一个结果骨架，`ExecutionTargetKey` 与有来源的别名相同；其 `Desired`/`ToAdd`/`CleanupCandidates` 可能为空，也可能带 `CleanupDeferred`，但前端因 `hasTargetPlan` 为假而不展示其表格，改为显示共享目标入口。真正动作以执行单元为准。
- 正常零变更：`Desired` 非空、`SatisfiedByOwned`/`SatisfiedByExternal` 覆盖全部可实施项、`ToAdd`/`CleanupCandidates` 为空、`CoverageReady` 为真、`Error`/`DNSErrors`/`Unsupported`/`Conflicts`/`CleanupDeferred` 为空，并且对应执行单元 `data_complete=true`、`planned_add=0`、`cleanup_candidates=[]`。只有这种组合才足以支撑“无需新增/未发现可清理项”。

**关键边界：目标级 `to_add`/`cleanup_candidates` 不是物理执行单元的最终动作。** `dryRunResultFromPlan` 使用基础 `plan.ToAdd`/`plan.CleanupCandidates`；执行单元会再接压缩规划、过滤压缩范围并合并压缩候选。实测压缩启用时，目标卡 `to_add=[]` 而执行单元 `planned_add=1`（见下文 `TestI1107CompressionTargetVsUnit`）。因此任何“无需新增/无变更”的结论都必须同时核对 `execution_units`。

#### 四、实测结果

**既有回归（未修改仓库测试）**

- `cd webui/frontend && npm run test:dryrun`：17 项通过。
- `cd webui/frontend && npm run test:step14`：23 项通过。
- `go test ./syncer -run 'TestDryRun' -count=1`：通过。
- 这些用例覆盖请求阶段、无适用规则不渲染空表、目标错误/DNS/冲突分区、数组非 null 等；`dryrun-state` 的 `tables` 只收集 `NDataTable` 的 `data`，`step14-ui` 也只检查节点和文案，均未断言表头或 `No Data`。

**仓库外前端 SSR fixture（真实 `DryRunResults.vue` + 真实 `naive-ui`）**

命令：`cd webui/frontend && node --test /tmp/i11-07/render.test.mjs`；8 项通过。

| 场景 | 渲染结果 |
| --- | --- |
| 目标有 `domains`，五数组全空且 `error='云快照读取失败'` | 5 张表、5 个 `No Data`；五组表头仍存在；错误提示同时存在 |
| `desired`/`satisfied_by_owned` 有数据，外部/待新增/清理为空 | 5 张表、3 个 `No Data`；非空行可见 |
| 五数组都有数据 | 5 张表、0 个 `No Data`；行内 CIDR/TCP 可见 |
| 无适用规则（`domains`/`edgeone_sites` 均空） | 0 张表；显示「无适用规则」「正式同步将跳过此目标」 |
| `results=[]` | 0 张表；显示「本次未返回目标预览」，无「无变更」 |
| DNS 失败 | 5 张表、5 个 `No Data`；DNS 错误与清理延后原因可见 |
| 仅 EdgeOne 站点不可用 | 5 张表、5 个 `No Data`；站点 ID 与清理延后原因可见 |
| 共享物理目标别名 | 别名 0 张表；「共用物理目标」「查看共同执行单元」可见；有来源目标仍有 5 张表、3 个 `No Data` |

**仓库外导航 fixture**

命令：`cd webui/frontend && node --test /tmp/i11-07/nav.test.mjs`；1 项通过。点击「查看共同执行单元」调用 `scrollIntoView({ block: 'start' })`，锚点为 `dryrun-unit-1`（取 `units` 中同 `target_key` 的 `target_ids[0]`）。

**仓库外 Go overlay fixture**

命令：`go test ./syncer -overlay=/tmp/i11-07/overlay.json -run '^TestI1107' -count=1 -v`；11 个子场景全部通过。

| 场景 | 观察 |
| --- | --- |
| 已知零变更 | `desired=1 owned=1 external=0 to_add=0 cleanup=0 coverage=true deferred=0` |
| 零目标（本轮零规则夹具） | `results=0 units=0`；warnings 同时含「暂无云资源目标…」与「暂无域名规则…」 |
| 云快照读取失败 | `error='fixture: snapshot read failed'`；`desired/to_add/cleanup/deferred=0`，`coverage=false` |
| DNS 失败 | `desired=0 dns_errors=1 to_add=0 cleanup=0 coverage=false deferred=3 error=''` |
| 部分解析失败 | `desired=1 dns_errors=1 to_add=1 coverage=false deferred=2` |
| 无适用规则 | 空骨架，`coverage=false`，`error=''` |
| 外部规则精确匹配 | `owned=0 external=1 to_add=0 coverage=true` |
| 只有清理候选 | `to_add=0 cleanup=1 coverage=true deferred=0` |
| 平台无法实施（SWAS + IPv6） | `desired=1 unsupported=1 to_add=0 coverage=false deferred=2` |
| 仅 EdgeOne 站点不可用 | `domains=[] sites=[zone-a] desired=0 to_add=0 cleanup=0 deferred=3 coverage=false error=''`；unit `data_complete=false`、`error=''` |
| 共享物理目标 | 两个结果同 `execution_target_key`；有来源别名 `domains=[a.example.com]`，另一别名 `domains=[] desired=0 to_add=0 cleanup=0 deferred=2 error=''` |

**压缩 target/unit 对照**

命令：`go test ./syncer -overlay=/tmp/i11-07/overlay2.json -run '^TestI1107CompressionTargetVsUnit$' -count=1 -v`；通过。目标卡：`domains=[] sites=[zone-a] desired=0 to_add=0 cleanup=0 deferred=2 coverage=false error=''`；执行单元：`planned_add=1`、`compression.rows=1`、`compression.add_rows=1`。这直接证明“目标 `to_add` 为空”不等于“本次没有新增”。

#### 五、逐区块文案矩阵

先约定判定符号（只在 `hasTargetPlan` 为真时进入明细区）：

- `E`：`item.error !== ''`（云快照读取失败；planner 未运行）。
- `D`：`dns_errors.length > 0`（DNS 失败或为空，期望集不完整）。
- `O`：`cleanup_deferred` 中存在 `code === 'edgeone_unavailable'`（EdgeOne 站点输入不可用）。
- `N`：`desired.length > 0`。
- `U` / `C`：`unsupported.length > 0` / `conflicts.length > 0`。
- `CR`：`item.coverage_ready`。
- `unit`：`executionUnits` 中 `target_key === item.execution_target_key` 的项。
- `UC`：`unit?.data_complete === true`。
- `UA` / `UK`：`unit.planned_add` / `unit.cleanup_candidates.length`。
- `DF`：`cleanup_deferred.length > 0`。

| 区块 | 空数组时的状态 | 建议标题下文案 | 是否允许“无动作”结论 |
| --- | --- | --- | --- |
| 所需功能 | `E` | 云快照读取失败，所需功能不可用 | 否：数据不可用 |
| 所需功能 | `D` | DNS 解析失败或为空，所需功能不完整 | 否：输入不完整 |
| 所需功能 | `O` | EdgeOne 站点数据不可用，所需功能不完整 | 否：输入不完整 |
| 所需功能 | 其他 | 本次未生成所需功能；原因见下方 | 否：不能据此说无变更 |
| 已由 TAG 满足 | `E` | 云快照读取失败，无法判断 TAG 覆盖 | 否：数据不可用 |
| 已由 TAG 满足 | `N=0` | 没有所需功能，因此没有 TAG 覆盖记录 | 不适用 |
| 已由 TAG 满足 | `D` 且 `N>0` | 已解析的所需功能均未由 TAG 规则满足；DNS 数据不完整 | 否：仅部分输入 |
| 已由 TAG 满足 | 其他 | 没有所需功能已由 TAG 规则满足 | 否：这是匹配结果，不是整体无变更 |
| 已由外部满足 | `E` | 云快照读取失败，无法判断外部规则匹配 | 否：数据不可用 |
| 已由外部满足 | `N=0` | 没有所需功能可供外部规则匹配 | 不适用 |
| 已由外部满足 | `D` 且 `N>0` | 已解析的所需功能未被外部规则精确匹配；DNS 数据不完整；不代表本次无变更 | 否：必须显式说明匹配结果 |
| 已由外部满足 | 其他 | 未发现外部规则精确匹配本次所需功能；不代表没有其他人工规则，也不代表本次无变更 | 否：不得外推整体无变更 |
| 待新增 | `E` | 云快照读取失败，无法判断是否需要新增 | 否：数据不可用 |
| 待新增 | `unit` 存在且 `UA>0` | 本目标规则明细未计划新增；物理目标预计新增 `UA` 条，见上方执行单元 | 否：动作在 unit |
| 待新增 | `unit` 存在但 `UC=false` | 执行单元数据不完整，无法确认是否无需新增 | 否：数据不可用 |
| 待新增 | `D` | DNS 数据不完整，无法确认是否还有新增 | 否：输入不完整 |
| 待新增 | `U` | 没有可自动新增的规则；部分期望平台无法实施（见下） | 否：目标部分实施 |
| 待新增 | `C` | 未计划新增；存在冲突（见下） | 否：需人工确认 |
| 待新增 | `N=0` | 本次未生成所需功能，未计划新增 | 不适用 |
| 待新增 | `!E && !D && !U && !C && CR && UC && UA=0` | 无需新增：可实施的所需功能均已覆盖 | 是（仅基础计划 + 当前 unit 证据） |
| 待新增 | 其他 | 未计划新增；覆盖证据不完整（见下） | 否：证据不足 |
| 清理候选 | `E` | 云快照读取失败，无法判断清理候选 | 否：数据不可用 |
| 清理候选 | `unit` 存在且 `UK>0` | 本目标规则明细未发现清理候选；物理目标有 `UK` 条清理候选，见上方执行单元 | 否：动作在 unit |
| 清理候选 | `unit` 存在但 `UC=false` | 执行单元数据不完整，无法确认是否有清理候选 | 否：数据不可用 |
| 清理候选 | `UC && UK=0 && DF` | 本次快照未发现 TAG 清理候选；清理安全门原因见下 | 可描述候选，但不能说“无需清理” |
| 清理候选 | `UC && UK=0 && !DF` | 本次快照未发现可清理项 | 是（仅快照候选观察） |
| 清理候选 | 其他（含 unit 缺失） | 数据不完整，无法确认是否有清理候选 | 否：证据不足 |

目标整体：

- **本项不新增目标级「无变更」横幅。** 逐区块提示已经足够消除表头/`No Data`；目标级摘要会掩盖“外部未匹配”“数据不可用”“压缩动作在 unit”等区别，且会先于 I11-08 改结构。
- 如果未来 I11-08 需要目标级结论，最低条件应为：`!E && !D && !O && !U && !C && !DF && N>0 && CR`，同时 `to_add=[]`、`cleanup_candidates=[]`、`UC=true`、`UA=0`、`UK=0`、`unit.error===''`（必要时再核对 `unit.compression.residual_rows`），才可写「本次预计无新增或清理」。任一条件不满足只能写“未计划/无法确认”，不能写「无变更」。

#### 六、方案比较与用户裁决

| 方案 | 阅读 | 错误可见性 | 对 I11-08 的影响 | 成本/风险 |
| --- | --- | --- | --- | --- |
| A. 逐区块单行提示（保留五个标题，空表隐藏） | 比当前明显短；空区块仍有标题和一行解释，全空时仍会有五行 | 高：每个区块独立说明“已知为空/数据不可用/不适用”，错误、DNS、冲突、清理延后分区不受影响 | 不预设新区块结构，I11-08 可在此基础上继续合并/重排 | 改动集中在 `DryRunResults.vue` 的五个 `v-if` 与文案函数；测试面可控 |
| B. 多个空区块合并为一条目标级摘要 | 最短；空目标只读一行 | 中：摘要容易把“未匹配/数据不可用/无动作”混成一句，必须额外保留原因分区才不丢错误 | 会先定义一套目标级摘要，可能与 I11-08 新的主机/安全组结构冲突，产生返工 | 需要分组规则、全空/部分空两套路径；验收面更大 |
| C. 逐区块提示 + 完整证据时目标级摘要 | 最短且信息完整（正常零变更时） | 高，但需要同时核对 results 与 execution_units | 最接近 I11-08 的“先看结论再看明细”，但也最可能被 I11-08 重构吸收 | 两套路径；压缩/共享目标下结论条件复杂 |

2026-12-08 用户在本轮选择 **A（逐区块单行提示）**。记录为既定范围：I11-07 只做逐区块空态，不做合并摘要，不新增目标级“无变更”横幅；目标级归纳留给 I11-08 统一裁决。若后续希望合并，B/C 仍需重新确认区块范围和 `execution_units` 口径。

#### 七、拟改动位置

**生产文件（后续实施，不在本轮修改）**

- [DryRunResults.vue](webui/frontend/src/components/DryRunResults.vue)
  - 在 `hasTargetPlan` 附近新增只读辅助函数：`unitFor(item)`、`hasIssueCode(item, code)`、各区块的空态文案函数；不要把 `hasTargetPlan` 改成 `desired.length > 0`，也不要把 `sharedTargetKey` 改成“有动作”判断。
  - 五个区块的标题保留；`NDataTable` 改为 `v-if="rows.length"`，`v-else` 渲染一行提示。`desired` 用 `desiredRows(item.desired).length`，`owned`/`external` 用 `matchRows(...).length`，`to_add`/`cleanup_candidates` 用数组长度；可以增加 `hasRows` 避免模板重复计算。
  - `to_add` 与 `cleanup_candidates` 的文案必须读取 `unitFor(item)`；目标数组为空但 unit 有动作时，文案指向「上方执行单元」，不能写「无需新增」或「未发现可清理项」。
  - 保留现有 `item.error`、`warnings`、`preflightHint`、`cleanup_deferred`、`unsupported`、`conflicts`、`dns_errors` 的渲染位置与顺序；空态提示不能替代这些原因。
  - 建议给五条提示加稳定测试标识：`data-testid` 分别为 `dryrun-empty-desired`、`dryrun-empty-owned`、`dryrun-empty-external`、`dryrun-empty-to-add`、`dryrun-empty-cleanup`；便于模板测试与 SSR 测试定位，不依赖文案全文。
- 不改后端 DTO、planner、API、schema、`useDryRun.ts`。`execution_units` 已足够提供 unit 核对信息；本轮不需要新增字段。

**测试文件（后续实施）**

- [dryrun-state.test.mjs](webui/frontend/tests/dryrun-state.test.mjs)：扩展既有编译夹具，覆盖部分为空、全空、错误、无适用规则、共享目标；用 `tables.length` 和提示文案断言“空区块没有表格、非空区块仍有表格”。
- 新增一个 SSR/真实 Naive UI 的定向测试（或复用本轮仓库外 `render.test.mjs` 的做法）覆盖表头与 `No Data`；现有桩测试无法证明 Naive 内部空态，单靠 `tables` 数组不够。
- 共享目标跳转继续用编译夹具断言 `scrollIntoView` 的锚点；本轮 `nav.test.mjs` 已证明当前实现，可作为后续回归模板。
- Go 侧不需要新增生产测试；现有 `TestDryRun_ArraysNeverNull`、`TestDryRun_IncludesTargetsWithoutApplicableRules`、`TestDryRun_NoRulesReturnsAllConfiguredTargets`、`TestDryRun_CooldownScheduling` 保持。若要固定本轮新增语义，可把仓库外 overlay 的“快照失败/DNS 失败/EdgeOne 不可用/压缩 target-unit 差异”转成正式测试，但这属于后续实施范围，不是本轮文档改动。

#### 八、验收断言

以下表格数量、目标卡和跳转断言适用于 I11-07 先在旧布局独立交付的情况。若与 I11-08 同批实施，改在资源卡的规则明细断言空表隐藏、非空表保留、原因可见及单元有动作时不输出「无需新增」。共享目标在同一资源卡内可查，沿用 I11-08 的交互验收。

1. **全空 + 快照错误**：目标卡内 0 个 `NDataTable`；五条空态提示均可见；`No Data` 不出现；`item.error` 仍显示；不得出现「无变更」。
2. **部分为空**（`desired`/`owned` 有行，外部/待新增/清理为空）：只有 2 个 `NDataTable`；3 条空态提示；非空表仍有表头与行；`No Data` 不出现。
3. **五表有数据**：5 个 `NDataTable`；无空态提示；无 `No Data`；行字段（CIDR/协议/端口/描述）仍可见。
4. **DNS 失败**：`desired`/`owned`/`external` 提示说明 DNS 不完整；`to_add`/`cleanup` 不得出现「无需新增」「未发现可清理项」；`dns_errors` 与 `cleanup_deferred` 原因仍显示。
5. **仅 EdgeOne 站点不可用**：`edgeone_sites` 标签和站点行仍显示；`desired` 提示说明 EdgeOne 数据不可用；`to_add`/`cleanup` 不得给出无动作结论；`cleanup_deferred` 原因仍显示。
6. **已知零变更**：`to_add` 提示「无需新增：可实施的所需功能均已覆盖」；`cleanup` 提示「本次快照未发现可清理项」；`No Data` 不出现；执行单元 `data_complete=true`、`planned_add=0`、`cleanup_candidates=[]`。
7. **外部匹配为空**：提示必须包含“未发现外部规则精确匹配”和“不代表本次无变更/不代表没有其他人工规则”；不能只写「无变更」。
8. **压缩 target/unit 差异**：目标 `to_add=[]`、unit `planned_add>0` 时，提示指向执行单元，不能写「无需新增」；目标 `cleanup=[]`、unit `cleanup_candidates` 非空时同理。
9. **无适用规则**：0 个表、0 条空态提示（只保留跳过说明与标签）；`hasTargetPlan` 语义不变。
10. **共享物理目标**：别名 0 个表；共享提示与按钮可见；按钮跳到 `dryrun-unit-${target_ids[0]}`；有来源目标仍按上述规则渲染。
11. **零结果**：0 个目标卡；显示「本次未返回目标预览」；warnings 原样保留；不得出现「无变更」。
12. **请求阶段**：`idle`/`running`/`failed` 均不渲染统计与目标卡；失败原因持久；`completed` 只表示收到响应，不能据此写全局无变更。
13. **既有回归**：`dryrun-state`、`step14-ui`、`syncer` DryRun 测试全部通过；新增空态测试在旧实现上必须失败（旧实现会渲染空 `NDataTable` 与 `No Data`），以证明判别力。

#### 九、边界、依赖与待裁决

- 本轮只完成研究、取证与文档回写，没有修改 `DryRunResults.vue`、测试、后端或依赖；上述“拟改动位置”和“验收断言”是后续实施路径，不是已完成实现。
- 真实浏览器、真实 Naive UI 在浏览器中的字体/布局、真实云与 EdgeOne 查询、Linux/Docker、远端 CI 均未执行。SSR 证明的是 Naive UI 默认空态和模板分支，不等于真实浏览器验收。
- **依赖 I11-01**：[I11-01 已实施](#i11-01-implementation)。关闭态有有效绑定时，站点进入规划；配置了站点但没有有效绑定时提示未模拟。I11-07 的空表调整沿用这两种状态。
- **与 I11-06／08 的接线**：I11-07 的逐区块空态不依赖压缩 CIDR 行表的位置。I11-08 将同一空态判断带入最终规则明细，按 `execution_units` 核对动作，保留目标级严格条件。资源行如有受保护或延后的候选，单独显示候选与原因。
- **目标级统计**：顶部「待新增/清理候选」在 `execution_units` 存在时用 unit 汇总，但「所需功能/已由 TAG 满足/已由外部满足」仍是目标数组求和；错误目标会显示 0，不能脱离「错误」计数单独解读。是否在 I11-08 增加“数据不完整”统计提示，留给该研究项。
- **目标明细与执行单元不一致**：压缩启用时目标 `to_add=[]` 而 unit `planned_add>0` 已实测；共享物理目标下别名结果也可能与 unit 不同。I11-07 只修正空表展示，不统一两套计数；I11-08 研究按主机/安全组归纳时应优先消费 `execution_units`。
- **后端文案**：`cleanup_deferred` 的清理门文案在候选为零时仍可能写「保留全部清理候选」（例如 DNS 失败、无 owned 规则）；本项不修改后端，空态提示应避免与这些原因一起被读成“有很多候选待处理”。
- **既有 `No Data` 来源**：`App.vue` 未设置 `NConfigProvider` 的 `locale`，Naive UI 使用 enUS；本轮只针对目标明细空表隐藏表格，没有全局切换中文 locale，也没有改其他页面的空态。

#### 十、回写核对

- `git status --short`：仅 `M Issue11.md`；没有产品代码、测试、依赖、配置或数据库改动。
- `git diff -- Issue11.md`：本轮新增内容位于 I11-07 研究记录；同文件其他问题的研究记录为取证期间出现的既有改动，未回退、未覆盖。
- `git diff --check`：无输出（无空白错误）。
- 本轮没有 `git add`、`git commit`、`git push`、部署或构建产品；仓库外临时 fixture 不进入仓库。

<a id="i11-07-implementation"></a>

### I11-07 实施与验证（2026-12-09）

- **裁决**　用户选定先独立交付，并授权修复与文档同步。实施前为干净的 `beta / c94cf4f`。
- **规则明细**　五个区块只有存在数据行时才显示 Naive UI 表格。空区块仍显示标题，按快照失败、来源数据不完整、未匹配、未规划或已确认的结果显示一行说明。已有规则行、原始错误、DNS、冲突、平台限制、清理延后和共享目标跳转继续显示。 [结果组件](webui/frontend/src/components/DryRunResults.vue)
- **文案依据**　按物理目标键关联执行单元。物理目标有计划行时，给出新增或候选数量和查看位置；对被阻断或数据不完整时已有的预计新增标注「仅供参考」。数据齐备且目标与执行单元都证明覆盖、当前规划无新增也无相关阻断时，显示「无需新增」。压缩关闭时，假设开启试算的阻断仍在独立摘要中显示。清理空态只说明当前快照候选情况。沿用现有 API、规划器、统计和安全门。
- **回归**　定向新增六项测试，覆盖空表消失、非空表保留、快照和来源失败、物理目标的新增和清理、共享目标跳转、当前阻断与假设阻断，以及清理延后。六项在实施前组件上均按预期失败。 [前端回归](webui/frontend/tests/dryrun-state.test.mjs)
- **本地验收**　`make all` 通过，含前端生产构建、231 项前端测试、12 个 Go 包的非缓存 race 测试、vet 和产品构建。Step 7 浏览器过程测试通过，真实 Chrome 在独立二进制和回环云替身上看到两张含 CIDR 行的非空表和三条空态。开启压缩后看到五条空态、零空表头及「物理目标预计新增 1 条」。`git diff --check` 通过。真实云、远端 CI、镜像发布与部署尚未验收。 [浏览器断言](tests/process/testdata/step7/browser.mjs)

## I11-08 研究事项 · 简化模拟测试的用词与结果结构

- **位置**　「模拟测试」页（`/#/dry-run`）→ 结果总览、「执行单元」、目标规则明细和「实例策略压缩」。 [DryRunResults.vue](webui/frontend/src/components/DryRunResults.vue) · [CompressionPreview.vue](webui/frontend/src/components/CompressionPreview.vue)
- **原因**　「所需功能」「执行单元」「物理目标」「过渡期峰值」「清理候选」等用词沿用系统内部概念，用户需要先理解术语才能判断结果。页面依次展示统计、执行单元和目标规则明细，容量、覆盖状态和规则表又分布在不同区块，难以快速看清本次预计有哪些变化、哪些目标存在问题。
- **研究内容**　梳理结果页的标题、状态、提示和区块顺序，统一为简短、易懂的中文，去掉内部术语。研究如何让用户先看到按主机或安全组归纳的结果，快速知道预计新增哪些规则、哪些规则可能清理、有没有问题及其原因。需要时再查看容量、压缩和规则明细。文案应清楚区分模拟预计、数据不足和正式同步后的实际结果。

### I11-08 研究记录（2026-12-08）

#### 研究基线与范围

- 研究开始于 2026-12-08 13:22（UTC+8）：分支 `beta`，HEAD `cd0375bb12745e1ee5fabc3fee85183c48327c71`，本地 `origin/beta` 为 `2dedd91`，ahead 1、behind 0；`git status --porcelain`、`git diff`、`git diff --cached` 均无输出，工作树与暂存区干净。本机 Go `1.27.4 darwin/arm64`，Node `26.7.0`，npm `11.19.0`。
- 回写时 `Issue11.md` 已有并行的 I11-01、I11-02、I11-03、I11-04、I11-05、I11-06、I11-07、I11-09 研究记录，且取证过程中仍在增加；本轮只替换 I11-08 小节，未改动其他条目。若并行任务继续修改本文件，以「只改 I11-08」为准复核差异。
- 方法：阅读 `RunTest.vue`、`useDryRun.ts`、`DryRunResults.vue`、`CompressionPreview.vue`、`types.ts`、`syncer/syncer.go`、`syncer/dryrun_edgeone.go`、`syncer/dryrun_compression.go`、`syncer/target_group.go`、`provider/plan.go`、`provider/compression.go`、`provider/compression_runtime.go`、`webui/api/sync.go`；运行既有前端/Go 用例；在仓库外 `/tmp/fwalizer-i11-08/` 用 `go test -overlay` 注入 18 个夹具（不改仓库源码），再用同一批真实 `DryRunResponse` JSON 挂载真实 SFC 渲染。
- 临时夹具只用现有测试替身（`newProbeProvider`、`step10TEO`、`step11*`、`step3*`、内存过渡/压缩状态）和临时 SQLite/内存状态；没有访问真实云、真实 EdgeOne、真实 DNS 上游或业务数据库，没有修改产品代码、正式测试、依赖、schema 或部署，没有提交/推送。
- 下文「实测」指仓外夹具与真实 SFC 渲染；「既有用例」指仓库内测试；「静态推导」指源码阅读；「方案示意」指文字线框，尚未实现。

#### 结论摘要

1. 当前结果页不是「文案不统一」这么简单：**同一个数在不同区块按不同对象统计**。顶部 8 个数字中，「已配置目标」「所需功能」「已由 TAG 满足」「已由外部满足」「无法实施」「错误」按本地目标记录逐条相加；「待新增」「清理候选」一旦存在 `execution_units` 就改按物理资源汇总。同一行数字混用了两种口径，且没有任何标签说明。
2. **共享物理目标的本地记录会产生重复和错误数字**。同一份域名规则/站点绑定到同一云资源的两个本地 ID 时，`results[].desired` 会各算一份（实测 2+2=4），而物理单元只应新增 2 条；共享读取失败时「错误」会按本地记录显示 2，实际只有 1 个资源读取失败；没有直接绑定的别名按自身空期望集规划，甚至会把物理资源上仍被需要的规则算成自己的清理候选（实测物理 0、别名本地结果 1）。
3. **阻断、数据不足和「预计新增」没有分层**。预检重叠时页面仍显示「待新增 2」；CVM 预计 101 超过上限 100 时顶部仍显示「待新增 1」；压缩被容量阻断时顶部全是 0，而压缩阻断原因却说「新增 1 条超过预算 0 条」；压缩状态读取失败时顶部「错误 0」而单元「数据：不完整」。用户无法从首屏区分「会执行」「不会执行」「无法判断」。
4. **页面没有折叠，只有一次页内跳转**。目标卡片固定渲染 5 张表，空数组也渲染表头和 Naive UI 默认英文 `No Data`（`App.vue` 没有配置中文 locale）；压缩区从状态、指标、逐端口完整范围到阻断原因、CIDR 表全部展开。用户必须线性滚过「统计 → 每个执行单元 → 每个本地目标」三层，才能看到清理延后、DNS 失败或共享别名的原因。
5. 用户已裁决：**首屏按云资源列结果、行内展开明细（方案 B）**；顶部采用**物理资源口径的 6 个数字**；**阻断/数据不足等有问题的资源默认展开原因，正常资源默认折叠**；共享的目标记录并入所属资源卡（见 §6.5、§7）。研究推荐的是「先全局结论，再按云资源看结果与原因」（方案 C），用户选择 B，本记录保留差异与代价。
6. B 方案第一版可在现有响应上完成大部分数字：物理资源的新增数、清理候选/可删除/受保护数、限额、读取完整性、错误、压缩状态都在 `execution_units` 中；目标记录明细在 `results` 中；云产品中文名和地域可通过现有 `GET /api/targets` 关联。需要 API 增补的是「物理口径的期望/已满足/平台不支持数」「单元级原因列表」「压缩被阻断时的意向新增数」「Lighthouse 已知上限」以及 I11-06 在 EdgeOne 页所需的压缩行数据（见 §8）；若不做 API，第一版必须按 §8.3 降级并在 UI 标注，不能声称六个数字全部严格物理口径。
7. 落地 B 会改变 Issue7 §7.5「每目标一个卡片」的首层组织方式；数据合同（`results` 每目标一项）可以保持不变，但页面首层变为按物理资源分组、本地目标在展开区内逐项列出。这是用户本次选择带来的合同差异，实施前应在验收中明确记录（见 §7.6）。

#### 一、现有页面盘点

`RunTest.vue` 只有标题、说明、执行按钮、最近请求时间和结果组件；`useDryRun` 固定发送空 body 的 `POST /api/sync/dryrun`，按 `idle/running/completed/failed` 管理状态。请求失败会清空旧结果并持久显示错误；`completed` 只表示收到可展示响应，不表示目标正常（既有 Issue7 §7.5 合同）。 [RunTest.vue](webui/frontend/src/views/RunTest.vue) · [useDryRun.ts](webui/frontend/src/composables/useDryRun.ts) · [sync.go](webui/api/sync.go)

`DryRunResults.vue` 的实际渲染顺序如下（`status==='completed'`）：

| 顺序 | 区块 | 现有标题/文案 | 数据来源 | 层级 |
| --- | --- | --- | --- | --- |
| 1 | 顶部说明 | 「模拟测试按当前云资源目标与域名规则计算变更预览，不实际写入任何云防火墙规则……」 | 静态 | 整页 |
| 2 | 请求提示 | 「模拟测试请求完成，请查看结果与提示」 | 请求结果 | 整页 |
| 3 | 后端 warnings | 原文逐条显示，如「暂无云资源目标……」「过渡保护记录读取失败……」 | `warnings` | 整次模拟 |
| 4 | 全局预检 | 「全局预检完整，未发现地址重叠；以下仍只是预览，不会写入云端」「全局地址重叠，正式同步会阻断两侧…」「数据不足：DNS 与 EdgeOne 两侧输入均不完整…」等 | `preflight` | 整次模拟 |
| 5 | 统计条 | 已配置目标、所需功能、已由 TAG 满足、已由外部满足、待新增、清理候选、无法实施、错误 | 见 §3 | 混合（本地目标+物理资源） |
| 6 | 执行单元卡 | `执行单元 {provider}`；`物理目标 {target_key}`；关联本地目标；已读规则/当前规则/预计新增/过渡期峰值/已知限额；覆盖/数据；清理候选/可删除/受保护；快照错误；站点版本；冲突 | `execution_units[]` | 物理资源 |
| 7 | 压缩预览 | 「实例策略压缩：已开启/已关闭」；假设提示或「有效规划：normal」；占用/预算/峰值/借用/清理/风险/退出残留；逐端口完整范围；阻断；CIDR 表 | `unit.compression` | 物理 Lighthouse 实例 |
| 8 | 空结果 | 「本次未返回目标预览，请检查目标配置及页面提示」 | `results` | 整次模拟 |
| 9 | 本地目标卡 | `providerLabel` 标题；`N 个来源域名`/`N 个 EdgeOne 站点`/`共用物理目标`/`无适用规则` 标签；来源域名/站点；所需功能、已由 TAG 满足、已由外部规则满足、待新增、清理候选（满足安全门后可清理）、清理延后原因、平台无法实施（目标记为部分实施）、冲突、DNS 解析失败 | `results[]` | 本地目标记录 |

固定细节（实测渲染确认）：

- 没有展开/折叠控件；目标卡的 5 张表总是渲染，`v-if` 只控制「清理延后原因」「无法实施」「冲突」「DNS 解析失败」这些告警块。`No Data` 来自 Naive UI 默认 `enUS` locale；`App.vue` 只配置了主题，没有 `NConfigProvider locale`。
- 唯一跳转是共享别名卡的「查看共同执行单元」按钮，点击后 `scrollIntoView` 到该物理单元卡；一个别名一次点击，没有其他跳转/抽屉/弹窗。
- 内部字符串直接暴露：`target_key` 含 NUL 分隔符（如 `ali_ecs\x00ap-guangzhou\x00sg-x`）；限额显示 `100（cvm_ingress_100）`；压缩显示 `有效规划：normal`、`no_compliant_candidate：…`；站点原因显示 `snapshot_unavailable` 等稳定码。
- EdgeOne 站点版本行显示「站点 zone-a：当前 v1，待更新 未知，数据完整」；无待更新版本时显示「未知」，与「查询失败/未查询」在视觉上没有区分。

#### 二、响应数据与层级

`DryRunResponse` 只有 4 个顶层字段：`results`、`warnings`、`preflight`、`execution_units`。三者的统计对象不同，不能混用。 [syncer.go:1050-1084](syncer/syncer.go#L1050-L1084) · [dryrun_edgeone.go:20-111](syncer/dryrun_edgeone.go#L20-L111)

| 数据 | 归属 | 说明 | 完整数据依赖 |
| --- | --- | --- | --- |
| `results[].desired` / `satisfied_by_owned` / `satisfied_by_external` / `to_add` / `cleanup_candidates` / `cleanup_deferred` / `dns_errors` / `unsupported` / `conflicts` / `coverage_ready` | 本地目标记录的本轮计划 | 规划输入来自该本地 ID 绑定的规则/站点；S0 快照来自物理资源。共享物理目标时每个本地 ID 各算一份 | 是；DNS 解析或站点快照不完整时 `desired` 可能为 0，`cleanup_candidates` 仍可能非空（按空期望集推断） |
| `results[].target_id` / `provider` / `domains` / `edgeone_sites` / `execution_target_key` / `error` | 本地目标记录 | `execution_target_key` 指向物理单元；`provider` 是 `cloud(resource)` 字符串；快照失败时 `error` 会复制到该物理单元下的每条本地记录 | 身份不需要完整数据；`error` 只在读取失败时非空 |
| `execution_units[].target_key` / `target_ids` / `provider` / `sites` / `rules_read` / `current_rule_count` / `planned_add` / `transition_peak` / `limit` / `limit_source` / `limit_exceeded` / `coverage_ready` / `data_complete` / `cleanup_candidates` / `cleanup_deletable` / `cleanup_protected` / `compression` / `error` | 物理资源（同一 `cloud_type + region + resource_id` 的本地记录合并） | 容量、清理计数、覆盖、压缩以物理资源为准；`target_key` 是内部身份，`provider` 只有云类型和资源 ID | 是；S0/DNS/站点/压缩状态任一不完整时部分字段为未知 |
| `preflight` | 整次模拟 | 双源地址重叠/完整性/历史冲突/过渡保护网段；`single_source` 表示只启用一项来源，不做全局重叠判定 | 重叠判定要求两侧都完整；不完整时可能仍携带部分样本并优先报已证明的重叠 |
| `warnings` | 整次模拟 | 运行时未就绪、无目标、无域名规则、过渡记录读取失败、地址冲突检查失败 | 否；是提示文本 |
| `execution_units[].sites[]` | 物理资源内的站点 | 站点版本、地址族、数据完整性、原因码、保护网段；同一站点可绑定多个本地别名 | 是；查询失败/不完整时版本仍可能部分回显，原因码说明缺什么 |

关键静态事实：

- 物理身份由 `config.TargetIdentity` 生成，分隔符是 NUL；`targetGroups` 按它把本地 Provider 合并为一个组，组内规则是绑定到任一边名的并集。 [target_group.go:22-82](syncer/target_group.go#L22-L82)
- 当 Lighthouse 启用了压缩且站点是合格 IPv4 站点时，`compressionBaseSites` 会把这些站点从 base 计划中移除，改由压缩行表示。因此 `results[].desired`/`to_add` 可能为 0，真正的预计变化只在 `unit.compression.rows`/`add_rows` 里。 [compression.go:150-170](syncer/compression.go#L150-L170) · 实测 fixture 08
- 没有适用规则的目标仍会生成一个 `execution_units` 骨架（`rules_read=0`、`planned_add=0`、`data_complete=true`）；页面会先渲染这张全零单元卡，再渲染「无适用规则」目标卡。 [syncer.go:1176-1193](syncer/syncer.go#L1176-L1193) · 实测 fixture 03
- `dryRunLimit` 只对 CVM 返回 `100`（来源 `cvm_ingress_100`），其他平台返回 `nil`/`unknown`；Lighthouse 的平台硬上限 100 只在压缩块里以 `hard_cap` 出现。 [dryrun_edgeone.go:367-373](syncer/dryrun_edgeone.go#L367-L373) · 实测 fixture 08

#### 三、统计口径核对与工作示例

**3.1 顶部统计的实际计算**

`DryRunResults.vue` 的 `stats` 先按 `results` 累加 `desired`、`satisfied_by_owned`、`satisfied_by_external`、`to_add`、`cleanup_candidates`、`unsupported`，并统计 `error` 非空的结果数；随后**只要 `execution_units` 非空**，就把 `toAdd` 和 `candidates` 换成单元求和。`targets` 始终是 `results.length`。 [DryRunResults.vue:87-109](webui/frontend/src/components/DryRunResults.vue#L87-L109)

因此：

- 「已配置目标」= 本地目标记录数，包含没有适用规则的记录，不是物理资源数。
- 「所需功能」= 每个本地目标 canonical 期望功能项之和；同一物理资源的多条记录会重复；压缩启用时 EdgeOne IPv4 站点被移出 base 计划，这个数还可能低于实际意图。
- 「已由 TAG 满足」「已由外部满足」= 每个本地目标的匹配项之和；同样会重复，而且没有对应的物理单元字段。
- 「待新增」「清理候选」= 物理单元求和（有单元时）；与前三项不是同一对象。清理候选包含受保护/延后候选，不等于「可删除」。
- 「无法实施」= 每个本地目标的 `unsupported` 条数之和；共享别名会重复。
- 「错误」= `results[].error` 非空的本地记录数；同一物理读取失败会计多次，且完全不计 `dns_errors`、`conflicts`、`unsupported`、`limit_exceeded`、压缩阻断。
- 顶部没有「物理资源数」「阻断数」「数据不足数」「超限数」「读取失败数」；这些只在单元卡内部以文字出现。

**3.2 工作示例（均为仓外实测响应）**

| 示例 | 响应事实 | 顶部当前显示 | 问题 |
| --- | --- | --- | --- |
| 两来源共享同一物理目标（fixture 13） | 本地 #0、#1 同资源；同一域名规则与站点绑定两者；每条本地 `desired=2`、`to_add=2`；物理单元 `planned_add=2` | 已配置目标 2、所需功能 4、待新增 2、清理候选 0 | 同一物理变化被显示两次；「所需功能 4」与「待新增 2」无法用「已满足+待新增」解释（0+0+2≠4） |
| 共享读取失败（fixture 14） | 一次快照失败复制到两条本地记录；`unit.error` 1 条 | 错误 2 | 物理失败 1 个，被显示成 2 个错误 |
| 共享别名（fixture 12） | 本地 #1 无直接绑定；单元 `planned_add=1` | 已配置目标 2、所需功能 1、待新增 1 | 顶部目标数按本地记录，无法从数字看出 2 条记录其实是一个资源；详情里要滚到别名卡和单元卡才能拼出关系 |
| 别名覆盖/清理（fixture 17） | 物理 S0 已精确覆盖 #0 的规则；单元 `coverage_ready=true`、候选 0；别名 #1 自身 `coverage_ready=false`、`cleanup_candidates=1` | 所需功能 1、已由 TAG 满足 1、清理候选 0 | 顶部用单元求和所以正确；但若按 results 求和会得到「覆盖未完整」「清理候选 1」的错误结论。别名本地结果不能直接当物理事实 |
| DNS 数据不足（fixture 05） | DNS 解析失败；`desired=0`、`cleanup_candidates=1`、`cleanup_deferred=3`、`data_complete=false` | 所需功能 0、清理候选 1、错误 0 | 「错误 0」与 DNS 失败并存；「清理候选 1」看起来像可清理，实际全部延后 |
| 预检重叠（fixture 06） | `preflight=overlap`；每条本地仍 `desired=2`、`to_add=2`、`planned_add=2` | 待新增 2 | 红色「正式同步会阻断两侧」下面紧接着「待新增 2」，没有任何「不会执行」限定 |
| CVM 容量超限（fixture 07） | 100 条入站 + 1 条新增；`transition_peak=101`、`limit=100`、`limit_exceeded=true` | 待新增 1、错误 0 | 顶部没有「超限/阻断」，只有单元卡内的黄色提示 |
| 压缩容量阻断（fixture 08） | 压缩已开启，S0=96、常态上限 96、预算 0；`planned_add=0`、`compression.add_rows=0`、`compression.peak=97`；阻断原因写「服务当前版新增 1 条超过常态预算 0 条」 | 所需功能 0、待新增 0、清理候选 0、错误 0 | 顶部全是 0，唯一说明在压缩块里；单元「预计新增 0/过渡期峰值 96」与压缩「共存峰值 97/新增 1 被阻断」互相矛盾 |
| 压缩状态未知（fixture 18） | `data_complete=false`、`planned_add=1`、`compression.peak=1`、`错误 0` | 待新增 1、错误 0 | 「数据不完整」与「预计新增 1」并存；用户无法判断这条新增是否可信 |
| 清理受保护（fixture 09） | 覆盖完整；候选 1、可删除 0、受保护 1；保护网段 `198.51.100.0/24` | 清理候选 1 | 顶部不显示「可清理 0」，也没有「过渡保护」；详情在单元/目标卡 |
| 仅 EdgeOne（fixture 10） | DNS 关闭；站点当前/待更新；`desired=2`、`owned=1`、`to_add=1` | 所需功能 2、待新增 1 | 「所需功能」表的最后一列是「来源域名」，EdgeOne 规则 `domains=[]`、`site_ids=['zone-a']`，该列为空；用户看不出为什么期望这条 |
| 关闭态假设（fixture 11） | 压缩关闭；实际计划精确新增 2；假设启用压缩新增 1、峰值 1 | 待新增 2 | 同一区块同时出现「实际计划 2 条」和「假设 1 条」，没有并列标题；假设提示在单元指标之后 |

同一批样例下五个指标的实际汇总对象：

| 指标 | 当前汇总对象 | 同一物理资源多条本地记录时 | 顶部是否展示 |
| --- | --- | --- | --- |
| 期望功能（所需功能） | 本地目标记录 | 每条记录各算一次（fixture 13：2+2=4） | 是 |
| 预计新增物理条数 | 物理单元（有单元时） | 只算一次（fixture 13：2） | 是 |
| 清理候选 | 物理单元（有单元时） | 只算一次；别名本地结果可能误报（fixture 17：单元 0、别名 1） | 是 |
| 超限（`limit_exceeded`） | 物理单元 | 只算一次 | 否，只在单元卡内以文字提示 |
| 错误（读取失败） | 本地目标记录 | 每条记录各算一次（fixture 14：2，物理失败 1） | 是（标签为「错误」） |

结论：**期望功能和错误不能按本地记录相加后与物理新增/清理/超限比较**；预计新增、清理候选、超限只能按物理单元读；顶部的「期望功能」和「错误」是本地口径，其余两项是物理口径。要在一行里同时展示，必须重新定义或注明计算对象。补充一个共享+超限的组合：同一 100 条 CVM 资源有两条本地记录时，`limit_exceeded` 仍只有一个物理单元为 true，不会变成 2；顶部当前既不显示超限，也会把一次读取失败按两条记录显示成「错误 2」。

**3.3 哪些数字不能直接相加**

1. `results[].desired` / `satisfied_by_owned` / `satisfied_by_external` / `unsupported` 不能跨本地记录相加后再与物理新增比较：共享规则/站点会重复。
2. `results[].cleanup_candidates` 不能相加：别名按自身空期望集可能产生物理上不存在的候选（fixture 17）。
3. `results[].to_add` 不能与 `execution_units[].planned_add` 相加：后者已经包含同一物理计划的并集/压缩行；两者是同一批写入的不同视图。
4. `execution_units[].cleanup_candidates` 不能与 `cleanup_deletable` 相加：后者是前者的子集；候选含受保护/延后项。
5. `compression.add_rows` 不能与 `unit.planned_add` 相加：启用压缩时 `planned_add` 已包含压缩行；关闭态假设时 `planned_add` 是实际精确计划，`add_rows` 是假设测算，二者不是同一计划。
6. `unit.transition_peak` 与 `compression.peak` 不能互相替代或相加：前者按实际拟新增动作，后者按容量判定；实测 96 vs 97、100 vs 101 都出现过。
7. `preflight.protected_cidrs` 不能与单元/站点的 `protected_cidrs` 相加：全局是去重并集，单元/站点是子集。
8. `errors` 不能由 `dns_errors + conflicts + unsupported + limit_exceeded` 推导，也不能按本地记录数当作物理失败数。
9. 压缩的 `expected_cleanup` 与清理候选 `cleanup_candidates` 不是同一概念：前者是容量借用所需的预计可回收行数，后者是当前快照的旧规则候选。

**3.4 必须注明计算对象的数字**

- 所有顶部数字：本地目标记录还是物理资源。
- 「所需功能」「已由 TAG 满足」「已由外部满足」「无法实施」：按本地目标逐条；共享时重复。
- 「待新增」「清理候选」：物理资源；与前三项不同口径。
- 「覆盖」：物理单元（且语义是「当前快照是否已覆盖全部可实施期望」，不是本次模拟是否完整）。
- 「过渡期峰值」「已知限额」：物理资源/平台；Lighthouse 未配置压缩时限额为「未知」，尽管平台硬上限已知是 100。
- 压缩的「实际占用」「同轮其他新增」「压缩新增」「共存峰值」「临时借用」「预计清理后」「额外 IPv4」：物理 Lighthouse 实例/其当前快照+计划。
- 预检与 warnings：整次模拟。

#### 四、场景证据

**4.1 方法与夹具**

- Go 侧：`/tmp/fwalizer-i11-08/i11_08_dump_test.go` 通过 `go test -overlay` 注入 `syncer` 包；使用 18 个场景生成真实 `DryRunResponse` JSON 到 `/tmp/fwalizer-i11-08/fixtures/`。18 个场景覆盖：正常新增、完整无变化、无适用规则、快照读取失败、DNS 数据不足、预检重叠、CVM 限额、压缩容量阻断、清理受保护、仅 EdgeOne、关闭态假设、共享别名、两来源共享、共享读取失败、平台不支持、EdgeOne 关闭但有绑定、别名覆盖/候选、压缩状态未知。
- 前端侧：`/tmp/fwalizer-i11-08/render.mjs` 用 `@vue/compiler-sfc` 编译真实 `DryRunResults.vue` 和 `CompressionPreview.vue`，把上述 JSON 作为 props 渲染；只把 Naive UI 组件替换为名字标记，收集文本、统计标签、表格行数和提示类型。不是浏览器，不验证布局/像素/交互。
- 既有用例：`npm run test:dryrun` 17/17；`npm test` 208/208；Go 定向 `go test ./syncer ./provider ./webui/api -run 'TestDryRun|TestStep12|TestBuild9S3|TestPlanTarget' -count=1` 在 syncer/provider 通过（webui/api 该正则无匹配用例，输出 `[no tests to run]`，不能算 API 用例通过）。

**4.2 场景与现有页面表现**

| 场景（fixture） | 关键响应数字 | 当前页面首先呈现 / 需要滚到 | 易混淆点 |
| --- | --- | --- | --- |
| 正常有变化（01） | `desired=1`、`owned=0`、`to_add=1`、候选 1、可删 0、延后 1；单元新增 1、峰值 2、数据完整、覆盖 false | 预检 info → 统计（待新增 1、清理候选 1、错误 0）→ 单元卡 → 目标卡 5 张表 | 「清理候选 1」与「可删除 0」分处两行；延后原因在目标卡最后；「覆盖未完整」看起来像故障 |
| 数据完整且无预计变化（02） | `desired=1`、`owned=1`、新增 0、候选 0、覆盖 true | 统计全 0/1 → 单元卡 → 目标卡（所需功能 1 行、已满足 1 行、其余 3 张空表） | 没有「无变更」结论；3 张 `No Data` 表；用户要从 0 推断 |
| 无适用规则（03） | results/units 各 1；规则不指向该目标；单元全 0、`coverage_ready=false`、`data_complete=true` | 统计全 0 → 全零单元卡（「覆盖：未完整」）→ 目标卡「无适用规则」+ info | 全零单元卡没有意义却占据一屏；「覆盖未完整」对没有期望的目标是误导 |
| 云快照读取失败（04） | `results[].error`、`unit.error`、`data_complete=false`、`rules_read=0` | 统计错误 1 → 单元卡（「已读规则 0」「当前规则 未知」「过渡期峰值 未知」「快照错误」）→ 目标卡 5 张空表 + 红色错误 | 「已读规则 0」看起来像资源有 0 条规则，而不是读取失败；5 张空表仍渲染 |
| DNS 数据不足（05） | DNS 错误；`desired=0`、候选 1、延后 3、`data_complete=false` | 统计（清理候选 1、错误 0）→ 单元卡（数据不完整）→ 目标卡最后才出现 DNS 解析失败 | 错误 0 隐藏 DNS 失败；清理候选 1 与「全部延后」并列；原因在页面最下方 |
| 预检重叠（06） | `preflight=overlap`；`desired=2`、`to_add=2`、单元新增 2；目标卡仍有 2 行待新增 | 红色预检提示 → 统计（待新增 2、错误 0）→ 单元卡（预计新增 2）→ 目标卡 2 行待新增表 | 阻断与「待新增 2」相邻，没有「计划不会执行」；用户可能以为会写入 |
| CVM 容量超限（07） | 100+1、峰值 101、`limit=100`、`limit_exceeded=true` | 统计（待新增 1、错误 0）→ 单元卡（已知限额 100（cvm_ingress_100）、黄色超限提示） | 顶部无超限；限额来源是内部代码；提示写「可能被平台拒绝」而不是「不会执行」 |
| 压缩容量阻断（08） | S0=96、压缩开启、预算 0、`planned_add=0`、`compression.peak=97`、阻断 2 条 | 统计全 0 → 单元卡（预计新增 0、峰值 96）→ 压缩块（「证据不足或存在阻断」、实际占用 96、共存峰值 97、阻断「新增 1 条超过预算 0 条」） | 顶部全 0；单元峰值 96 vs 压缩峰值 97；「预计新增 0」与「新增 1 被阻断」矛盾 |
| 清理受保护（09） | 覆盖 true、候选 1、可删 0、受保护 1、保护网段 | 统计（清理候选 1）→ 单元卡（可删除 0、受过渡保护 1）→ 目标卡（清理延后 1 行 + 长原因） | 顶部不显示「可清理 0」；保护网段在预检/单元/站点各出现一次；原因含英文规则描述 |
| 仅 EdgeOne（10） | DNS 关闭；`desired=2`、`owned=1`、`to_add=1`；站点当前 v1 | 统计（待新增 1）→ 单元卡（站点行）→ 目标卡（所需功能 2 行、TAG 满足 1 行、待新增 1 行） | 「来源域名」列对 EdgeOne 规则为空；用户无法从表里看出站点来源 |
| 关闭态假设（11） | 压缩关闭；实际精确新增 2；假设压缩新增 1、峰值 1 | 统计（待新增 2）→ 单元卡 → 压缩块（假设提示、「有效规划：normal」、压缩新增 1/峰值 1、CIDR 表） | 实际计划与假设计划同块出现；假设提示在指标之后；`normal` 是内部模式 |
| 共享别名（12） | 2 条本地记录、1 个单元；单元新增 1；别名无规则/站点 | 统计（目标 2、所需功能 1、待新增 1）→ 单元卡 → 绑定目标卡 → 别名卡「共用物理目标」+ 跳转 | 两张目标卡同名同资源标签；别名卡提示与错误无关；「查看共同执行单元」是唯一跳转 |
| 两来源共享（13） | 每条本地 `desired=2`、`to_add=2`；单元新增 2 | 统计（所需功能 4、待新增 2）→ 单元卡 → 两张目标卡各 2 行所需功能/待新增 | 同一物理变化显示两遍；4 与 2 的关系无法解释；共有 10 张表 |
| 共享读取失败（14） | 两条本地 error；1 个单元 error | 统计（错误 2）→ 单元卡（读取失败）→ 绑定卡（错误）→ 别名卡（共用物理目标） | 物理失败 1 个显示成 2 个；别名卡不显示错误，只显示共用 |
| 平台不支持（15） | `desired=1`、`unsupported=1`、`to_add=0`、候选 1、延后 2、覆盖 false | 统计（无法实施 1、清理候选 1）→ 单元卡 → 目标卡（延后 2、平台无法实施 1）→ 「目标记为部分实施」 | 模拟阶段说「部分实施」，暗示已执行；原因含 `ipv6 … TCP/443` 内部描述 |
| EdgeOne 关闭但有绑定（16） | 站点已配置，但 `edgeone_sites=[]`、`sites=[]`、无 warning、`preflight=single_source` | 与「无适用规则」（03）的页面大纲相同：全零单元卡 + 「无适用规则」+「正式同步将跳过此目标」 | 与真的没有站点无法区分；「正式同步将跳过」与「站点已绑定」事实冲突（I11-01 已裁决要改） |
| 别名覆盖/候选（17） | 单元覆盖 true、候选 0；别名本地覆盖 false、候选 1 | 统计（清理候选 0，因为用了单元）→ 绑定卡正常 → 别名卡共用 | 若未来误用 results 求和，会显示错误的覆盖/候选；API 字段本身已埋下歧义 |
| 压缩状态未知（18） | `data_complete=false`、`planned_add=1`、压缩峰值 1、错误 0 | 统计（待新增 1、错误 0）→ 单元卡（当前规则未知、数据不完整）→ 压缩块（「证据不足或存在阻断」、压缩新增 1、峰值 1） | 「预计新增 1」与「数据不完整/不能视为可执行计划」并存；错误 0 |

**4.3 首屏、展开与跳转**

- 首屏（不滚动）通常是：请求说明 + warnings（若有）+ 全局预检提示 + 统计条的前几项。统计条 8 项在窄屏会换行；执行单元卡从统计条之后开始。
- 没有任何展开/折叠；目标卡的 5 张表、压缩的全部范围、CIDR 表都直接渲染。空表也会显示表头和 `No Data`。
- 找到「问题原因」的层级：统计（第 1 层）→ 执行单元卡（第 2 层）→ 目标卡（第 3 层）。例如 01 的「清理延后」在目标卡末段，04 的读取错误在目标卡开头但 5 张空表在其后，05 的 DNS 失败在目标卡最后，09 的保护原因在目标卡最后。
- 唯一跳转是别名卡的「查看共同执行单元」，1 次点击滚动到单元卡；没有跨页面跳转。共享目标在 12/13/14 中分别产生 2、2、2 张本地目标卡。
- 渲染规模（文本节点与表格数，仓外实测）：01 约 800 字符/5 表（2 张空）；02 约 755 字符/5 表（3 张空）；04 约 805 字符/5 表（5 张空）；05 约 959 字符/5 表（4 张空）；08 约 1,329 字符/5 张目标空表（压缩块只有阻断、没有行表）；13 约 1,111 字符/10 表（6 张空）。这些是模拟节点规模，不是浏览器像素高度。
- 同一「无适用规则」与「EdgeOne 关闭但有绑定」的页面文本完全相同（03/16 对照），说明只改文案无法区分「未模拟」和「没有配置」。

**4.4 既有用例现状**

- `tests/dryrun-state.test.mjs` 17 项通过，其中断言了「无适用规则保留跳过卡片」「HTTP 200 的目标错误/DNS/限制/冲突独立展示」「待新增统计」等当前行为；任何结构/文案改动都要同步调整。
- `tests/step14-ui.test.mjs` 断言「已读规则 2」「已知限额 未知」「受过渡保护 1」「共用物理目标」「查看共同执行单元」，并按物理目标统计新增/清理（`planned_add=1`、候选 1）。
- `tests/build9-step6.test.mjs` 断言「有效规划」「TCP / 443.*192.0.2.4」「过渡期峰值 未知」，其压缩 fixture 使用 `mode:'lossless'`（不是后端真实模式），改文案/折叠时必须同步。
- `tests/process/testdata/step7/browser.mjs` 等待「有效规划」文本（I11-05 记录已指出），I11-05 方案 B 落地时该行不再出现，必须同步改等待文本。
- `tests/build9-step6.test.mjs`/`dryrun-state.test.mjs` 使用组件桩，只数 `NDataTable` 节点和 `data` 行数，不检查表头或 `No Data`；I11-07 的仓外真实 Naive UI SSR 已证明空表会渲染 `No Data`，B 的验收需要真实 SSR 或表头断言，不能只依赖现有桩。
- 这些用例固定了当前首选结构；B 方案会重写其中大部分断言，不能把它们当作「只改文案」的回归。

#### 五、文案对照表

下表「依赖完整数据」指该词/数字是否只有在 DNS、站点快照、S0 等证据完整时才可信。★ 为用户点名要求处理的词。

| 现用词 | 原义与统计对象 | 展示层级 | 依赖完整数据 | 建议用词/文案 | 实现依赖 |
| --- | --- | --- | --- | --- | --- |
| ★所需功能 | canonical 期望功能项（地址族+CIDR+协议+端口+动作）的集合；按本地目标统计，不是「新增条数」 | 顶部统计 + 目标表标题 | 是；数据不足时可能为 0 | 目标详情：「需要放行的规则（按地址/端口拆分）」；顶部不展示该本地求和，或注明「按本地目标合计」 | 纯前端；物理口径需要 API 增补 |
| ★执行单元 | 同一物理资源（云类型+地域+资源 ID）的唯一写入单元；组内规则/站点为别名并集 | 单元卡标题 + 统计 | 身份不需要；容量/覆盖需要 | 「云资源（本次写入对象）」/「资源」；标题用中文云产品名+地域+资源 ID | 纯前端；可读名称可用 `/api/targets` 关联 |
| ★物理目标 | `cloud_type + NUL + region + NUL + resource_id` 的内部身份字符串 | 单元卡正文 | 身份不需要 | 不展示内部键；显示「腾讯云 CVM · ap-guangzhou · sg-db」；技术标识只在调试信息 | 纯前端（关联目标列表）；或新增 unit 身份字段 |
| ★过渡期峰值 | 当前物理规则数 + 本轮拟新增动作数（写入时可能同时存在旧/新规则）；不是最终占用，也不是压缩峰值 | 单元指标 | 是；S0/新增不完整时「未知」 | 「新增后预计占用 N 条」；同时给上限；压缩场景分「精确规则峰值」与「压缩后峰值」，不要只留一个 | 纯前端可并列；统一单值需要 API |
| ★清理候选 | owned TAG 中所有功能 key 都不在完整期望集里的旧规则；单元计数还含压缩候选；只是候选，含过渡保护/定位不明/清理门未开 | 顶部统计 + 单元计数 + 目标表 | 是；S0 读取失败时不能显示 0 | 「可能清理的旧规则」；子计数「现在可清理 X / 过渡期保留 Y / 等其他原因 Z」；「现在可清理」只来自 `cleanup_deletable` | 纯前端计数可用；原因汇总建议 API |
| ★覆盖完整 | `coverage_ready`：当前快照已精确覆盖全部可实施期望（并满足压缩风险/站点完整性条件）；有新增时通常为 false；期望为空时也为 false | 单元指标 | 是 | 「云端现状已覆盖全部需要」；加一句「有新增时通常显示未覆盖，这是正常的」；不要用裸「覆盖」 | 纯前端 |
| ★部分实施 | 正式同步的 `RoundOutcome=partial`（有平台不支持的期望）；Dry Run 未执行任何动作 | 目标问题标题 | 是；需要完整期望才能判断「全部支持」 | 「平台不支持这些规则，正式同步不会创建」；如必须提结果，写「正式同步会记为部分实施」 | 纯前端；物理计数需汇总 |
| ★来源预检文案 | 整次模拟的双源地址重叠/完整性判定；`single_source` 表示只启用一项来源，不做重叠判定 | 全局提示 | 是；两侧完整才能判定 clear/overlap；不完整时已证明的重叠仍优先 | 见下方 5.1 的逐状态文案 | 纯前端 |
| 已由 TAG 满足 | 当前快照中由本工具 TAG 精确满足的期望项；不是本次执行结果 | 目标表标题 | 是 | 「云端已有本工具添加的规则」 | 纯前端；物理计数需 API |
| 已由外部满足 | 当前快照中非本工具 TAG 的精确等价规则；只读 | 目标表标题 | 是 | 「云端已有其他规则（只读，不改动）」 | 纯前端 |
| 无法实施 | 平台能力不支持（IPv6/ICMPv6/DROP 等）的期望项数 | 顶部统计 + 目标问题 | 是 | 「平台不支持」；数量按规则条数或资源数时注明 | 纯前端；物理去重需 API |
| 实例策略压缩 | Lighthouse 的规则压缩功能与容量规划 | 单元区块标题 | 是 | 「规则压缩（仅腾讯云 Lighthouse）」；正常状态保持安静（I11-05 方案 B） | 纯前端；与 I11-05 协调 |
| 有效规划：normal | `mode` 表示容量判定未触发借用/仅清理/阻断；包括零新增、无合格站点 | 压缩结论行 | 是 | 删除该行；按 I11-05 只在借用/仅清理/阻断/数据不足/假设时提示；不显示 `normal`/`borrow`/`cleanup_only`/`disabled`/`unknown`/`S1/S2` | 纯前端；I11-05 已裁决 |
| 临时借用/常态上限/预留 | 容量规划的内部预算：常态上限=100−预留；借用=峰值超过常态上限但清理后可回 | 压缩指标 | 是 | 「临时使用预留名额」「常态上限」「预留名额」；数字后加单位「条」 | 纯前端 |
| 预计清理（压缩） | 为借用准入而预计可安全回收的旧行数；不是普通清理候选 | 压缩指标 | 是 | 「预计可回收的旧规则」；与「可能清理」分开 | 纯前端 |
| 残留候选 | 关闭/收窄后可能残留在云端的压缩行数 | 压缩指标 | 是 | 「可能残留的旧规则」；说明关闭开关不等于已撤销 | 纯前端 |
| 数据不完整原因码 | `snapshot_unavailable`、`snapshot_incomplete`、`address_family_missing`、`transition_unavailable` 等 | 站点行 | 是 | 「云端查询失败」「网段不完整」「缺少地址族」「过渡记录不可读」；未知码保留原文并标「内部原因」 | 纯前端映射 |
| 快照错误 | 云规则读取失败的单元级固定文案；具体错误在 `results[].error` | 单元卡 | 是 | 「读取云端规则失败」；同时显示「规则数未知」，不要显示「已读规则 0」 | 纯前端 |
| 共用物理目标 / 查看共同执行单元 | 目标记录没有直接绑定，与同物理资源的其他记录共用写入单元 | 资源卡 | 身份不需要 | 「此目标记录未直接绑定，与 #3 共用这个云资源」；入口「查看该资源的预计变更」 | 纯前端；按 I11-09 裁决 A 显示「目标记录 #N」 |
| 已配置目标 | `results.length`，本地目标记录数（含无适用规则） | 顶部统计 | 否 | 「本地目标记录」；与「云资源」分开展示 | 纯前端 |
| 覆盖（EdgeOne 页） | EdgeOne 页「覆盖 x/y」是最近一轮站点的逐目标覆盖证明，不是 Dry Run 的 `coverage_ready` | EdgeOne 页/仪表盘 | 是 | 两处必须区分为「最近一轮站点覆盖」与「云端现状已覆盖全部需要」；不要共用裸「覆盖」 | 纯前端；I11-02 已裁决逐目标展示 |

**5.1 全局预检文案建议**

| 状态 | 现有文案 | 建议文案 | 备注 |
| --- | --- | --- | --- |
| clear | 「全局预检完整，未发现地址重叠；以下仍只是预览，不会写入云端」 | 「地址检查通过：DNS 与 EdgeOne 没有重叠。下面的结果只是预计，不会写入云端。」 | 需要两侧完整 |
| overlap | 「全局地址重叠，正式同步会阻断两侧：{dns_name} {addr} 落入 {prefix}（{zone}）」 | 「地址重叠：{dns_name} 的 {addr} 落在 {zone} 的 {prefix} 内。正式同步会停止两侧；下面的计划不会执行。」 | 资源行也要标「受全局阻断」 |
| data_unavailable 两侧 | 「数据不足：DNS 与 EdgeOne 两侧输入均不完整，正式同步会阻断两侧」 | 「输入不完整：DNS 和 EdgeOne 都无法判断。正式同步会停止两侧；下面的数字不能当作无变更。」 | 不要显示绿色的 0 |
| data_unavailable 单侧 | 「数据不足：{X} 侧输入不完整；完整侧按自身安全门继续（单侧继续）」 | 「输入不完整：{X} 这一侧无法判断，正式同步只继续 {Y} 侧；{X} 的计划仅供参考。」 | 明确哪一侧 |
| single_source | 「仅单项来源启用，当前不做全局重叠判定」 | 「只启用了 {DNS 或 EdgeOne}，本次不检查两侧地址是否重叠。」 | 说明未检查，不是通过 |
| 历史冲突 | 「保留历史地址冲突记录；当前按已启用来源运行，重新双开后复查」 | 「存在历史地址重叠记录；两侧重新启用并检查通过前不会恢复。」 | 与正式状态一致 |
| 检查失败 | 「全局预检未能完成；正式同步会阻断两侧」+ 错误原文 | 「地址检查没有完成：{安全错误}。正式同步会停止两侧。」 | 不把内部错误原文直接铺开 |

#### 六、结构方案与文字线框

**6.1 同一组样例 S**

为比较三种结构，使用同一组包含正常、阻断、共享目标的样例（下列数字是设定值，不是某次真实云响应）：

| 资源 | 目标记录 | 现状 | 本次预计 | 问题 |
| --- | --- | --- | --- | --- |
| `阿里云 ECS · ap-guangzhou · sg-web` | #1 | 4 条；期望 2 项（1 项已满足、1 项需新增）；旧规则候选 2（1 条过渡保护、1 条待覆盖确认） | 新增 1 条；写入峰值 5；可清理 0 | 无阻断；「可能清理 2、现在可清理 0」 |
| `腾讯云 CVM · ap-guangzhou · sg-db` | #2 | 100 条入站；上限 100 | 新增 1 条；峰值 101 | 容量阻断：101>100，本次不会执行新增 |
| `腾讯云 Lighthouse · ap-guangzhou · lh-img` | #3、#4 | 期望 2 项（DNS 1、EdgeOne 1）；#4 无直接绑定 | 新增 2 条；峰值 2 | 无阻断；共享资源 |
| `阿里云 SWAS · cn-hangzhou · swas-x` | #5 | 没有适用的域名规则或站点 | 0 | 未参与 |

全局预检 clear、无 warnings、无压缩。按当前代码，顶部会显示：已配置目标 5、所需功能 5、已由 TAG 满足 1、已由外部满足 0、待新增 4、清理候选 2、无法实施 0、错误 0；物理资源实际 4 个，其中 1 个被容量阻断。这个样例正好暴露「待新增 4」包含 1 条不会执行的写入。

**6.2 方案 A：保留现有结构，只重写用词（基线）**

```text
模拟测试
[说明] 按当前配置计算预计变更，不会修改云端
[执行模拟测试]  最近请求结束 13:40:01

[全局预检] 地址检查通过：DNS 与 EdgeOne 没有重叠。下面的结果只是预计，不会写入云端。
[统计 8 项] 已配置目标 5 | 所需功能 5 | 已由 TAG 满足 1 | 已由外部满足 0 |
            待新增 4 | 清理候选 2 | 无法实施 0 | 错误 0

[执行单元卡 1] 执行单元 阿里云 ECS · ap-guangzhou · sg-web
  物理目标 {内部键}；关联本地目标 #1
  已读规则 4；当前规则 4；预计新增 1；过渡期峰值 5；已知限额 未知
  覆盖：未完整；数据：完整；清理候选 2，可删除 0，受过渡保护 1
[执行单元卡 2] 腾讯云 CVM · ap-guangzhou · sg-db
  已读规则 100；当前规则 100；预计新增 1；过渡期峰值 101；已知限额 100（cvm_ingress_100）
  [警告] 过渡期峰值 101 超过已知限额 100，正式同步可能被平台拒绝
[执行单元卡 3] 腾讯云 Lighthouse · ap-guangzhou · lh-img
  关联本地目标 #3、#4；预计新增 2；过渡期峰值 2
[执行单元卡 4] 阿里云 SWAS · cn-hangzhou · swas-x
  已读规则 0；当前规则 0；预计新增 0；过渡期峰值 0；覆盖：未完整

[目标卡 #1] 阿里云 ECS | 1 个来源域名 | sg-web
  来源域名：home.example
  所需功能（1 行） | 已由 TAG 规则满足（1 行） | 已由外部满足（空表 No Data） |
  待新增（1 行） | 清理候选（2 行） | 清理延后原因（2 条）
[目标卡 #2] 腾讯云 CVM | 1 个来源域名 | sg-db
  … 5 张表（待新增 1 行） …
[目标卡 #3] 腾讯云 Lighthouse | 1 个来源域名、1 个 EdgeOne 站点 | lh-img
  … 5 张表（所需功能 2 行、待新增 2 行） …
[目标卡 #4] 腾讯云 Lighthouse | 共用物理目标 | lh-img
  此本地目标没有直接绑定，与其他本地目标共用物理目标 {内部键} [查看共同执行单元]
[目标卡 #5] 阿里云 SWAS | 无适用规则 | swas-x
  当前没有适用于此目标的域名规则或 EdgeOne 站点；正式同步将跳过此目标
```

A 的问题：首屏 8 个数字混用口径（本地 5/5/1 与物理 4/2），「待新增 4」没有区分可执行/受阻；阻断藏在第 2 张执行单元卡；同一物理变化的执行单元卡与两张目标卡重复，目标卡 #4 还要跳转；用户仍需线性滚动到第 3 层看原因；5 张空表与 `No Data` 仍在。优点是改动最小、风险最低、现有测试基本可保留。

**6.3 方案 B：按云资源列结果，行内展开明细（用户裁决）**

```text
模拟测试
[说明] 按当前配置计算预计变更，不会修改云端

[地址检查] 通过：DNS 与 EdgeOne 没有重叠。下面只是预计，不会写入云端。

[关键数字]
  云资源 4（将变更 2 / 阻断 1 / 未参与 1）
  预计新增 4（可执行 3 / 受阻 1）
  可能清理 2（现在可清理 0）
  数据不足 0 | 平台不支持 0 | 读取失败 0

按云资源（4）
┌ 阻断 ─ 腾讯云 CVM · ap-guangzhou · sg-db    目标记录 #2
│ 预计新增 1 条：101 条 > 上限 100，本次不会执行
│ [原因已展开] 现有 100 条 + 新增 1 条；上限 100（CVM 入站）；平台会拒绝整批新增
│ [规则明细] 待新增 1 行；无清理候选
├ 将变更 ─ 阿里云 ECS · ap-guangzhou · sg-web    目标记录 #1
│ 预计新增 1 条；可能清理 2 条（现在可清理 0）
│ [展开明细] 目标记录 #1：home.example；需要 2 项、已有 1 项、新增 1 项
│            可能清理：过渡保护 1、待覆盖确认 1；[规则明细]
├ 将变更 ─ 腾讯云 Lighthouse · ap-guangzhou · lh-img    目标记录 #3、#4
│ 预计新增 2 条；#4 未直接绑定，共用这个资源
│ [展开明细] #3：home.example + EdgeOne zone-a；#4：共用，无直接绑定
└ 未参与 ─ 阿里云 SWAS · cn-hangzhou · swas-x    目标记录 #5
  没有适用的域名规则或 EdgeOne 站点，本次不会处理
```

B 的首屏直接回答「每个资源会变什么、哪里有问题」；6 个数字给出总量；阻断/数据不足资源默认展开，正常资源折叠。代价是没有 C 那样一句完整结论，用户需要扫 4 个资源行才能形成全局判断；共享资源只出现一次，但目标记录的来源需要在展开区查看。

**6.4 方案 C：先全局结论，再按云资源看结果与原因（研究推荐，未被选择）**

```text
模拟测试
[全局结论] ⚠ 本次预计新增 4 条（可执行 3、受阻 1），涉及 2 个资源；1 个资源容量不足，本次不会执行；
          2 条旧规则可能清理，但现在 0 条可自动删除；1 个目标未参与。模拟不会写入云端。
[关键数字] 云资源 4（将变更 2 / 阻断 1 / 未参与 1）| 预计新增 4（可执行 3 / 受阻 1）|
          可能清理 2（现在可清理 0）| 数据不足 0 | 平台不支持 0 | 读取失败 0
[需要注意]
  • 腾讯云 CVM · sg-db：预计 101 条 > 上限 100，新增不会执行
  • 阿里云 ECS · sg-web：2 条旧规则可能清理，需等覆盖确认/过渡结束
按云资源（4）…
```

C 的首屏用一句话回答四个问题（会变什么、多少、哪里阻断、哪些清理受限制），资源列表退居第二层。缺点是必须新增一个「全局结论」视图模型，且结论要覆盖阻断/数据不足/未参与/无变更多种组合；任何聚合错误都会直接变成首屏错误。研究推荐 C 的原因是它最符合「先看懂全局、再查资源」；用户选择 B 的原因是希望第一层就是可操作的主机/安全组列表，而不是先读一段总结。

**6.5 用户裁决**

2026-12-08 用户在本轮提问中选择：

1. **首屏结构：B. 直接按云资源列结果，行内展开明细**。不采用 C 的全局结论先行，也不保留 A 的现有顺序。
2. **关键数字：物理资源口径的 6 个数字**：云资源（将变更/阻断/未参与/无变更；无变更非零时显示，总额始终包含它）、预计新增（可执行/受阻/未知）、可能清理（现在可清理）、数据不足、平台不支持、读取失败。
3. **默认展开：只默认展开阻断/数据不足等有问题的资源；正常资源默认折叠；共享的目标记录并入所属资源卡，不单独占卡片。**

研究推荐 C、用户选择 B，差异和代价保留在 §6.4、§6.5；本记录按 B 写落地建议，不把 C 写成已裁决。B 的首屏仍需保留全局预检提示；6 个数字承担了 C 的部分「全局结论」职责。

提问方式：本轮把「首屏先展示什么」作为首要问题，用同一组样例 S 给出 A/B/C 的首屏差异和推荐理由（推荐 C：先全局结论；用户选择 B：先按云资源列表）；第二问确认「6 个数字 + 问题资源默认展开」。两问均有答复，无「跳过记为待裁决」的项；未被问到的 API 聚合、Issue7 合同差异、I11-06/I11-01 实施授权等列入 §13 待裁决。

#### 七、建议结构（按用户裁决 B）

以下结构沿用 2026-12-08 的线框。首版统计、资源状态和实施范围按 [2026-12-09 定稿](#i11-08-open-decisions)。

**7.1 首屏顺序**

1. 页面标题「模拟测试」和说明「计算预计变更，不会修改云端」。实际 EdgeOne 开关和本次模拟口径按 I11-01 标注。
2. 全局 warnings（后端原文，未知提示兜底）与全局预检提示（地址重叠/数据不足/单源/历史冲突/检查失败），始终可见；这是唯一的全局阻断提示。
3. 6 个物理口径数字条（见 §7.3）。
4. 「按云资源（N）」列表：按严重度排序（读取失败 → 数据不足 → 阻断 → 将变更 → 无变更 → 未参与），同严重度按云产品/地域/资源 ID 稳定排序。
5. 每个资源卡：标题 + 目标记录编号 + 一句话结果；有问题的默认展开，正常默认折叠。
6. 页面底部固定说明：「本次模拟不会写入云端；实际执行结果见日志/仪表盘。」

**7.2 资源卡内容**

标题按 I11-09 展示「云产品 · 地域 · 资源 ID」，右侧显示「目标记录 #1」或「目标记录 #3、#4」。优先按 `target_ids` 关联 `GET /api/targets`。关联失败时，从 `target_key` 取可读字段；仍无法识别时显示可读的 `provider` 和目标记录编号。

一句话结果（始终可见）：

- 将变更：「预计新增 N 条；可能清理 M 条（现在可清理 K 条）」
- 阻断：「容量不足：预计 P 条 > 上限 L 条，本次不会执行」/「受全局地址重叠阻断，计划不会执行」
- 数据不足：「云端规则读取不完整，无法判断是否会变更」/「DNS 解析不完整」
- 读取失败：「读取云端规则失败」
- 无变更：「现有规则已满足，没有预计变更」。只在参与资源的快照、来源和覆盖证据完整、没有受阻或平台不支持的规划，且新增和候选均确认为零时使用。以资源级覆盖为准，目标记录的 I11-07 空态仍按各自明细判断。证据未满足时保留具体状态与原因。
- 清理暂缓：「有 N 条清理候选，当前可清理 0 条」并说明过渡保护、覆盖确认或定位等已知原因。没有预计新增、候选非空且当前可清理为零时单列，默认展开原因。
- 未参与：「没有适用的域名规则或 EdgeOne 站点，本次不会处理」

展开区（按顺序）：

1. **目标记录**：#1（已绑定：home.example）、#3（已绑定：home.example + EdgeOne zone-a）、#4（未直接绑定，共用本资源）。每个目标记录保留来源域名/站点和它自己的计划；不把别名的本地结果当作物理事实。按 I11-09 裁决 A，用「目标记录 #N」显示本地自增 ID，同时保留云产品·地域·资源 ID。
2. **预计新增**：优先显示物理去重后的行；若前端无法可靠去重（端口线格式差异），按目标记录分组显示，并注明「同一物理行只写入一次」。压缩启用时显示压缩行数；关闭态假设另起「假设开启压缩（试算）」。
3. **可能清理**：显示候选、现在可清理、过渡保护和其他延后。原因用中文，未知 code 可标「内部原因」。「现在可清理」只计有完整证据且未受阻的 `cleanup_deletable`，受阻时保留规划候选及原因。
4. **容量与压缩**：显示现有条数、新增条数、预计占用、上限及超限状态。复用 I11-05 状态映射和 I11-04 范围折叠。按 I11-06 迁移顺序使用旧的默认收起行表或 EdgeOne 页入口。
5. **数据与覆盖**：读取是否完整及原因；「云端现状已覆盖全部需要」及解释（有新增时通常为否）；站点版本/地址族/原因的中文映射。
6. **平台不支持**：条数 + 原因；明确「本次不会创建」。
7. **规则明细**：需要放行的规则、云端已有、可能清理、冲突/DNS 失败；空内容用一行「无数据（原因）」/「无需新增（仅在证据满足时）」/「未计划」，不渲染表头和 `No Data`（I11-07）。

**7.3 6 个数字的取数与边界**

云资源、数据不足和读取失败以「个资源」计，预计新增、可能清理和平台不支持以「条规则」计。云资源总数可展开互斥子项，包含「清理暂缓」。数据不足和读取失败各有一个首屏数字，直接取相应子项，同一资源只计入云资源总数一次。

| 数字 | 取数 | 边界 |
| --- | --- | --- |
| 云资源 | 以 `execution_units` 分类。有清理候选但无预计新增且当前可清理为零的资源可归「清理暂缓」；有充分覆盖证据且没有候选的资源才可归「无变更」 | 包含全零骨架单元，每个资源恰归一类，子项之和等于总数 |
| 预计新增（可执行/受阻/未知） | 可执行只计数据、来源准入和规划均能证实的新增；整批受阻且有确切规划数量时单计受阻；缺少证据的部分显示未知 | 同一资源可以同时有已知可执行和数量未知的受阻部分。压缩阻断时 `planned_add=0` 不能证明受阻数量为零 |
| 可能清理（现在可清理） | 汇总候选；「现在可清理」只汇总未受阻且证据完整的资源的 `cleanup_deletable` | 候选含受保护、延后；阻断时保留规划候选并标「仅供参考」；读取失败显示「未知」，数据不足标「证据不足」 |
| 数据不足 | 无读取错误的参与资源中，`data_complete=false` 或主计划的压缩状态无法评估的资源数 | 与「读取失败」互斥。独立的压缩试算不足只提示试算状态 |
| 平台不支持 | 使用首版 API 提供的资源级去重数量 | 已知数量与未能评估的资源均需标明，缺字段时显示未知 |
| 读取失败 | 云资源分类中「读取失败」的资源数，以 `unit.error` 判定 | 同一次物理失败只计 1 |

资源主状态先判断读取失败、未参与、数据不足，再判断整批阻断或部分受限、预计有变更、清理暂缓、无变更。完整读取但尚无足够证据宣布无变更时，保留「未确认」和具体原因。全局阻断只标记参与且受影响的资源。平台不支持是独立的规则数，可以与资源主状态同时显示；资源主状态、资源总数与规则条数分别计算。

**7.4 全局阻断与四类结果的区分**

- **全局阻断**：预检重叠或检查失败时保留顶部红色提示。仅对参与规划且受影响的资源显示阻断说明，按 §7.3 保留其主状态。已知的预计新增和清理候选继续显示并标「受阻，仅供参考」，从可执行、现在可清理的统计中排除。未参与的资源仍归未参与。单侧数据不足时沿用 I11-01 的来源提示，说明完整来源仍按自身安全门评估。
- **预计变更**：在证据支持的范围内使用「预计可新增」或「可能清理」。资源受部分限制时，同时显示限制和已知规划。
- **受条件限制的清理**：只显示「可能清理」，并给出「现在可清理 0」及原因（过渡保护/待覆盖确认/定位不明）；不把候选表写成删除清单。
- **证据不足**：读取失败或数据不足时，无法确定的数字显示「未知」，已有的规划数字标「仅供参考」。默认展开原因，空规则表沿用 I11-07 的单行提示。
- **实际已经执行的结果**：本页没有；固定说明「模拟不写入云端；实际结果见日志/仪表盘」。禁止使用「已添加」「已删除」「已清理」「目标已部分实施」等完成时表述。

**7.5 交互规则**

- 默认展开读取失败、数据不足、阻断、部分受限、清理暂缓或存在平台不支持等问题的原因。正常资源与未参与资源默认折叠，规则表按需打开，资源卡均可手动展开或收起。
- 资源卡内不再嵌套「本地目标卡」的 5 张全量表；用「目标记录」列表 + 一个「查看规则明细」的按需区域承载。
- 空内容：一个区块一行状态「无数据（原因）」/「无需新增（仅在证据满足时）」/「未计划」；不渲染空表（I11-07）。
- 共享别名：不单独占卡片；在所属资源卡的「目标记录」里列出；不再需要「查看共同执行单元」跳转。
- 压缩：复用 I11-05 的状态提示和 I11-04 的范围折叠，每个压缩摘要一个范围入口。I11-06 已迁移 CIDR 行表，模拟页保留摘要、范围入口和 EdgeOne 页链接。
- 技术字符串：不显示 `target_key`、`limit_source`、`mode`、`blocker.Code`、`site.reasons` 原始码；必须显示时加「内部原因」标签。数字用中文单位「条/项」。

**7.6 合同差异**

2026-12-09 用户确认以「一台实例或一个安全组一张卡」替换 Issue7 §7.5 的首层「每目标一个卡片」。API 的 `results` 仍每目标一项。AGENTS 要求的 `desired`、`satisfied_by_owned`、`satisfied_by_external`、`to_add`、`cleanup_candidates`、`cleanup_deferred`、`dns_errors`、`unsupported`、`conflicts`、`coverage_ready` 在各目标记录明细中仍可逐项查看。没有直接适用来源的记录注明「无直接绑定」或「未参与」，与所属云资源的整体状态分别显示。

#### 八、仅现有响应可做与需改 API/统计来源

本节是 2026-12-08 的字段盘点与备选项。最终采用的两项增补、未知值口径及实施步骤见 §10 与 [2026-12-09 定稿](#i11-08-open-decisions)。

**8.1 仅前端即可（不改 API/schema/Go）**

- 全部用词替换、标题层级、资源分组、严重度排序、默认展开/折叠、空态、中文原因映射、技术字符串隐藏。
- 物理资源的 `planned_add`、`cleanup_candidates`、`cleanup_deletable`、`cleanup_protected`、`limit`、`limit_exceeded`、`coverage_ready`、`data_complete`、`error`、`compression` 全部已在 `execution_units` 中。
- 本地记录明细、来源域名/站点、每本地目标的计划、`cleanup_deferred`/`dns_errors`/`unsupported`/`conflicts` 已在 `results` 中。
- 云资源标识可用现有 `GET /api/targets` 关联，读取失败按 §7.2 的顺序回退。该请求为页面级只读查询。
- 6 个数字中的云资源、预计新增（有明确计划时）、可能清理/现在可清理、数据不足、读取失败可由现有字段计算。
- 从首版沿用 I11-01 的 `simulation`、warnings 和站点证据，区分假设启用、已配置但无有效绑定、数据不足和真实零变更。fixture 03／16 的修复前对照保留为研究证据。

**8.2 需要 API 或统计来源调整**

| 需求 | 现状 | 建议 | 影响 |
| --- | --- | --- | --- |
| 资源卡首行要展示物理口径的「需要放行/已满足/外部满足/平台不支持」 | `execution_units` 只有新增/清理/错误等，没有 desired/owned/external/unsupported 聚合；`unsupported` 可按目标记录 `code+key+domain` 去重，但不是结构化物理列表 | 在 `DryRunExecutionUnit` 增加 `desired_count`、`owned_count`、`external_count`、`unsupported_count`（或结构化列表） | 6 个数字不依赖前三项；只有资源卡首行要显示它们时才需要；additive，不破坏旧客户端 |
| 资源级「数据不足/清理延后」原因 | 只有 `data_complete bool`、`unit.error` 单串；原因分散在 `results`/`sites`/`compression` | 增加 `data_incomplete_reasons []string`/`PlanIssue`、`cleanup_deferred []PlanIssue` | 默认展开的内容可直接渲染，避免前端猜测 |
| 压缩被阻断时的意向新增数 | `planned_add=0`、`add_rows=0`，只有 blocker 文本提到「1 条」 | 增加 `requested_add_rows`/`blocked_add_rows`（或结构化 blocker 数值） | 首屏「受阻 N」才准确；否则只能写「数量无法确定」 |
| Lighthouse 已知上限 | `dryRunLimit` 只回 CVM 100；Lighthouse 单元显示「未知」，压缩块却有 `hard_cap=100` | 让 `dryRunLimit` 对 Lighthouse 返回 100（来源如 `lighthouse_100`） | 容量展示一致；纯 Go 小改 |
| 物理去重后的新增行/来源 | `results[].to_add` 是本地计划，`unit.planned_add` 只有数量 | 增加物理行列表（带来源域名/站点）或给 `RuleChange` 加来源 | 资源卡「预计新增」可直接展示一行一条；否则按目标记录分组 |
| I11-06 EdgeOne 页 CIDR 明细 | `GET /api/edgeone/status` 没有压缩行；Dry Run 响应有 `compression.rows` | 由 I11-06 实现按实例测算，显式点击时读取计划所需的 S0、站点与 DNS 输入 | 独立交付和验收。入口可用后迁移模拟页行表 |
| I11-01 假设启用标识 | I11-01 已新增 `simulation` 和 warning，区分关闭态的假设与无有效绑定 | 资源卡和首屏消费现有字段 | 显示「本次按假设启用 EdgeOne」 |

**8.3 统计来源的取舍**

- 若用户要求 6 个数字全部严格物理口径，压缩阻断的「受阻数」和资源卡首行的物理期望/已满足需要 8.2 的字段；其余数字可用现有单元字段。仅靠 `results` 求和会重复，不能接受。
- 若暂不做 API，第一版可将「平台不支持」标为「按目标记录合计」，将压缩阻断的「受阻」标为「数量无法确定」，其余数字仍按物理口径计算并注明降级；这是可接受的降级，但要在 UI 上标注，不能把估算写成严格物理口径。
- 「错误」必须重新定义：建议拆成「读取失败（资源）」与「数据不足（资源）」，不再用 `results[].error` 的本地计数作为顶部「错误」。现有 `errors` 字段不是 API 字段，是前端计算，可直接改。
- 「已配置目标」建议改名为「目标记录（本地目标记录）」；物理资源数另外显示。不要继续用「目标」同时指两者。

#### 九、依赖：I11-01、I11-04～07 与其他相关条目

**9.1 I11-01 对模拟来源的影响**

- **历史夹具**　fixture 16 记录的是修复前的行为。当时关闭且有绑定与没有站点返回相同的站点、规划和 warning。
- **首版基线**　关闭态有有效站点绑定时，按当前 DNS 配置和假设 EdgeOne 启用共同规划。首屏和资源卡消费 `simulation`、warnings 和站点观测来源、时间及安全错误，保留假设、未模拟与数据不足提示。运行快照未就绪时 `simulation` 可能为 null。预检阻断仍保留已有规划数字，并标为仅供参考。 [I11-01 实施记录](#i11-01-implementation)

**9.2 I11-04（已裁决 B：整块折叠）**

- 已定：默认不显示完整 `Ranges`，每个实例摘要一个入口，展开后按端口列出该实例的全部范围。零额外端口显示「无额外地址」，未知时不显示入口。 [I11-04 研究记录](#i11-04-模拟测试直接展开完整-ip-范围)
- I11-04 实现范围折叠和对应的 `build9-step6.test.mjs` 断言。I11-08 直接复用，验收资源卡位置以及阻断和警告在范围入口之前。

**9.3 I11-05（已裁决 B：只在异常时提示）**

- 已定：正常容量、关闭且无合格站点不新增结论行；借用/仅清理/阻断/数据不足/关闭态假设才提示；不再显示 `normal`/`borrow`/`cleanup_only`/`disabled`/`unknown`/`S1/S2`；阻断只显示 `Message`，不显示 `Code`。 [I11-05 研究记录](#i11-05-有效规划normal提示含义不清楚)
- I11-05 实现该状态映射并更新压缩组件回归和过程测试中的「有效规划」等待条件。I11-08 复用压缩组件与状态映射，以名称和指标说明正常状态。压缩试算的异常和数字标为试算，资源卡的实施预计取本次模拟主计划，不因单独的压缩试算异常进入受阻统计。

**9.4 I11-06（方案 C 已实施）**

- CIDR 行表已移至 EdgeOne 页。展开后通过「只读测算此实例」显式调用 `POST /api/edgeone/compression-preview`，展示该物理实例的快照与计划行。模拟资源卡继续使用全量 Dry Run 响应及共享摘要组件，展示容量、风险、阻断、告警和明细链接。 [I11-06 实施](#i11-06-implementation)

**9.5 I11-07（方案 A 已独立实施）**

- 现有目标卡保留五个标题，空区块显示单行提示。I11-08 将空表隐藏、非空表保留、原因可见、物理目标有新增时提示动作位置等断言移到资源卡的规则明细。资源级一句话结论按 §7.2 判定。 [I11-07 实施](#i11-07-implementation)

**9.6 其他相关条目**

- I11-02：EdgeOne 页已裁决「逐目标最新覆盖」，其「覆盖 x/y」是最近一轮站点覆盖证明，不是 Dry Run 的 `coverage_ready`。两个页面不要共用裸「覆盖」。
- I11-03：EdgeOne 页「待确认」是前端兜底，已裁决改为主状态 + 展开；与 Dry Run 的「站点待更新」不是同一状态。I11-08 不改变站点确认语义。
- I11-09：统一「目标记录 #N」「目标记录 ID」及云资源标识。I11-08 资源卡直接使用这套格式。同批实现时，模拟页只在最终资源卡及记录明细上做标签改动。

#### 十、首版实施路径与拟涉及组件

**首版实施顺序**

1. 在 `syncer/dryrun_edgeone.go` 的 `DryRunExecutionUnit` 增补下表两个只读字段，由 `Syncer.DryRun` 使用已经取得的快照与规划结果填充。沿用空请求体的 `POST /api/sync/dryrun`、现有响应字段、每目标一项的 `results` 以及数组非 null 约定。
2. 前端在 `types.ts` 接收新增字段，建立按资源分组和汇总的视图数据。以 `execution_units` 作为资源及数量来源，以 `execution_target_key` 关联各目标记录。如果用当前目标列表补充标签，先校验云产品、地域和资源 ID 对应模拟时的身份，避免改绑后把结果挂到另一资源。
3. `DryRunResults.vue` 消费同一套资源状态和统计，展示资源卡、问题原因及按需展开的规则明细。继续展示 I11-01 的假设启用与站点证据，复用 I11-04～07 的压缩摘要、范围入口、CIDR 明细链接和规则空态。
4. 按 §11 和定稿补充验收更新 `dryrun-state.test.mjs`、`step14-ui.test.mjs` 与 Step 7 浏览器过程测试。Go 回归覆盖新增字段、旧响应合同与模拟零写入，联跑 `make all` 和受影响的浏览器过程测试。

| 新字段建议 | 来源与含义 |
| --- | --- |
| `unsupported_count` | 取资源级 `PlanTarget` 已按功能去重的 `Unsupported` 数量。输入不完整时只表示已发现数量，并在页面标明统计不完整。未取得可用规划结果时为未知，零规则且未参与的资源可确认零。 |
| `main_add_limited` | 表示当前设置下的 Lighthouse 新增规划已确定受限，如常态新增被截断或关闭态替换被安全检查拦下。取主计划的截断结果与已确认阻断证据，在生成假设开启压缩的试算前保存。主计划证据不可用时为未知。 |

首版 API 变更限于这两个字段。资源级原因聚合、物理期望与已满足统计、统一上限字段和受阻意向条数保留作后续候选。方案复用现有只读规划，正式同步算法、云写入口与 schema 沿用现行合同。

#### 十一、验收矩阵

下表用于后续实施验收。「首屏数字」按物理资源汇总，证据不足按 §7.3 和 §10 标注。「默认」指资源卡默认展开或折叠。fixture 16 是 I11-01 修复前证据，实施验收使用当前响应重新构造有效绑定场景。

| 场景 | 首屏数字（示例） | 资源行与默认 | 禁止出现 | 证据/用例 |
| --- | --- | --- | --- | --- |
| 正常有新增 | 云资源 1（将变更 1）；新增 1（可执行 1/受阻 0）；可能清理 1（现在可清理 0）；数据不足 0；不支持 0；读取失败 0 | 资源行「新增 1；可能清理 1（现在可清理 0）」；折叠 | 不得把「清理候选 1」写成会删除；不得把「覆盖未完整」写成故障 | fixture 01；`dryrun-state` 调整 |
| 完整无变化 | 云资源 1（无变更 1）；新增 0；可能清理 0；其余 0 | 资源行「现有规则已满足，无预计变更」（仅在 I11-07 证据条件满足时）；折叠 | 不显示 5 张 `No Data` 表；不显示空的「待新增」表头 | fixture 02；I11-07 |
| 无适用规则 | 云资源 1（未参与 1） | 资源行「没有适用规则，本次不会处理」；不显示覆盖/容量警告 | 不显示全零单元卡的三行指标；不显示「覆盖未完整」 | fixture 03 |
| 云快照读取失败 | 读取失败 1；新增/清理=未知；不显示 0 | 资源行「读取云端规则失败」；默认展开原因 | 不显示「已读规则 0」；不显示空表；不显示「无变更」 | fixture 04 |
| DNS 数据不足 | 数据不足 1；新增=未知；可能清理=未知或注明证据不足 | 默认展开「DNS 解析失败」；候选标「证据不足」 | 不显示「错误 0」掩盖；不把候选写成可清理 | fixture 05 |
| 预检重叠 | 阻断 1；新增 2（受阻 2，不会执行）；可能清理按资源 | 资源行「受全局阻断，计划不会执行」；默认展开 | 不显示无边界的「待新增 2」；不得暗示会写入 | fixture 06 |
| CVM 容量超限 | 阻断 1；新增 1（受阻 1）；上限 100 | 「预计 101 > 上限 100，本次不会执行」；默认展开 | 不显示「可能被拒绝」作为唯一结论；不显示内部 `cvm_ingress_100` | fixture 07 |
| 压缩容量阻断 | 阻断 1；新增「未知/容量不足」；不显示 0 作为受阻数 | 「压缩计划被容量阻断」；默认展开；峰值只展示一个口径或并列 | 不显示全 0 统计；不显示 `no_compliant_candidate`；不显示 `normal` | fixture 08；I11-05 |
| 清理受保护 | 清理暂缓 1；可能清理 1（当前可清理 0）；保护 1 | 「有 1 条清理候选，当前可清理 0 条」；默认展开过渡保护原因 | 不计入「无变更」，候选表不作为删除清单 | fixture 09 |
| 仅 EdgeOne | 云资源 1（将变更 1）；新增 1；可能清理按资源 | 资源行含「来源：EdgeOne zone-a」；折叠 | 「来源域名」列不得为空而无说明；不得假设 DNS | fixture 10 |
| 实例压缩关闭，另有开启试算 | 将变更 1。按当前压缩设置预计新增 2，压缩试算的 1 条单独显示 | 资源行显示「按当前压缩设置预计新增 2 条」，展开可见「假设开启实例压缩，试算新增 1 条」。默认折叠 | 不把压缩试算计入主计划，不显示「实际执行」「实际新增」或 `normal` | fixture 11 与 I11-05 |
| 共享别名 | 云资源 1（将变更 1）；目标记录 2；新增 1 | 一张资源卡，展开内列 #1/#2，#2「未直接绑定」；折叠 | 不出现第二张同名目标卡；不重复计算新增 | fixture 12 |
| 两来源共享 | 云资源 1；新增 2（不是 4）；目标记录 2 | 一张资源卡；展开内列两来源 | 顶部不得显示「所需功能 4」而无口径；不得显示两份同样的物理新增 | fixture 13 |
| 共享读取失败 | 读取失败 1（不是 2）；错误/新增=未知 | 一张资源卡；默认展开 | 不得按目标记录显示错误 2；别名不得只显示「共用」而隐藏失败 | fixture 14 |
| 平台不支持 | 将变更 0；平台不支持 1；可能清理 1（可清理 0） | 资源行「1 条平台不支持，本次不会创建」；展开原因 | 不显示「目标已部分实施」；不显示原始 `ipv6 … TCP/443` 作为主文案 | fixture 15 |
| EdgeOne 关闭有有效绑定 | 按假设启用 EdgeOne 后的主计划计数，DNS 沿用当前设置。数据不足时无法确定的数字标为未知 | 首屏保留假设提示，相关资源保留站点观测来源、时间与安全错误 | 不显示为未参与或实际已执行 | 重建 fixture 16，沿用 I11-01 实施回归 |
| EdgeOne 关闭且无有效绑定 | 未模拟 EdgeOne。仅按实际参与的来源计数 | 保留 `skipped_no_valid_binding` 提示，说明已配置站点但没有有效绑定 | 不显示为已模拟后无变更 | I11-01 已实施回归 |
| EdgeOne 与实例压缩均关闭，分别按假设测算 | 按假设启用 EdgeOne 的主计划汇总。实例压缩试算独立展示 | 首屏说明假设启用 EdgeOne，压缩区说明假设开启实例压缩。试算自身阻断或数据不足时标为试算问题 | 不合并两种假设，不把压缩试算的数字或阻断计入主计划 | I11-01 与 I11-05 组合夹具 |
| 别名覆盖/候选 | 云资源 1（无变更）；候选 0；覆盖以资源为准 | 资源行正常；别名不显示自身「覆盖未完整/候选 1」 | 不得按目标记录结果求和得到候选 1 或覆盖未完整 | fixture 17 |
| 压缩状态未知 | 数据不足 1；新增 1（证据不足）；不显示绿灯 | 资源行「压缩状态未知，新增 1 条仅供参考」；默认展开 | 不显示「错误 0」作为无问题；不显示「可执行」 | fixture 18 |
| 全局检查失败 | 阻断 1；计划不执行 | 顶部红色提示 + 资源行受阻断；默认展开 | 不显示「预检通过」；不把计划计入可执行 | 既有 `dryrun-state`/`step14` 预检用例 |
| 全局阻断同时存在未参与资源 | 云资源 2（阻断 1、未参与 1）。保留受阻资源的已知规划新增和候选，可执行和现在可清理均排除这些数字 | 顶部保留红色提示，仅参与的资源行显示受阻，未参与的资源继续说明跳过原因 | 不把无适用规则或站点的骨架归为阻断 | 组合重叠与未参与的夹具 |
| 多类资源同时出现 | 一个读取失败、一个数据不足、一个未参与和一个计划新增计为云资源 4。独立的读取失败和数据不足数字均为 1 | 各资源只显示一个主状态。读取失败与数据不足默认展开原因 | 不重计资源，不遗漏失败或数据不足子项 | 组合分类夹具 |
| 两条目标记录命中同一项平台限制 | 云资源 1；平台不支持 1 | 卡内可逐条查看两条目标记录各自的来源及明细 | 顶部不得按两条目标记录计为 2；无规划证据时不得显示 0 | 补资源级 Go 与前端汇总回归 |
| Lighthouse 当前计划受限，开启压缩的试算正常 | 已有 99 条，当前关闭压缩需新增 2 条，规划只纳入 1 条；受阻数量无独立证据时标未确定 | 一张资源卡显示当前计划受限并展开原因，卡内单独显示开启压缩后试算 1 条 | 不得以试算正常、峰值等于 100 或 `limit_exceeded=false` 消除主计划受限 | 2026-12-09 新夹具 |
| 混合来源资源自身数据完整，但全局只允许一个来源继续 | 已知拟新增可供参考；无法拆分的数量不进入「可执行」或已知受阻条数 | 资源卡说明只影响未通过预检的来源，展示仍可确认的证据 | 不把整组拟新增都计为可执行或都计为受阻 | 2026-12-09 新夹具 |

**通过判据**

1. 上表每个场景至少有一个前端行为断言，覆盖首屏数字、资源行、默认展开以及禁用文案。保留 I11-01 的假设启用、无有效绑定、站点证据和预检阻断回归。
2. 共享物理目标的数字不增倍：两来源共享（13）新增 2、共享失败（14）读取失败 1、别名（12）资源 1。
3. 读取失败或证据不足时，无法确定的数字显示未知。已知受阻规划保留为参考，从可执行、当前可清理的统计中排除。各主状态互斥，资源总数等于子项之和。
4. 空表不渲染 `No Data`；所有已知内部 code（`cvm_ingress_100`、`normal`、`snapshot_unavailable`、blocker Code、`target_key`）不出现在用户文案中。
5. 模拟/实际不混：页面不出现「已新增/已删除/已清理/已部分实施」；固定说明「不会写入云端，实际结果见日志/仪表盘」。
6. 按最终结构更新并通过现有回归，运行 `make all`、`go test ./syncer ./webui/api -race -count=1` 定向验证两项字段，复跑 Step 7 浏览器过程回归。

#### 十二、实测命令与结果

**Go 夹具（仓外 overlay）**

```text
I1108_OUT=/tmp/fwalizer-i11-08/fixtures \
go test -overlay /tmp/fwalizer-i11-08/overlay.json ./syncer \
  -run 'TestI1108Fixture' -count=1 -v
```

结果：18 个 `TestI1108Fixture*` 全部 `--- PASS`，无 skip；写出 18 个 JSON。夹具只使用内存/临时替身，没有真实云调用。

**既有 Go 定向**

```text
go test ./syncer ./provider ./webui/api \
  -run 'TestDryRun|TestStep12|TestBuild9S3|TestPlanTarget' -count=1
```

结果：`syncer` ok、`provider` ok；`webui/api` 输出 `[no tests to run]`（该正则无匹配），不能写成 API 用例通过。

**既有前端**

```text
cd webui/frontend && npm run test:dryrun   # 17/17 pass
cd webui/frontend && npm test              # 208/208 pass
```

**真实 SFC 渲染**

```text
node /tmp/fwalizer-i11-08/render.mjs
```

结果：18 个 JSON 全部渲染；输出文本、8 项统计标签与值、表格行数、提示类型。观测到：每个活动目标卡固定 5 张表（压缩另有行表）；04/14 有 5 张零行表；13 有 10 张表（6 张零行）；03 与 16 的页面大纲相同；08 统计全 0 而压缩块有 2 条阻断；18 显示「预计新增 1」同时「数据不完整」。这些计数来自渲染节点，不是浏览器像素/视觉验收。

**未执行**

- 全仓 `go test ./... -race`、`go vet`、前端 `npm run build`、产品二进制、真实浏览器、真实云/TEO/DNS、Docker/Linux、macOS 13 真机、远端 CI/GHCR。
- 本项没有实现候选结构；第 6～11 节的线框、结构和验收矩阵是方案示意/未来验收，不是本轮已验证的产品行为。

<a id="i11-08-open-decisions"></a>

#### 十三、定稿与未验证

**2026-12-08 已裁决**

- 首屏结构 B：按云资源列结果，行内展开明细。
- 关键数字：物理资源口径的 6 个数字（云资源、预计新增、可能清理、数据不足、平台不支持、读取失败）。
- 默认展开：阻断/数据不足等有问题的资源默认展开；正常资源折叠；共享的目标记录并入所属资源卡。

**已由并行条目裁决（本项不重新裁决，只作为输入）**

- I11-01：有有效站点绑定即按假设启用 EdgeOne，沿用当前 DNS 设置。 [已实施](#i11-01-implementation)
- I11-04：默认整块折叠额外范围，保留一个完整入口；B 的压缩区块按此执行。
- I11-05：只在异常时提示压缩状态；不显示 `normal`/`borrow`/`cleanup_only`/`disabled`/`S1/S2`；B 的压缩区块按此执行。
- I11-06：按物理 Lighthouse 实例分组、显式点击只读窄查询、两态行 + 时间/版本；Dry Run 页只保留摘要，CIDR 行表移到 EdgeOne 页默认折叠区。
- I11-07：逐区块单行空态已独立实施；B 的资源级结论按 §7.2 的证据条件使用。 [已实施](#i11-07-implementation)
- I11-09：直接显示本地自增 ID，统一「目标记录 #N」。I11-02 已在其交付范围采用该标签，模拟页随本项采用。

**2026-12-09 用户裁决**

1. 确认替换 Issue7 §7.5 的「每条目标记录一卡」。模拟页首层按实例或安全组分组，同资源下的目标记录在卡内逐条可查。
2. 首版统计只增补按资源去重的「平台不支持」数量。压缩阻断且无法确定条数时显示「受阻数量未确定」。
3. 单列「清理暂缓」。没有预计新增且只有受保护或延后的清理候选时，显示候选条数、当前可清理 0 条及原因，与「无变更」分别计数。
4. 首版额外增补一个主计划新增受限标记，来源为当前设置下的主计划。关闭压缩时的假设开启试算结果独立展示。

**当前基线复核**

- 在 `beta / fa60412` 重新生成 18 组原研究响应，并在当前模拟结果组件中核对统计。共享资源仍复现 2 条目标记录、1 个资源、2 条资源级规划新增，而目标记录合计的所需项为 4。共享读取失败仍复现同一次失败显示为 2。
- 两组仓外新增 Go 夹具均通过。Lighthouse 已有 99 条时，关闭压缩需新增 2 条，主计划只纳入 1 条，`limit_exceeded=false` 且开启试算正常。另一组双源预检中，一项 DNS 解析失败使 DNS 来源未通过预检，另一资源自身数据完整、`planned_add=2`，该数字仍混有受限制的来源。依据见 [主计划容量分支](syncer/compression.go#L258)、[试算结果构造](syncer/dryrun_compression.go#L66) 和 [来源准入](syncer/preflight.go#L123)。
- 当前 `npm run test:dryrun` 27 项、`npm run test:step14` 29 项均通过。资源级「无变更」看物理资源的覆盖、完整性和候选证据，未直接绑定的目标记录所产生的本地诊断不用于否定共同资源的覆盖。只有来源准入和规划均能确认的数字进入可执行汇总。
- 此处为实施前研究结论。随后用户授权实施并同步文档，当前状态见 [实施与验证](#i11-08-implementation)。

**定稿时未验证**

- 真实浏览器布局、折叠交互、长文本换行、移动端/窄屏。
- 真实云/TEO/DNS 输入下的 B 首屏；真实 Lighthouse 压缩行与 EdgeOne 页数据来源。
- 首版候选实现、性能、可访问性、暗色主题。
- I11-08 拟议资源卡和统计如何呈现 I11-01 的假设启用结果，待 I11-08 实施后验证。
- 真实同步后的「实际结果」链路（本页不展示，需要日志/仪表盘联动）。

#### 十四、回写范围与 git 核对

**2026-12-08 原研究回写**

- 本轮仓库内只修改 `Issue11.md` 的 I11-08 小节；并行写入的 I11-01、I11-02、I11-03、I11-04、I11-05、I11-06、I11-07、I11-09 研究记录均保持原样（回写过程中这些小节还在并行增加，截至最终核对时未回退、未覆盖）。未修改产品代码、正式测试、依赖、配置、schema 或构建产物。
- 研究开始前工作树/暂存区干净（`beta` / `cd0375b`，ahead 1）。回写核对：`git status --porcelain` 只有 ` M Issue11.md`；`git diff -- Issue11.md` 只涉及该文件（含并行记录与 I11-08 替换，无其他文件）；`git diff --check` 无输出；`grep` 确认 I11-01～I11-07、I11-09 的研究记录和裁决文本仍在。没有 `git add`、提交、推送、构建、部署或真实云操作。
- 原研究范围为方案与验证，本项仍待实施。

**2026-12-09 定稿回写**

- 在 `beta / fa60412` 的干净工作树上只改本文件，更新文首进度、I11-08 的用户裁决、首版实施步骤与验收矩阵。代码和正式测试尚未实施。

<a id="i11-08-implementation"></a>

### I11-08 实施与验证（2026-12-09）

- **基线与授权**　用户确认四项裁决后授权实施和同步文档。实施前为 `beta / fa60412`，工作树已有本文件的定稿修改。
- **首层按云资源**　用模拟响应的云产品、地域和资源 ID 归并、命名卡片。目标记录通过 `execution_target_key` 归入卡内，`results` 仍每目标一项。正常资源默认折叠，读取失败、数据不足、受阻、清理暂缓及其他问题可直接查看原因。展开目标记录才渲染规则表，延续 I11-07 的逐区块空态，并在所需规则表中标明 EdgeOne 站点来源。压缩摘要、额外放行范围和 EdgeOne 独立 CIDR 明细入口仍可在资源详情中查看。
- **六项汇总**　按资源汇总新增、可能清理、数据不足、平台不支持与读取失败。完整的单一来源仍可依自身准入计数。混合来源缺少可靠拆分时保留参考数量，已知整批阻断和无法定量的受阻分别标注。只有受保护或延后的候选时单列「清理暂缓」，显示候选及当前可清理的数量。
- **两项接口字段**　`execution_units[].unsupported_count` 来自资源级规划去重。快照失败时为 null，无适用规则的资源可确认零，输入不完整时仅表示已发现数量。`execution_units[].main_add_limited` 记录当前设置下的主计划证据，证据不足时为 null。假设开启压缩的试算使用独立结果。保留现有字段和数组合同，模拟沿用现有响应、只读入口及正式安全门。
- **专项回归**　`go test ./syncer -race -run '^TestI1108' -count=10` 通过，验证共享资源去重、部分输入可见、未知与零、主计划和开启试算分别受限，以及模拟零写入。前端 Dry Run 专项 33 项通过。仓外负向对照分别制造按别名重复计数、丢失主计划受限标记和过滤后误报受阻零条，三个回归均按对应断言失败。
- **全量门禁**　最终 `make -j4 all` 返回 0。前端生产构建和全部 237 项测试通过，12 个 Go 包的非缓存 race 测试通过，`go vet` 和二进制构建通过。Go 格式、浏览器脚本语法和 `git diff --check` 通过。
- **本地过程回归**　Build9 Step 7 的 6 项过程测试通过。最终复跑 `TestBuild9S7Browser`、`TestStep16BrowserUI` 和 `TestStep16DryRunReadOnly` 均通过。真实 Chrome 使用回环替身，核对资源身份、默认展开行为、按目标记录加载明细、空表、390 像素视口和 EdgeOne 压缩明细跳转。
- **外部边界**　真实云、远端 CI、镜像发布和部署待验收。

## I11-09 检查云资源「别名」的含义与展示方式

- **实施状态**　已按方案 A 统一使用「目标记录 #N」，补齐清理、域名规则、压缩提示和仪表盘。以下问题现象和研究数据按各自取证时的版本阅读。 [实施与验证](#i11-09-implementation)
- **位置**　「EdgeOne 回源」页（`/#/edgeone`）→「删除 EdgeOne TAG 规则」→ 目标下拉列表。对应标识应能在「云资源管理」页（`/#/targets`）看到。 [EdgeOneCleanup.vue](webui/frontend/src/components/EdgeOneCleanup.vue) · [Targets.vue](webui/frontend/src/views/Targets.vue)
- **现象**　下拉列表显示「别名 #1」。组件直接把本地目标 ID（`t.id`）拼成「别名 #编号」，容易让用户以为这是可编辑的资源名称。
- **研究结论（2026-12-08）**　「别名 #N」不是资源名称，也不是云厂商资源名，而是 SQLite `targets.id` 的本地自增编号。清理下拉按 `cloud_type + region + resource_id` 把同物理目标的全部本地记录归并为一项，只把其中第一条记录（按 ID 升序）的 `id` 作为提交值；标签里的 `#N` 不参与提交，服务端会按物理身份把该值扩展为全部别名。云资源管理页当前既不显示名称，也不显示本地 ID（仅删除确认弹窗显示「配置 ID」），所以两条相同资源的记录除行号外的各列完全相同，用户无法把清理下拉的 `#1` 对应回某一行。扫描得到的资源名称只存在于扫描缓存，未进入目标记录或目标 API，不能作为目标的稳定标识。
- **基线**　研究前 `beta / cd0375b`（`origin/beta` ahead 1；`origin/main / 102d838` 属另一分支基线），工作树与暂存区干净。本轮未修改产品代码、未构建产品或镜像、未提交、未推送、未部署，未操作真实云或业务数据；临时用例已从仓库删除，最终仓库变更仅本文件。`origin/beta` 未 fetch，ahead 1 为本地观察值。

### I11-09 研究记录（2026-12-08）

#### 1. 身份定义与生命周期

##### 1.1 六种容易混淆的标识

| 标识 | 定义与来源 | 作用域与稳定性 | 直接出现位置 |
|---|---|---|---|
| **本地目标 ID**（`targets.id`） | SQLite `id INTEGER PRIMARY KEY AUTOINCREMENT`，由 `AddTargetTx` 插入后取 `LastInsertId` 分配。 [store.go](config/store.go) | 仅当前数据库实例内唯一；是规则 `targets` 数组、EdgeOne 站点 `target_id`、清理请求 `target_ids` 的引用值。编辑保留，删除重建/导入后改变 | 清理下拉「别名 #N」、删除确认「配置 ID #N」、清理结果与 API 的 `target_ids` |
| **物理目标身份**（`TargetIdentity`） | `cloud_type + region + resource_id`，以 NUL 分隔的内部键；三个字段均在写入前 Trim，不做大小写折叠。 [edgeone.go](config/edgeone.go) | 跨本地别名、清理归并和站点别名校验的依据；导入本身按 `export_id` 重建记录、不按身份合并目标。同一云资源的多条本地记录共享一个身份，同资源 ID 不同地域属于不同身份 | 正式同步分组、模拟执行单元、清理范围扩展、站点别名冲突校验 |
| **云资源 ID**（`resource_id`） | 云厂商实例 ID（如 `lhins-...`、UUID）或安全组 ID（如 `sg-...`）；由用户输入或扫描补全。 | 指向真实云对象；同一字符串在不同云产品/地域下可指向不同对象，也可被多条本地记录重复引用 | 云资源管理表格、所有目标下拉、清理预览卡片 |
| **物理目标的界面标识** | 实际由「云产品 + 地域 + 资源 ID」组成；Provider 名称为 `tc_lighthouse(lhins-a)`、`tc_cvm(sg-a)` 等。 [provider/tc_lighthouse.go](provider/tc_lighthouse.go) | 稳定到云对象；不保证全局唯一到某条本地记录（多条记录会显示相同标识） | 云资源管理、EdgeOne 绑定、清理、模拟结果、同步日志 |
| **扫描资源名称**（`scanned_resources.resource_name`） | 扫描云资源时从实例名/安全组名取得，按云产品+地域覆盖保存。 [scan.go](webui/api/scan.go) | 只是扫描缓存，不参与目标身份，不随目标创建自动绑定；可能为空、过期或被清空。 [store.go](config/store.go) | 「全局设置」扫描结果列表、添加目标时的资源 ID 自动补全；**目标列表、绑定选择、清理选择均不显示** |
| **配置包 `export_id`** | 导出时写入目标条目的包内编号；当前 v5 导出以导出当时的 `targets.id` 作为 `export_id`，导入端 v3/v4/v5 都按包内 `export_id` 重映射。 [bundle_v3.go](webui/api/bundle_v3.go) | 只在一个配置包内部用于重映射规则/站点引用；导入后目标重建、`export_id` 映射到新的本地 ID，不保证跨实例或重复导入稳定 | 配置包 JSON；页面不显示 |

##### 1.2 本地 ID 在编辑、删除重建、重置与导入中的保留情况

- **新增**：每次 `POST /api/targets` 都插入新行并分配新 ID。当前没有 `UNIQUE(cloud_type, region, resource_id)` 约束，也没有重复目标检查；同一物理资源可以存在多条本地记录（别名）。实测连续添加两条完全相同的 `tc_cvm/ap-guangzhou/sg-a` 得到 ID 1、2，两条都被接受。
- **编辑**：`PUT /api/targets/{id}` 只更新 `cloud_type/region/resource_id` 三个字段，ID 不变；规则和站点继续引用同一个本地 ID。若编辑改变了物理身份，引用该 ID 的规则/站点会随之指向新的云对象；若编辑使某个站点出现两个指向同一物理资源的绑定，请求返回 400 且不落库（实测文案「站点 zone-a 的目标 #1 与 #3 指向同一实际资源」，站点名随夹具变化）。 [targets.go](webui/api/targets.go) · [store_edgeone.go](config/store_edgeone.go)
- **删除**：被规则或 EdgeOne 站点引用时返回 409，必须先修改引用；未被引用的记录可直接删除。删除后重建同一物理资源会得到新的自增 ID（实测删除 ID 2 后重建得到 ID 4），AUTOINCREMENT 不复用旧值；`ResetAllTx` 只清业务表、不重置 `sqlite_sequence`，重置后新增的 ID 也会继续增大。 [store.go](config/store.go)
- **配置导入**：完整导入先 `DeleteImportOwnedTablesTx` 清空 `edgeone_site_targets → edgeone_sites → rules → targets` 等表，再逐条 `AddTargetTx` 重建，并用 `export_id → 新本地 ID` 映射重写规则与站点引用。实测源实例 ID 1、3（中间删除过 ID 2）导出的包 `export_id` 仍为 1、3；导入空实例后变成 ID 1、2；同一实例已有历史序列时再次导入变成 ID 4、5。规则和站点引用会正确跟随物理目标，但**本地 ID 本身每次导入都会变**。 [export.go](webui/api/export.go)

因此，本地 ID 是「当前数据库中这条目标记录的引用键」，不是云资源的持久身份。需要跨实例、跨备份或跨删除重建识别同一对象时，现有实现使用的归并键是 `TargetIdentity`；本地 ID 只适合在一个数据库世代内定位记录。导入后规则/站点会按 `export_id` 重映射，所以不会出现指向旧 ID 的悬空引用；删除有 409 保护，也不会静默留下引用。

##### 1.3 物理目标的归并

- 正式同步与模拟的 `targetGroups` 按 `config.TargetIdentity` 合并 Provider：同身份的本地记录进入同一个执行单元，规则取并集，站点通过 `SelectEdgeOneSitesForIdentity` 汇总到同一物理目标，只读取一次云快照、只执行一次写入。 [target_group.go](syncer/target_group.go) · [plan.go](provider/plan.go)
- EdgeOne 站点绑定仍以本地 ID 保存；同一站点内两个绑定指向同一物理资源会被 400 拒绝，不同站点可以分别绑定同一物理资源的不同别名；规划时这些站点会合并到同一个物理执行单元。
- 清理预览先由所选本地 ID 得到物理身份，再把该身份下的**全部已配置别名**纳入范围（含未绑定站点但仍在云资源管理中的记录），并把别名上的站点和 DNS 规则一并纳入范围摘要；只要选择任一别名，得到的摘要相同。 [edgeone_cleanup_preview.go](webui/api/edgeone_cleanup_preview.go)

#### 2. 各入口对照

| 入口 | 当前显示 | 分组/提交单位 | 现有问题 |
|---|---|---|---|
| 云资源管理表格（`/#/targets`） | 首列 `#` 是**行号**（`i + 1`），随后是云产品、资源 ID、地域；无名称、无本地 ID 列 | 每行一条本地记录 | 两条相同物理资源的记录除行号外的各列完全相同；行号会因删除而重排，且不等于本地 ID。只有打开删除确认才看到「配置 ID #N」。 [Targets.vue](webui/frontend/src/views/Targets.vue) |
| 云资源管理删除确认 | 「配置 ID：#N」+ 云产品/资源 ID/地域 | 单条本地记录 | 这是云资源管理页唯一直接显示本地 ID 的地方；需要逐行打开弹窗才能对应清理下拉的 `#N` |
| EdgeOne「站点与目标绑定」 | 选项与站点卡片：`cloud_type · region · resource_id`；无本地 ID | 每个选项一条本地记录，提交本地 ID 数组 | 同物理资源的别名选项标签完全相同，用户无法知道选的是哪一条；同站点同时选两条又会被 400 拒绝。 [EdgeOne.vue](webui/frontend/src/views/EdgeOne.vue) |
| 域名规则「适用目标」 | 选项：`云产品 / resource_id`；列表显示选项标签；无法解析时回退 `#id` | 每条本地记录，提交本地 ID 数组 | 标签既没有地域也没有本地 ID：同产品同资源 ID 的别名、以及同资源 ID 跨地域的记录都无法区分。 [Rules.vue](webui/frontend/src/views/Rules.vue) |
| 清理目标下拉 | `cloud_type · region · resource_id（别名 #1）`；同身份多条时追加 ` / #2`；值为首条记录的 ID | **按物理身份归并**，一个物理目标一个选项；提交代表 ID | 「别名」被误读为可编辑名称；`cloud_type` 是内部枚举；首条记录被删除后代表 ID 会变成剩余记录；代表记录被并发删除时提交会 400「目标不存在」。 [EdgeOneCleanup.vue](webui/frontend/src/components/EdgeOneCleanup.vue) |
| 清理预览/结果 | 卡片标题为物理标识；正文「别名 1, 2」；结果页显示 `（1, 2）` | 物理目标；服务端扩展全部别名 | 文案仍用「别名」；结果里的纯数字列表没有 `#` 或「目标记录」提示；但范围本身是正确的全部别名 |
| 模拟测试执行单元 | 「物理目标 `cloud_type\0region\0resource_id`；关联本地目标 1, 2」 | 物理执行单元 + 每个本地目标一张结果卡 | 物理目标直接输出内部 NUL 键，浏览器中分隔符不可见；本地目标只显示裸数字；两个别名会产生两张标题相同的目标卡。 [DryRunResults.vue](webui/frontend/src/components/DryRunResults.vue) |
| 模拟测试目标卡 | 标题是云产品中文名（如 `腾讯云轻量云`），右上角是资源 ID（如 `lhins-a`） | 每条本地记录 | 别名卡完全相同；没有本地 ID 或名称，无法知道对应哪条记录；统计「已配置目标」按本地记录计数 |
| Lighthouse 压缩提示/编辑 | 「物理实例 region · resource_id」「有 N 条目标记录指向此实例」 | 物理实例；设置按物理身份共享 | 只显示数量不显示 ID；从 EdgeOne 页「前往实例设置」使用代表记录 ID，代表记录删除后需重新进入。 [LighthouseCompressionEditor.vue](webui/frontend/src/components/LighthouseCompressionEditor.vue) · [LighthouseBindingHints.vue](webui/frontend/src/components/LighthouseBindingHints.vue) |
| 仪表盘统计 | 「云资源目标 N 个」 | 本地记录数 | 同一物理资源有多条记录时数字会大于实际物理资源数，容易被理解为云资源数量。 [Dashboard.vue](webui/frontend/src/views/Dashboard.vue) |
| 全局设置扫描列表 | 产品类型、资源名称、资源 ID、地域 | 扫描缓存行 | 名称来自云端扫描但不会写入目标；清空/重新扫描会使名称变化或消失，不能作为目标稳定标识。 [useScannedResources.ts](webui/frontend/src/composables/useScannedResources.ts) |
| 同步日志 | 「目标」列只显示 Provider 名中的资源 ID | 物理目标 | 没有本地 ID/名称；只能靠资源 ID 与云资源管理对照。 [logwriter.go](webui/api/logwriter.go) |
| EdgeOne 站点运行状态 | 「覆盖 x/y」只显示数量 | 站点 | 覆盖数组里已有 `target_id`/`target_key`，但页面未展示单条目标记录；与 I11-02 相关。 [edgeone_status.go](webui/api/edgeone_status.go) |

补充：清理请求体只提交所选代表 ID（实测两条别名时提交 `{"target_ids":[1]}`），服务端 `cleanupScopeConfig` 再按 `TargetIdentity` 扩展为 `[1,2]`，并汇总两个别名上的站点和只绑定在别名 2 上的 DNS 规则；选择 `#1`、`#2` 或 `[1,2]` 得到同一个范围摘要。Step 5 在任何云端删除前会用同一摘要复核，配置/站点/DNS/TAG/凭据变化都会拒绝。 [edgeone_cleanup.go](webui/api/edgeone_cleanup.go) · [edgeone_cleanup_execute.go](webui/api/edgeone_cleanup_execute.go)

因此当前从清理下拉无法直接回到云资源管理定位记录：只能凭云产品/地域/资源 ID 逐行比对；有重复时只能逐个打开删除确认查看「配置 ID」，反向也无法从列表直接知道清理下拉的 `#N` 是哪一行。上述显示差异本身不影响提交值与清理范围：清理请求只带代表本地 ID，服务端按物理身份扩展全部别名；站点/规则绑定保存的是本地 ID，标签本身不参与授权、绑定或分组；它只影响用户能否选对本地 ID，这正是方案 A 需要显示 ID 的原因。

#### 3. 实测证据

##### 3.1 临时 Go 用例（临时 overlay，运行后已删除）

在 `webui/api` 临时 overlay 中运行 `go test ./webui/api -run TestI1109Tmp -count=1 -v`，4 个用例全部通过；另以一个补充用例验证不同站点绑定、删除保护与未绑定目标清理，同样通过。全部只使用临时 SQLite、真实 API/Store/协调器路径和内存运行时，不访问真实云：

1. **重复与编辑**：连续添加两条 `tc_cvm/ap-guangzhou/sg-a` 得到 ID 1、2，均成功；同资源 ID 换到 `ap-shanghai` 得到 ID 3，身份与 1/2 不同。规则引用 `[1]` 后把 ID 1 改为 `sg-b`，ID 仍为 1，规则仍为 `[1]`；删除 ID 2 后重建同一资源得到 ID 4。
2. **导入**：源实例目标 ID 1、3 导出 v5 包，`export_id` 为 1、3；导入空实例后目标 ID 为 1、2，规则/站点引用重映射为 1；同实例再次导入后 ID 为 4、5。证明 `export_id` 不是跨实例稳定 ID，导入后本地 ID 必变。
3. **站点绑定**：同站点提交 `[1,2]`（同一物理资源）返回 400，文案「target_ids 目标 #1 与 #2 指向同一实际资源」；同资源 ID 不同地域的 `[1,3]` 允许绑定；把 ID 3 改到与 ID 1 相同身份导致站点别名冲突，返回 400，数据库仍保持原地域。
4. **清理范围**：选择代表 ID 1 时范围为 `[1,2]`，两个别名各自绑定的站点都被纳入，只绑定在别名 2 上的 DNS 规则也被纳入；`cleanupScopeDigest` 对 `[1]`、`[2]`、`[1,2]` 三者相同；选择 `[1,3]` 得到两个物理目标。
5. **补充约束**：两个不同站点分别绑定同一物理资源的别名 #1、#2 均返回 201（同一站点同时绑定两者才 400）；删除被站点引用的目标返回 409，文案「目标被 1 个 EdgeOne 站点引用，请先修改站点」；选择未绑定的已配置目标 #3 仍得到一个物理目标，站点列表为空，说明已解绑但仍配置的目标可被清理。

##### 3.2 临时前端 fixture（仓库外，未提交）

用真实 SFC 编译挂载 `EdgeOneCleanup.vue`、`Targets.vue`、`EdgeOne.vue`、`Rules.vue`、`DryRunResults.vue`，10 项断言全部通过：

- 单记录标签为 `tc_lighthouse · ap-guangzhou · lhins-a（别名 #1）`；两条同资源记录合并为一项，值为 1，标签追加 ` / #2`；同资源 ID 不同地域保持两项且地域可区分。
- 删除首条记录后代表值变为剩余 ID 2；导入后 ID 10、11 的标签跟随新 ID；提交体仍为 `{"target_ids":[1]}`。
- 云资源管理表格列是 `# / 云产品 / 资源ID / 地域`，没有名称或 ID 列，`#` 渲染的是行号（`render(null, 1)` 为 2）。
- EdgeOne 绑定两个别名的选项标签完全相同；域名规则选项为 `tc_cvm / sg-a`，既无地域也无 ID。
- 模拟执行单元的「物理目标」确实输出带 NUL 的 `target_key`，本地目标输出 `1, 2`，确认问题在展示层。

##### 3.3 正式定向回归（未改产品代码）

- `go test ./webui/api -run 'TestBuild9S4|TestBuild9S5|TestEdgeOne|TestImport' -count=1`：通过。
- `go test ./config -run 'TestAddTargetTx|TestUpdateDelete|TestEdgeOne|TestTarget' -count=1`：通过。
- `go test ./syncer -run 'TestStep9AliasesShareOneExecutionUnit|TestBuild8SharedPhysicalAliasPreview' -count=1`：通过。
- `go test ./provider -run 'TestSelectEdgeOneSitesForIdentityMergesAliases' -count=1`：通过。
- `npm run test:edgeone`：11 项通过。

##### 3.4 边界

本轮未执行真实云 API、真实 EdgeOne TAG 清理、真实浏览器、前端 `build`、Docker、远端 CI 或发布验证；清理相关写入只发生在临时 SQLite 和内存替身中。上述结果不能外推为真实云或生产验收通过。

#### 4. 方案比较

统一示例：

- **单记录**：目标记录 #1 = `tc_lighthouse / ap-guangzhou / lhins-a`。
- **多记录**：目标记录 #2、#3 = `tc_lighthouse / ap-guangzhou / lhins-b`（同一物理实例的别名）。
- **安全组**：目标记录 #4 = `tc_cvm / ap-guangzhou / sg-a0b1c2`（规则作用于该安全组及其关联实例；清理也按安全组算一个物理目标）。

##### 4.1 方案 A：直接展示本地自增 ID（用户已选）

**显示效果**

- **云资源管理**：把首列从行号改为「目标记录 ID」并渲染 `row.id`（或保留序号另加 ID 列）。单记录显示 `#1 | 腾讯云轻量云 | ap-guangzhou | lhins-a`；多记录显示两行 `#2`、`#3`，虽然资源列相同，但 ID 可区分；安全组显示 `#4 | 腾讯云CVM | ap-guangzhou | sg-a0b1c2`。删除确认继续显示「目标记录 ID #N」，与列表一致。
- **绑定选择**：EdgeOne 选项/站点标签追加本地 ID，例如 `腾讯云轻量云 · ap-guangzhou · lhins-b · 目标记录 #2`；域名规则选项补地域和 ID，例如 `腾讯云CVM / ap-guangzhou / sg-a0b1c2 · 目标记录 #4`。同物理别名的选项不再完全相同。
- **清理选择**：仍按物理身份合并为一项，标签由「别名」改为「目标记录」，例如 `腾讯云轻量云 · ap-guangzhou · lhins-b（目标记录 #2、#3）`；单记录为 `（目标记录 #1）`；安全组为 `腾讯云CVM · ap-guangzhou · sg-a0b1c2（目标记录 #4）`。选项值仍是首条记录的 ID；别名通常很少，直接列出全部 ID 即可，数量多时可用「目标记录 #2、#3 等 N 条」，展开明细放在预览卡片里。结果页把裸 `1, 2` 改为 `目标记录 #1、#2`。
- **模拟结果**：执行单元把 `target_key` 按 NUL 拆成 `云产品 · 地域 · 资源ID` 显示，保留原键只用于 `v-for`/滚动定位；目标卡右上角追加 `目标记录 #N`；「已配置目标」可注明是本地记录数。压缩提示在「有 N 条目标记录」后列出 `#id`，或保持数量并补「查看云资源管理」链接。
- **文案候选**：「目标记录 #N」推荐；「本地目标 #N」语义准确但「目标」本身已指物理对象；「配置记录 #N」容易与规则配置混淆。统一使用「目标记录 #N」，删除弹窗同步改为「目标记录 ID #N」。

**实施路径与拟涉及文件**

- `webui/frontend/src/components/EdgeOneCleanup.vue`：标签、预览/结果文案；选项 `value` 不变。
- `webui/frontend/src/views/Targets.vue`：ID 列、删除确认文案；`compression` 查询仍用 `t.id`。
- `webui/frontend/src/views/EdgeOne.vue`：`targetOptions`/`targetLabel` 追加 ID。
- `webui/frontend/src/views/Rules.vue`：目标选项补地域与 ID；列表回退文案统一为 `目标记录 #N`。
- `webui/frontend/src/components/DryRunResults.vue`：拆分展示 `target_key`；结果卡追加 `item.target_id`；统计口径注明。
- `webui/frontend/src/components/LighthouseCompressionEditor.vue`、`LighthouseBindingHints.vue`：补 ID 列表或数量说明；链接继续用代表 ID。
- `webui/frontend/src/views/Dashboard.vue`：可选改为「N 条目标记录 / M 个物理资源」。
- 前端回归：新增/扩充显示断言；后端不加字段、不改 DTO。

**数据变更**

无。`GET /api/targets` 已返回 `id/cloud_type/region/resource_id`，规则/站点/清理响应已返回所需的本地 ID 和物理身份；`export_id`、SQLite schema、配置包版本、运行时状态、摘要算法均不变。可以只调整页面显示；模拟执行单元的物理键可在前端按 NUL 拆分，不需要新增 API 字段。

**验收用例**

1. 单记录：云资源管理、EdgeOne 绑定、Rules 选择、清理下拉四处显示的 `#1` 一致；清理请求仍为 `target_ids:[1]`。
2. 同资源两条记录：云资源管理两行有不同 ID；EdgeOne/Rules 选项可区分；清理只有一个物理选项且列出两个 ID；选任一项的预览范围、摘要和实际删除集合相同。
3. 同资源 ID 不同地域：清理保持两个选项，标签地域不同，不被误合并。
4. 已解绑但仍配置的目标：清理下拉仍可选，预览站点为空，不要求先绑定；不产生新绑定。
5. 删除重建：新 ID 出现在所有入口；旧 ID 不再可选；直接提交旧 ID 得到 400，且不删除任何云端规则。
6. 导入：导入后所有入口使用新 ID；规则/站点引用已重映射；旧 `export_id` 不作为页面标识；界面没有把名称当作引用键。
7. 安全组：清理范围仍是整个安全组及其关联实例的影响说明；ID 展示不改变安全组入站 TAG 清理对象。
8. 不变量：选项 `value`、请求体、`TargetIdentity`、物理分组、清理摘要、TAG 所有权、删除 409、站点别名 400 均不变；仅文案/列增加。

##### 4.2 方案 B：允许用户自定义名称

名称必须明确属于哪一层；两种都可行，但数据影响不同。

**B1 本地目标记录级名称**

- **云资源管理**：新增「名称」列和 ID 列。单记录显示 `生产入口 | #1 | ...`；多记录显示 `生产入口 | #2`、`备用入口 | #3`（若同名则追加 `（#2）`/`（#3）`）；未命名旧记录显示 `未命名目标（#2）`；安全组可命名 `生产安全组 | #4`。
- **绑定选择**：`生产入口 · #2`；未命名时回退 `云产品 · 地域 · 资源ID · 目标记录 #2`。清理选择按物理身份合并后显示 `lhins-b（生产入口 #2、备用入口 #3）`；若两个别名同名仍需 ID 区分。
- **改名/重绑**：名称跟随本地记录。编辑把记录改绑到另一云资源时，名称仍保留，可能描述旧资源；需要在保存时提示或选择「保留名称/清空名称」。
- **导入**：名称随目标条目按 `export_id` 映射；旧包没有名称则为空；导出需要新配置包版本。

**B2 物理实例/安全组级名称**

- 名称按 `TargetIdentity` 保存，同一云资源的所有别名共享。云资源管理两行显示同一个名称但各自 ID 不同；绑定选择显示 `名称 · #2`；清理显示 `名称（目标记录 #2、#3）`。改名影响全部别名；把某条记录改绑到新资源时，新身份使用自己的名称或未命名，旧身份若仍有别名则保留旧名称。
- **导入**：名称按物理身份合并；同一包内若两个别名携带不同名称，需要明确冲突策略（拒绝、取首个或要求人工解决）。跨实例导入后名称保留，但本地 ID 仍会变。
- **未命名旧记录**：回退到「云产品 · 地域 · 资源ID · 目标记录 #N」；扫描名称只能作为输入建议，不能自动成为正式名称（扫描缓存可能过期/被清空，且云端名称可被修改）。

**数据影响（两种 B 共同）**

- **SQLite**：B1 给 `targets` 增加 `name TEXT NOT NULL DEFAULT ''`；B2 新建按物理身份键的表（类似 `lighthouse_compression_settings` 的 `(cloud_type, region, resource_id)` 主键）。按现有迁移约定，两者都应把 `schemaMigrationVersion` 从 4 升到 5；旧二进制打开新库会因「Schema 版本 5 高于当前支持的 4」拒绝启动，回滚需恢复旧库。
- **API**：`targetRequest` 当前严格三字段，需要增加可选 `name`；`GET /api/targets` 返回名称；`POST/PUT` 的省略语义（清空还是保留）、Trim、长度上限、重名策略要在契约中明确；B2 还需要独立的改名入口或按身份写入规则，避免两个别名互相覆盖。
- **配置包**：v5 导入使用 `RejectUnknownMembers`，给 v5 DTO 增加字段会使旧程序拒绝新包；更稳妥的是新增 version 6，并保持 v3/v4/v5 导入兼容。`export_id` 仍只用于包内引用；名称不能成为引用键。
- **校验与安全门**：名称必须排除在 `TargetIdentity`、物理分组、清理范围摘要、TAG 所有权、Provider 构造和授权判断之外。重命名不得改变清理预览的覆盖对象；若名称进入 `RuntimeConfig`，应确认它不会使清理摘要失效或误判物理目标变化。删除引用 409、站点别名 400、清理未知 ID 400 等既有安全门保持不变。
- **旧数据兼容**：所有历史目标名称为空，按回退文案显示；不自动从扫描缓存回填正式名称；不因名称为空而拒绝导出/导入/同步。

**验收用例**：未命名旧记录正常显示与保存；同名/改名后所有入口一致；重绑后名称语义符合所选层级；导入导出往返保留名称；旧 v3/v4/v5 包导入后名称为空；名称变化不影响清理摘要/删除范围；旧程序打开新库/新包的兼容边界有明确提示。

##### 4.3 方案 C：组合方案（未选）

以云资源身份为主标签，本地 ID 为辅，名称作为可选显示增强：例如 `腾讯云轻量云 · ap-guangzhou · lhins-b · 目标记录 #2`，有名称时追加 `（生产入口）`，未命名时只显示 ID。它可以先按方案 A 落地（零数据变更），后续再按 B1 增加名称；关键约束仍是名称/ID 只用于显示，提交值保持本地 ID，物理归并和清理摘要不变。该方案需要额外的产品决策（名称层级、是否值得 schema/配置包升级），本轮未选。

##### 4.4 结论与推荐

推荐方案 A。用户遇到的核心问题是「别名」被误读为可编辑名称，以及云资源管理页无法对应本地 ID；A 直接消除这两个歧义，且和现有引用模型一致（规则、站点、清理本来就用本地 ID）。它不需要 schema/API/配置包升级，不影响旧版本回滚和备份包兼容，不改变提交值、物理归并、TAG 清理对象和既有安全门。缺点是 ID 在删除重建/导入后会变，但界面始终同时显示云产品/地域/资源 ID，且导入会自动重映射引用，不会产生悬空引用；这比引入名称迁移风险更符合当前「个人内部使用、简单稳定」的取舍。若后续确有大量资源需要人读名称，再按 B1（记录级，能区分别名）或 B2（物理实例级，名称共享）单独评估。

#### 5. 用户裁决与后续验收路径

- **用户裁决（2026-12-08）**：选择**方案 A：直接展示本地自增 ID**。本轮只完成研究，不实施；未修改前端、后端、数据库或配置包。
- **已随 I11-02 交付**　EdgeOne 站点绑定与逐目标覆盖中的「目标记录 #N」，以及云资源管理的「目标记录 ID」列与删除确认文案。 [实施记录](#i11-02-implementation)
- **原拟实施范围**：按 §4.1 统一域名规则选择、EdgeOne TAG 清理、模拟结果及压缩提示的目标记录 ID。模拟执行单元的可读标签随 I11-08 交付。2026-12-09 用户确认仪表盘采用记录数文案，并授权实施剩余入口及同步文档。 [实施与验证](#i11-09-implementation)
- **实施时保留的合同**：`target_ids`/`target_id` 继续提交本地 ID；`TargetIdentity` 与物理归并逻辑不变；清理选项仍按物理身份合并、值取首条 ID、服务端扩展全部别名；`cleanupScopeDigest`/Step 5 复核、TAG 所有权、站点别名冲突、删除 409、未知 ID 400 全部保持；不新增 API 字段、不升 schema、不升配置包版本。
- **交付衔接**：先统一云资源标识和「目标记录 #N」，供 I11-02 的覆盖行、I11-06 的实例区块和 I11-08 的资源卡复用。若 I11-08 同批交付，模拟页只更新最终资源卡与目标记录明细；若 I11-09 单独先交付，再更新现有模拟页标签。
- **验收路径**：先以临时 fixture 断言各处标签和请求体，再跑现有 `npm run test:edgeone`、目标/清理相关 Go 定向回归；浏览器人工确认单记录、多记录、同资源跨地域、已解绑目标、删除重建和导入后 ID 变化六种场景；验收时同时记录「显示值」与「实际提交/清理范围」，确认显示改动没有改变后者。真实云清理仍按既有 TAG 清理安全门单独验收，不得用本轮 fixture 结果替代。

#### 回写核对

- 本轮结束时 `git status --short` 只有 ` M Issue11.md`；没有产品代码、测试、依赖、配置或数据库改动。
- `git diff -- Issue11.md` 中 I11-09 的差异为替换原条目并追加本节；同文件其他条目的研究记录是取证期间并行出现的既有改动，未回退、未覆盖；`git diff --check` 无输出。
- 本项没有 `git add`、`git commit`、`git push`、产品构建、部署或真实云操作；仓库外临时 fixture 不进入仓库。
- **提交摘要更正**：提交 `6b14b6f` 的摘要写「I11-01～I11-08 共 8 项」且未逐项提 I11-09，但该提交实际同时收录本节研究记录与裁决 A；差异见文首说明，不改写提交历史。

<a id="i11-09-repair-plan"></a>

### I11-09 修复方案复核（2026-12-09）

在干净的 `beta / 6d92b8b` 上对照前期研究、仓库外独立核验报告与现行代码。沿用方案 A，页面用「云产品 · 地域 · 资源 ID」标识实例或安全组，用「目标记录 #N」标识云资源管理中的一条本地记录。本地 ID 以当前配置返回值为准，删除重建或导入后随新记录更新。

| 入口 | 现状与实施范围 |
| --- | --- |
| 云资源管理、EdgeOne 站点绑定和覆盖 | I11-02 已提供 ID 列、目标记录标签和删除确认文案，作为对照验收入口。 |
| 模拟结果、EdgeOne 压缩 CIDR 明细 | I11-08 已把物理键转换为可读标题，并在资源卡内显示目标记录。I11-06 的实例测算已列出目标记录。两处沿用现有分组与结果结构。 |
| EdgeOne TAG 清理 | 下拉、预览和操作结果统一用云产品中文名、地域、资源 ID 和「目标记录 #2、#5」。每台实例或每个安全组保留一个选项。下拉继续提交现有代表 ID，预览和操作结果用各自响应的 `target_ids` 展示该次范围。已解绑但仍配置的资源继续可选。 |
| 域名规则 | 选择器、规则列表和删除确认使用同一目标标签，带地域和单个记录 ID。找不到目标时显示「目标记录 #N」。每条本地记录保留独立选项，空选仍适用于全部目标。 |
| Lighthouse 压缩提示与设置 | 在已有提示中用 GET 返回的 `target_ids` 展示同一实例共用设置的记录编号。沿用当前请求和「前往实例设置」链接。 |
| 仪表盘 | **2026-12-09 用户裁决**改为「目标记录 N 条」，沿用 `GET /api/targets` 列表长度。同一资源有两条配置时计两条。 |

实现范围限定在前端展示和对应回归。服务端继续按 `TargetIdentity` 扩展清理范围，沿用清理摘要、执行前复核和 TAG 所有权判断。规则和绑定接口继续使用本地整数 ID。验收同时断言页面文字、实际请求体和预览返回的范围，并覆盖跨地域、未绑定、安全组、旧 ID 被拒绝、删除重建和导入后显示新 ID。浏览器验收补测窄屏下包含多个编号的清理选项与预览。

本轮用编译后的当前组件复现了同一资源的两条记录在清理下拉合并、预览请求发送 `{"target_ids":[2]}`、替身预览展示记录 2 和 5，以及规则选择器的同资源与跨地域三项标签相同。目标列表刷新后的新 ID 也已在替身中复核。既有前端 EdgeOne、模拟、删除和仪表盘门禁共 87 项通过，既有清理、导入和物理资源归并 Go 定向回归通过。前期临时 Go 用例已移除，其中记录的具体 ID 序列未独立复跑。本轮为研究与台账更新，产品源码、真实浏览器和真实云清理留待实施验收。

<a id="i11-09-implementation"></a>

### I11-09 实施与验证（2026-12-09）

实施基线为 `beta / 6d92b8b`，工作树保留用户裁决及前一轮研究记录。用户授权按定稿实施并同步文档。

- `EdgeOneCleanup.vue` 的下拉继续每个物理资源一项，显示中文云产品、地域、资源 ID 和本地目标记录编号。请求沿用代表 ID。预览和结果分别使用各自响应的 `target_ids`。仍可选已解绑但保留配置的资源，服务端维持范围复核与原确认流程。
- `Rules.vue` 的选择器、列表和删除确认共用目标标签。列表找不到记录时显示「目标记录 #N」。空选择与提交的整数数组沿用原合同；清理和规则的下拉允许长标签换行。
- 绑定提示与实例设置显示设置适用的目标记录，取自原有压缩设置接口。仪表盘按当前列表显示「目标记录 N 条」。云资源管理、EdgeOne 逐目标覆盖、压缩 CIDR 明细和模拟资源卡沿用之前交付的编号展示。

生产改动限于前端。数据模型、配置包及后端接口沿用现有版本。正式组件回归同时检查下拉标签、请求体、刷新后的新编号、预览和操作结果保留各自返回的记录范围。Go 清理回归保护物理归并、未知 ID 拒绝、解绑目标和清理摘要。

- `make all` 通过，含前端生产构建、239 项前端测试、12 个 Go 包的非缓存 race 测试、`go vet` 与二进制构建。`git diff --check` 通过。
- Chrome 过程回归 `go test -tags=step16 ./tests/process -run '^TestBuild9S7Browser$' -race -count=1 -v -timeout=5m` 通过。在临时 SQLite 为同一 Lighthouse 实例配置两条记录，核对云资源管理的两个 ID、压缩设置提示、390 像素下完整的清理选项及预览。预览请求只发送代表 ID `1`，预览及结果显示「目标记录 #1、#2」，回环云端只确认删除一条规则。仪表盘显示「目标记录 2 条」。
- 本轮真实浏览器连接本地二进制和回环云替身，真实云、远端 CI、镜像发布及部署留待独立验收。
