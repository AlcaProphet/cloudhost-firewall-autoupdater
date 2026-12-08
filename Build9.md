# Build9 — EdgeOne 防火墙策略压缩与 TAG 清理构建追踪

> 2026-11-17 · 工作分支 `beta` · 建立台账时基线 `42c8a9797becf5e7ab2c576c3628b043ced5c4da`。
> 本阶段承接 Design6 的[第九节 Lighthouse 策略压缩](Design6.md#lighthouse-edgeone-compression)和[第十节 EdgeOne TAG 清理](Design6.md#edgeone-tag-cleanup)。Design6 第一～八节由 [Build8](Build8.md) 追踪，其中 Step 0～16 已达本地判据，[Step 17](Build8.md#step-17) 已开始。编码约束见 [AGENTS.md](AGENTS.md)。

[设计冻结](#design-freeze) · [执行规则](#execution-rules) · [进度索引](#进度索引) · [跨 Step 验收矩阵](#acceptance-matrix)

## 使用方式

按 Step 依赖推进。每步记录基线、改动、正式入口断言、反向用例和实际证据，满足收口判据后再勾选。按[设计冻结](#design-freeze)核对行为，按 Design6 第九、十节落实细节。分别记录本地替身、真实云、远端 CI 和发布结果。

<a name="execution-rules"></a>

### 执行规则与方案变更

1. **开工**　核对当前分支、HEAD、工作区、[AGENTS.md](AGENTS.md)、冻结条款、当步及其直接依赖的证据。存在依赖缺口时，记录缺口，继续可独立进行的只读核对或夹具准备。
2. **控制范围**　按当前 Step 的接线边界推进。压缩使用正式同步的增量写入路径，手动撤除使用独立的预览和确认，两者共用 Provider 的精确删除能力。
3. **处理偏差**　内部实现可按现有代码和 SDK 调整，以冻结行为作为验收标准。需要改变已确认行为或既有合同的，记录原规则、实际证据、建议修订和受影响 Step，将差异提请用户裁决。
4. **收口**　先跑当步定向验证，再按影响面跑相关门禁。用实际请求数和快照核对云操作，记录差异检查、实际通过和待验项。真实写入、确认、删除与发布按实际授权和环境执行。

### 阶段接线边界

| 阶段 | 本阶段产物 | 后续接入 |
|---|---|---|
| Step 1～2 | 实例配置与备份、纯压缩规划与风险计算 | Step 3 接入正式同步及 Dry Run。 |
| Step 4～5 | TAG 清理预览、条件删除与结果查询 | Step 6 接入 WebUI；可独立于压缩规划实施。 |
| Step 6～7 | 配置、绑定和清理交互；本地过程与云调用计数 | Step 8 使用真实测试资源补证。 |

```text
日期 / 分支 / 提交或工作树状态
实际改动文件与入口
命令 / 退出码 / 覆盖场景
反向用例 / 预期与实际结果
真实云、远端 CI 或发布证据 / 待补项
```

<a name="design-freeze"></a>

## 设计冻结与实施边界

本节记录 Build9 各 Step 的行为验收基线，包含 2026-12-08 已实施的预留量调整。[AGENTS.md](AGENTS.md) 是仓库的强要求文档。正式同步、TAG 归属、覆盖、确认和过渡保护继承 [Build8 的冻结合同](Design6.md#frozen-contract)。

### Lighthouse 策略压缩

| 冻结项 | 行为与通过标准 | 验收 Step |
|---|---|---|
| 适用范围与开关 | 适用于 Lighthouse 的 EdgeOne IPv4 允许规则。指向同一物理实例的目标记录与绑定站点共用设置。未配置实例、reset 和 v3/v4 导入默认关闭。已保存设置跨重启保留。绑定时提示状态、配额和额外放行风险，启用由实例设置显式保存。 | [1](#step-1)、[6](#step-6) |
| 常态配额 | 默认预留 4 条，可设 0～100，0 表示不预留。开启压缩时 EdgeOne 和 DDNS 共享 `100 − 预留量` 的常态上限。完整 S0 的所有占用逐物理行计一次，EdgeOne 新增预算为 `max(0, 100 − 预留量 − S0 规则数 − 同轮其他新增)`。已有 8 条、其他新增 0、预留 4 条时，可新增 88 条。 | [2](#step-2)、[3](#step-3) |
| 换版借用 | 常态预算不足时，仅覆盖已观察待更新版所需的 EdgeOne 增量可借用。先验证 `S0 + 实际新增 ≤ 100`，再按同一待更新指纹推演生效及安全清理。预计能回到该实例常态上限才准入，计划删除仍计入写入峰值。预留 4 条时，预计清理后 96 条可借用，97 条或证据不足则阻断。 | [2](#step-2)、[3](#step-3)、[7](#step-7) |
| 无损与有损 | 先做无损 CIDR 合并。协议、动作、TAG 和授权集合一致时可合并离散端口。无损方案无法满足容量时，在现有安全条件下联合寻找额外 IPv4 最少的合规方案。旧残留计入风险，手工放行零抵扣。全端口和 ICMP 禁用有损扩张，双开时有损候选须通过本轮完整 DNS IPv4 检查。 | [2](#step-2)、[3](#step-3) |
| 增量写入与确认 | 以完整 S0 规划并使用版本保护，版本冲突后重读重算。按协议端口用 S1 证明原始回源需求全覆盖，整批删除前验证移除候选后覆盖仍成立，删除后以 S2 重建证明。S1 缺覆盖时零删除和零确认，S2 缺覆盖时零确认。只有全部绑定目标取得同轮有效证明且 TEO 重查一致时才按既有合同确认。 | [3](#step-3)、[7](#step-7) |
| 生效、还位与退出 | 可信查询证明新版实际成为当前且网段吻合后，才释放相应旧版保护。安全清理后用回读确认是否恢复已配置的预留。关闭压缩后按精确表示与 100 条硬上限规划，按覆盖、容量和定位条件处理旧规则，未能收窄时显示残留。 | [1](#step-1)、[3](#step-3)、[6](#step-6)、[7](#step-7) |
| 只读模拟 | 同输入使用正式纯规划逻辑，展示实际占用、常态预算、共存峰值、预计清理后空位、额外地址和阻断原因。模拟的云增删、TEO 确认及正式运行状态写入均为零。 | [3](#step-3)、[6](#step-6)、[7](#step-7) |

v5 可往返恢复实例开关和规则预留量。SQLite 升级与旧 v5 导入沿用已保存的显式 IPv4 额度和默认 4 条预留，用户保存新设置后切换自动计算。原 Step 1～7 记录按当时实现阅读。 [Design6 压缩设计](Design6.md#lighthouse-edgeone-compression) · [预留量调整本地验收](#reserve-rules-local)

### EdgeOne TAG 手动清理

| 冻结项 | 行为与通过标准 | 验收 Step |
|---|---|---|
| 范围与授权 | 用户从已配置物理目标中选择一个、多个或明确选择全部。已解绑但仍配置的目标可选，别名合并。只读预览按当前 EdgeOne TAG 精确归属列出可删、跳过和未读项，安全组范围限于受管入站。一份确认只授权该次已预览且可定位的物理行。 | [4](#step-4)、[6](#step-6) |
| 执行准入 | 和正式同步及 TEO 确认串行，可在总暂停时显式发起。默认保持 EdgeOne 开关。若用户选择清理前关闭，先提交全局开关变更，失败则零删除。执行前重读快照并复核目标、TAG、凭据代次、版本或稳定定位及候选身份。无法验证的目标零删除，重复确认只返回既有状态或要求重新预览。 | [5](#step-5)、[7](#step-7) |
| 删除与取证 | 四平台云端调用限于规则读取及精确删除。Lighthouse 用同一快照的版本和整行原值，CVM 用同一快照的版本和入站索引，SWAS/ECS 用最新回读的唯一规则 ID。手动清理可撤除仍在用且已确认的范围，界面提示回源中断及可能自动重建。删除发出后撤销相关覆盖证据。每个目标分别报告确认删除、回读已不存在、残留和未明。所有所选目标可信回读且当前 TAG 零残留时才显示已清空。 | [5](#step-5)、[6](#step-6)、[7](#step-7)、[8](#step-8) |

### 实现取舍与证据边界

- 可随代码和实际 SDK 调整包内拆分、私有接口、候选数据结构、测试夹具与界面组件。v5 的具体编码、SQLite 布局、清理 API 的路径与任务标识形态仍按草案落地。冻结的是上面的行为、兼容结果与授权边界。
- Step 7 用本地替身、真实二进制和浏览器验收，Step 8 分别记录真实查写、实际生效、远端 CI 和发布证据。Step 17 的 88 条方案是隔离目标真实验收候选，保存样本的额外 IPv4 下界为 67,696,480。执行前以新快照重算并单独确认测试目标和额度。 [两阶段验收衔接](#build8-step17-link)

## 进度索引

- [x] [Step 0 文档与基线](#step-0)
- [x] [Step 1 实例配置、迁移与备份](#step-1)
- [x] [Step 2 压缩规划、物理容量与风险额度](#step-2)
- [x] [Step 3 正式同步、覆盖证明与模拟](#step-3)
- [x] [Step 4 EdgeOne TAG 清理预览](#step-4)
- [x] [Step 5 条件删除、同步互斥与回读结果](#step-5)
- [x] [Step 6 WebUI 配置、绑定提示与清理操作](#step-6)
- [x] [Step 7 本地端到端验收](#step-7)
- [ ] [Step 8 真实云验收与发布证据](#step-8)

**Step 7 本地验收（2026-11-23）**　Step 0～6 已提交，Step 5 为 `f173b72`，Step 6 为 `1c6598f`。从干净的 `beta / 1c6598f` 完成 Step 7 本地端到端验收：真实二进制／临时 SQLite／回环云服务、Chrome 浏览器、调用计数、受影响包 race 与完整 `make all` 通过；新过程专项两轮、Build8 Step 16 全部 12 项顶层过程回归和 4 组判别性反例通过。Step 7 测试与文档当时尚未提交或推送。Build8 Step 17 的真实只读及测算见[两阶段验收衔接](#build8-step17-link)。

**当前进度（2026-12-08）**　Step 7 原批次已提交为 `837c6c6`，纳入 `v3.0.5`。可配置预留量和自动风险计算随后实施于 `beta / 14a4f5e`，已通过本地验证。Step 8 部分通过，已有 `v3.0.5` 远端发布和 Lighthouse 当前版真实云证据。真实换版、关闭压缩后的自动收窄，以及 CVM、SWAS 和 ECS 的 TAG 实际删除待补。 [本地验收](#reserve-rules-local) · [Step 8 收口复核](#step-8-closure)

<a name="step-0"></a>

### Step 0 · 文档与基线

**输入与产物**　核对 Design6 两个新增章节、Build8 的已实施边界和 Step 17 当前证据，建立实施顺序、跨步矩阵及双向导航。

**Checklist**

- [x] 记录当前 `beta` HEAD 和开始时的工作区状态。
- [x] 建立 Build9 与 Design6 第九／十节、Build8 Step 17 的往返链接。
- [x] 核验步骤索引、依赖与状态，产品步骤保持待执行。
- [x] 将压缩、换版预留和手动 TAG 清理的冻结行为关联到对应验收 Step。

**证据**　2026-11-17，开始时工作区干净，`beta / 42c8a97` 相对本地 `origin/beta / 5512265` ahead 1。章节链接、依赖索引和文档空白检查通过。本步交付为实施台账。

<a name="step-1"></a>

### Step 1 · 实例配置、迁移与备份

依赖 Step 0。将压缩开关、额度及退出压缩的待复查状态接入现有实例配置和协调器。 [Design6 §9.1](Design6.md#lighthouse-edgeone-compression) · [Store](config/store.go) · [运行配置](config/runtime.go) · [目标 API](webui/api/targets.go) · [配置协调器](webui/api/coordinator.go) · [v5 配置包](webui/api/bundle_v5.go)

**实施与收口**　使用物理实例身份保存策略，多别名读写同一份值。校验 Lighthouse 平台和启用时的显式额外 IPv4 上限，支持 `0`。配额以常态预留 4 条计算。启用转关闭时持久化待复查状态，交由 Step 3 的可信回读结束。按草案引入 v5 配置包，严格按物理实例核对目标引用，保留 v3/v4 导入。业务配置和运行观察各走对应存储。

**Checklist**

- [x] 新库、旧库升级、reset 与 v3/v4 导入默认关闭。重启后恢复已保存设置。迁移或发布失败时，无部分提交。
- [x] 别名共享设置、其他实例独立。编辑资源身份和删除最后一个别名的行为按设计验证。
- [x] v5 往返保留策略，非法平台、重复身份、悬空引用、缺失额度及非法数值被拒绝，配置提交与运行时发布一致。

**本地实施证据（2026-11-17）**　新增 `lighthouse_compression_settings` / `lighthouse_compression_state` 两表，SQLite `user_version` 提升为 3；业务配置进入 `BusinessSnapshot`/`RuntimeConfig`，运行观察（待复查）单独存储且不进入 v5。实例 API 为 `GET/PUT /api/targets/{id}/lighthouse-compression`：全量替换、两个字段必填、额度 0～2^32、仅 Lighthouse；启用→关闭同事务写待复查，重新启用清空。目标改绑/删除最后一个别名在同一事务清理旧实例设置；`LoadBusinessSnapshotTx` 对悬空实例 fail-closed。v5 导出固定 `version 5`、顶层 `lighthouse_compression` 数组、只含已保存设置；导入严格接受 3/4/5，v5 校验非法平台、重复身份、悬空引用、缺失额度和非法数值，v3/v4 导入默认关闭；新增 `POST /api/config/import/preview` 只读预览。正式入口测试覆盖新库/旧库/reset/v3/v4 默认关闭、重启、别名共享/隔离、改绑与删除最后别名、显式 0、待复查持久化、迁移/保存/导入失败回滚、v5 往返与非法包、运行时发布一致性。命令：`go test ./config ./webui/api -run '^TestBuild9S1' -race -count=1`、`go test ./... -race -count=1 -timeout=20m`、`go vet ./...`、`go build ./...` 通过；`gofmt`/`git diff --check` 无输出。未执行真实云、浏览器、Docker 与远端 CI。


**核验修复（2026-11-17，基线 `beta / 7bf756c`）**　完整导入在原协调器事务内读取旧设置，并按物理身份与导入后的目标、设置对照处理待复查。同一实例从启用到关闭建立待复查，覆盖 v3/v4、v5 缺省或显式关闭；仍关闭的实例保留既有原因和时间。导入后重新启用或移除实例时清理状态。新本地目标 ID 不参与匹配。待复查仍为本机运行观察，完整 reset 和最后一个别名删除分别沿用既有清理规则。

正式 HTTP 回归覆盖导入版本、别名重建、原时间保留、重新开启和移除，并分别注入状态写入、删除失败，验证旧设置、旧状态、别名及发布次数回滚。

<a name="step-2"></a>

### Step 2 · 压缩规划、物理容量与风险额度

依赖 Step 1 的策略输入。建立按物理实例计算的纯规划程序。 [Design6 §9.2](Design6.md#lighthouse-edgeone-compression) · [目标规划](provider/plan.go) · [Lighthouse Provider](provider/tc_lighthouse.go)

**实施与收口**　保留站点原始 CIDR、协议、端口和来源归属，单独生成线格式。先做精确 CIDR 合并，只有授权集合、协议、动作和 TAG 一致时才合并离散端口。按 Lighthouse 可表达的格式及长度处理端口拆分。无损方案超额时按规则预算保留各组有损候选并联合选择，按协议端口分别取差集、跨端口去重计算额外 IPv4，核算旧残留、所有 S0 云端条目及本次实际新增的并存峰值。双开时按设计排除额外放行命中本轮 DNS 地址的候选。对输入次序、等价前缀和预算边界证明结果稳定。

**Checklist**

- [x] 精确合并前后地址集合相等，IPv4 与 IPv6、不同协议端口、不同 TAG 无串用。全端口和 ICMP 不走有损路径。
- [x] 测出零额度、等额、超额、预留耗尽、旧压缩残留及跨端口重复地址；手工放行不抵扣额外额度。
- [x] 用混合原有／DDNS／EdgeOne／IPv6 规则的 S0 验证每条物理行只计一次。S0 为 8 条、无其他新增时，常态 EdgeOne 可新增 88 条。达到 96 条时，普通 EdgeOne 和 DDNS 新增均受预留约束。换版从 96 条开始，验证实际新增 1／4 条的峰值为 97／100，需新增 5 条时零新增。
- [x] 多授权组同为 5 条的合成对照中，局部最优组合额外放行 5 个 IPv4，联合最优放行 3 个。风险额度为 3 时找到合规组合，额度为 2 时阻断。以小规模穷举对照候选裁剪、跨组风险去重与结果稳定性。
- [x] 对 DNS 输入不足、冲突及没有合规候选分别给出结果；以可复核的脱敏数据或等价夹具核对配额与地址计数。

**本地实施证据（2026-11-17）**　新增 `provider/compression*.go` 纯规划器：保留站点 current/next 原始 CIDR、协议、端口与版本来源；IPv4 无损 CIDR 合并、按精确授权集合分组、离散端口 64 字符装箱、range/discrete 分开、TCP+UDP 拆分；无损超额时生成有损覆盖并做跨组联合选择（小规模穷举，超 `MaxStates` 返回 `planning_incomplete`，不返回部分计划）；风险按协议端口差集后跨端口并集，旧残留计入、手工放行不抵扣；容量按 S0 物理行一次计数、常态 96、硬上限 100、固定预留 4，仅 pending 增量可借用且清理后须 ≤96。测试覆盖精确合并地址集合、IPv4/IPv6 分离、不同授权集合不合并、64 字符边界、全端口/ICMP 禁有损、零/等额/超额、跨端口重复、旧残留、手工零抵扣、DNS 不完整/命中/冲突、相反动作、S0 混合 8 行、S0=8 的 88/89、96 的 1/4/5 与 100 清理 3/4、5/3 联合选择与额度 3/2、取消/搜索上限、确定性，以及 Build8 样本 88/90/92 的容量关系。命令：`go test ./provider -run '^TestBuild9S2' -race -count=1`、`go test ./... -race -count=1 -timeout=20m`、`go vet ./...`、`go build ./...` 通过；`gofmt`/`git diff --check` 无输出。Step 2 尚未接入正式同步/Dry Run；S1/S2 的宽前缀 witness 消费、计划行保护和 Dry Run 字段留 Step 3。真实组合端口创建/回读/删除、100 配额错误与换版窗口留 Step 8。


**核验修复（2026-11-17，基线 `beta / 7bf756c`）**

- 按不重叠的协议端口区间比较规范 IPv4 授权集合，等价的 `/24` 和两个 `/25` 可合并离散端口。保留原始站点、版本、CIDR 和端口来源，记录每条物理行涵盖的原始端口部分。旧 TAG 的范围及全端口逐区间计风险，有效过渡保护按相同协议端口扣除，跨端口去重。
- 峰值按 `len(S0.Rules) + OtherNewRows + len(AddRows)`。其他来源新增先受常态 96 条约束，纯清理要求所有来源零新增。借用按候选校验当前与待更新新增，要求同一 S0 版本、非空且一致的待更新指纹，以及整批可释放行证据。按 S0 行验证 TAG、定位唯一性和重复项，保留候选仍用于待更新版的复用行。生成真实清理证据及正式回读取证归 Step 3。
- 前缀树保留同条数的不同覆盖，无损与有损均检查 S0 相反动作。有损额外检查完整 DNS 和扩张命中，全端口授权组只用精确覆盖。容量与证据通过后按跨端口额外地址数、最大连续段、物理新增行数和固定 CIDR 顺序选优。风险下界剪枝保留同分候选，生成与联合搜索共用状态预算，耗尽返回 `planning_incomplete`。
- 正式纯规划回归覆盖核验反例、逐候选借用、失效清理证据、重叠端口取证、5 条规则下的 5/3 地址联合选择，以及 255 个小样本独立穷举。218 个合成 CIDR 在 S0 为 8 行时，额外额度 132 找到 88 行候选，额度 131 阻断。这是合成夹具结果。Build8 真实网段的 88／90／92 条风险值沿用历史只读测算，按新快照复算留 Step 8。

**Step 1～2 本轮门禁**　`go test ./config ./webui/api ./provider -run '^TestBuild9S[12]' -race -count=5` 通过，共 44 项顶层专项。用临时 npm 缓存执行 `make all` 退出码为 0，前端 188 项、全仓 12 个 Go 测试包的非缓存 race、`go vet` 和产品构建均通过。首次使用默认 npm 缓存时因本机目录权限中止。Go 格式及差异检查通过。仓外 overlay 用 `7bf756c` 生产源码复现导入丢失状态、分段全端口少计新增、旧范围风险漏计、等价地址集未合并和漏选 DNS 安全候选。

本轮为本地工作树改动。正式同步、Dry Run、S1/S2 覆盖取证由 Step 3 验收，真实云、浏览器、Docker、远端 CI 和发布仍待后续步骤。

<a name="step-3"></a>

### Step 3 · 正式同步、覆盖证明与模拟

依赖 Step 2。把同一规划接入正式 attempt 和暂停态 Dry Run。 [目标执行](syncer/target.go) · [站点覆盖](syncer/site_coverage.go) · [EdgeOne 模拟](syncer/dryrun_edgeone.go) · [Build8 写入与回读](Build8.md#step-9)

**实施与收口**　完整 S0 计算实际提交峰值，版本冲突重新 Describe 和规划。S1 回读原始需求的完整覆盖，按协议端口证明缺一项即不能提交站点证明。自动删除仍按整行、过渡保护及版本门处理，若执行删除，以 S2 重建证明。关闭或收窄压缩时允许符合容量和覆盖条件的替换，残留如实回显。模拟返回物理条目数、峰值、额度、额外地址及阻断原因。

**Checklist**

- [x] 覆盖配额阻断、风险阻断、DNS 独立计划、版本竞争，以及旧规则和新规则并存。
- [x] 构造 S1 缺端口或前缀、另一 TAG 等价或相反动作导致覆盖不足，验证删除和 TEO 确认均为零。构造 S2 缺覆盖，验证 TEO 确认为零并保留实际增删计数。两条重叠规则各自可删但整批删除会失去覆盖时，只提交移除后仍有完整覆盖的子集。
- [x] 使用预留后核验待更新版覆盖，等实际生效才释放旧版保护。清理后可信回读验证是否恢复 4 条预留。核对换版期限、实际占用、未释放和容量阻断诊断，并覆盖同轮 DDNS 竞争、版本冲突和重启。
- [x] 峰值同为 100 条时，预计安全清理后为 96 条允许借用，为 97 条或回收证据不足时阻断借用。已可确认的旧规则释放只计入清理后的预算。注入删除失败或新并发规则导致实际仍高于 96 条，核对回读、重启后状态与普通新增保护。
- [x] 关闭后无新的压缩写入。满配额或过渡保护时展示待复查和残留，取得足够名额及可信回读后恢复。验证状态跨重启。
- [x] 正式与模拟使用同一输入得到同一计划；模拟的新增、删除、TEO 确认及运行状态写入均为零。

**初次实施记录（2026-11-17，基线 `beta / 006f675`）**　原批次后来提交为 `f7bd2f6`。新增 `provider/compression_runtime.go`：对 S1/S2 实际回读核验计划行与压缩 witness、按协议端口核验原始 IPv4 授权、计算实际额外 IPv4/风险、生成借用清理证据、在同一快照上选择“移除后仍完整覆盖”的整批删除子集；手工/另一 TAG 行不计压缩覆盖。新增 `syncer/compression.go`、`syncer/dryrun_compression.go`：正式 attempt 与 Dry Run 共用设置/待复查读取、base 站点过滤、同一压缩计划和容量判定；enabled 使用 96/4/100 合同，disabled 使用原精确表示与 100 条硬配额；S1 缺 witness 时零删除、零确认，S2 缺覆盖时零确认并保留实际增删计数；整批清理共享同一 S1 版本并复核剩余覆盖；关闭态仅在可信 S2 满足覆盖、额外 IPv4 为 0、总行数 ≤96 且无过渡保护时清除 `pending_review`。`syncer/target.go`、`syncer/site_coverage.go` 接入压缩证明与合并清理；`config/store_lighthouse_compression.go` 增加非事务状态读写；`run.go` 注入状态存储；`syncer/dryrun_edgeone.go`、`syncer/syncer.go` 返回 `execution_units[].compression`（物理占用、同轮新增、预算、峰值、借用、预计清理后空位、风险额度、额外 IPv4、阻断原因、残留和 `reserved_restored`），证据不足为 null，关闭态另给 `assumed=true` 测算。初版收窄路径在现有残留超额时停止清理，现行行为见下方核验修复。

本地测试：`TestBuild9S3*` 覆盖配额/风险/DNS 独立/版本竞争/旧新并存、S1 缺端口或整行、另一 TAG 等价、相反动作、S2 缺覆盖计数、整批重叠子集、借用 100→96/100→97、删除失败、并发新增清理、DDNS 同轮预算、关闭替换与 pending 清除、受保护/满配额残留、临时 SQLite 重启、压缩站点确认、正式/模拟同计划及 DryRun 零副作用。命令：`go test ./provider ./syncer ./config -run '^TestBuild9S3' -race -count=10 -timeout=20m` 通过；`go test ./... -race -count=1 -timeout=20m` 12 包通过；`make all` 退出码 0（前端 188 项通过、0 失败；Go 12 包 race、`go vet`、产品构建通过）；`gofmt` 与 `git diff --check` 无输出。本机 Go 1.27.3 darwin/arm64、Node 26.7.0；CI/Docker 固定 Node 24.21.0，本地前端工具链差异已记录。

边界：仅使用本地 Provider/TEO 替身、临时 SQLite 和正式入口；未执行真实 TEO/Lighthouse 写删、真实换版/生效、浏览器、Docker、远端 CI 或发布。真实组合端口、真实确认与清理、Step 17 样本复算留 Step 8，按实际授权执行。

<a name="step-3-review-fixes"></a>

#### Step 3 核验修复（2026-11-17）

实施前为干净的 `beta / f7bd2f6`，本地分支领先本地 `origin/beta` 两个提交。

| 核验项 | 修复与本地判据 |
|---|---|
| 来源和配额 | 一个来源到期时，新增和条件删除只准入相应 TAG。仅 EdgeOne 到期且 DDNS 覆盖完整时，实际只删除 EdgeOne 旧行，保留 DDNS 候选。已启用实例即使只配置 DDNS、没有可压缩站点，S0 为 96 条时仍为零新增。 |
| 回读取证 | S0、S1 和 S2 共用相反动作判定。仅在 S1 出现的 `ALL/空端口` 或 `TCP/空端口` DROP 触发零删除、零 TEO 确认。手工精确等价按既有功能 key 只读取证，和压缩混用时仅新增缺少的端口。另一 TAG 精确等价按冲突阻断重复新增。S2 缺覆盖时保留实际新增 4 条、删除 4 条及失败观测，TEO 确认为零。 |
| 收窄与关闭 | 已有超额时，常态容量内的替换须按协议、端口区间证明额外放行集合不扩大。覆盖完整时可直接安全纯清理，并在可信 S2 上复算。单名额回归将 `/28` 安全替换为 `/30`，最终额外 IPv4 为 2。关闭态以零额外放行为确认门槛，保护中的旧宽行仍额外放行 65,280 个 IPv4 时保留待复查，TEO 确认为零。待复查按可信 S2 的完整覆盖、零额外放行、实际行数 ≤96 及已知且无剩余过渡保护收口。 |
| 借用与释放 | 在同一 S0、候选和待更新指纹下，用既有过渡状态机推演生效后仍保留的保护。仅服务旧版的复用行计入符合条件的回收证据，仍需覆盖新版或其他站点、处在保护内或定位不唯一的行保留。临时 SQLite 场景从 96 条借用至 100 条，生效前零删除并确认一次，重启后读取新版成为当前，零新增、删除四条并回读 96 条。预计回到 97 条或历史保护导致只能回到 99 条时，实际零新增、零删除、零确认。 |
| 模拟与正式诊断 | 物理执行单元复用冻结快照、预检来源准入、规划及清理安全门。空快照即使有可执行新增计划，`coverage_ready` 仍为 false。站点输入不可用时压缩峰值和风险为 null。关闭态实际新增两条时，从同一 S0 重算的假设启用计划峰值为一条。`compression.current_extra_ipv4` 带回当前快照的风险证据。正式目标成功、阻断和失败事件附最后一次 attempt 的 `compression` 观察，分别呈现实际占用、规划峰值、保护范围、额度、读取阶段和阻断原因。 |

专项 `go test ./provider ./syncer ./config -run '^TestBuild9S[123]' -race -count=10 -timeout=20m` 在三个包均通过。将 12 组针对性回归放入独立的 `f7bd2f6` 基线副本，12 组均按行为断言失败。回归使用正式同步轮和 Dry Run 入口、本地 Provider/TEO 替身及临时 SQLite。使用临时 npm 缓存执行 `make all`，前端构建和 188 项行为回归、12 个 Go 包的无缓存 race 测试、`go vet` 与产品构建均通过。`gofmt` 和 `git diff --check` 无输出。

真实浏览器、Docker、真实云写删与换版、远端 CI 和发布归后续步骤。

<a name="step-4"></a>

### Step 4 · EdgeOne TAG 清理预览

依赖 Step 0。交付只读的删除候选和一次性确认关联。 [Design6 §10.1](Design6.md#edgeone-tag-cleanup) · [TAG 归属](internal/tag/tag.go) · [目标身份](config/edgeone.go) · [Provider 接口](provider/provider.go)

**实施与收口**　解析已配置目标清单，归并物理别名并支持仍已配置的解绑目标。完整规则快照按当前 `edgeone_tag` 归类，并在全快照检查定位歧义。以物理行计数，回显作用范围、可删、跳过和未读目标，以及共享目标在只读 DNS 解析下的潜在／已确认依赖。服务端预览标识关联 TAG、目标、凭据代次、快照版本或稳定定位及可删候选身份，并以范围摘要供 Step 5 识别配置变化、过期和重复提交。

**Checklist**

- [x] 同一快照混放合法前缀、相似 TAG、旧 TAG、DNS TAG、手工规则及多端口物理行，断言确切名单和条数。
- [x] 验证别名、全部已配置目标、空范围、未配置目标、缺定位或快照异常。安全组仅包含受管入站方向。
- [x] 预览零写入。配置变化、过期、重复提交所需的状态和拒绝原因可由执行接口识别。

**本地实施证据（2026-11-18）**　实施前 `beta / 7820d6c`，工作树与暂存区干净。新增 `provider/firewall_cleanup.go` 纯归类：只把 `tag.IsOwned` 精确匹配行纳入明细；Lighthouse 逐功能 key 在全快照检查唯一性，任一端口歧义跳过整行；CVM 核对非空、非负、可解析且全快照唯一的入站 `PolicyIndex` 与 `Version`；SWAS/ECS 核对非空且全快照唯一的 `RuleId`／`SecurityGroupRuleId`。CVM/阿里云允许同一功能 key 多行但稳定 ID 唯一时分别可删，不套用 Lighthouse 的 key 歧义规则。安全组读取仍只含受管入站。

新增 `webui/api/edgeone_cleanup.go`、`webui/api/edgeone_cleanup_preview.go` 与 `webui/api/deps.go` 路由：`POST /api/edgeone/firewall-cleanup/preview` 只接受 `target_ids` 或显式 `all:true`，拒绝空范围、未知目标、非正 ID、未知字段及 `all` 与 IDs 混用；按 `TargetIdentity` 归并全部别名，已配置但未绑定站点的目标可选。逐物理目标调用一次 `GetSnapshot`，返回平台、地域、实例／安全组、全部别名、站点绑定、完整物理行明细、匹配／可删／跳过／未读及原因。快照读取失败或不完整、凭据缺失按目标标记 `unread`；合法空快照仍按已读取返回零匹配行；全部未读时不签发预览标识。响应中的 `80,443` 只计一行，同时保留两个 canonical key。

DNS 依赖按用户确认的 A 方案：只读解析适用 DNS 规则，复用 `provider.PlanTarget` 生成可实施 desired key；对每个 key 统计完整快照中覆盖它的全部物理行，只有这些行**全部**进入本次可删集合时才标记 `confirmed`；DNS TAG、手工、外部或跳过行仍有覆盖时只标 `potential`，解析失败标 `unverified`，不阻塞预览。解析器使用现有 `dns.Resolver`，不写熔断器、不发事件。

预览标识为 16 字节随机值，仅存进程内存，TTL 10 分钟；范围摘要包含当前 TAG、DNS TAG、所选物理目标及全部别名、站点绑定、适用 DNS 规则和凭据指纹，`all` 模式还要求当前全部目标集合与预览时一致。Step 5 校验接口为 `Lookup`（只读状态）与 `Take(id, current RuntimeState)`（原子复核并消费）；拒绝原因固定为 `preview_not_found`、`preview_expired`、`preview_consumed`、`preview_config_changed`、`preview_invalidated`、`preview_unavailable`。配置变化后记录失效且不因配置恢复而复活；进程重启即丢失。Step 4 不实现确认受理、删除、同步互斥、关闭 EdgeOne 开关或结果查询。

测试命令：`go test ./provider ./webui/api -run '^TestBuild9S4' -race -count=10 -timeout=20m` 通过，共 9 项 Provider 顶层回归与 22 项 API 顶层回归（含子用例）。`go test ./provider ./webui/api -race -count=1 -timeout=10m`、`go test ./... -race -count=1 -timeout=20m`（12 包）、`go vet ./...`、`go build ./...` 均通过，以上命令退出码均为 0。使用临时 npm 缓存执行 `make all`，退出码 0：前端构建成功、188 项行为回归全通过、12 个 Go 包无缓存 race 通过、`go vet` 与产品构建通过；`gofmt` 与 `git diff --check` 无输出。

判别性反例共 13 组，均在仓外工作树副本上按行为断言失败：相似 TAG 前缀越界、按 key 数替代物理行、Lighthouse 只检查首个 key、CVM 只检查索引存在、阿里云只检查 ID 存在、按本地 ID 而非物理身份归组、空范围当全部、预览调用云写、`Take` 不消费、`Take` 不检查过期、摘要忽略 TAG、`all` 模式不复核目标集合、DNS 依赖只按单行而非整批最后覆盖。补测中发现 Lighthouse 初版只覆盖排序在前的 `443` 冲突；已补 `TestBuild9S4PreviewLighthouseMultiPortSecondKeyAmbiguity`，验证排序在后的 `80` 冲突同样使整行跳过，随后 `keys[:1]` 反例按行为变红。

边界：仅本地 Provider/TEO/DNS 替身与临时 SQLite，未执行真实云查询／删除、TEO 确认、浏览器、Docker、远端 CI 或发布。`npm ci` 报告 10 项 high 依赖审计提示，本轮未执行独立 audit 或升级。源码、测试与文档在当时尚未提交或推送；该 Step 4 批次后已提交为 `d414524`。

<a name="step-5"></a>

### Step 5 · 条件删除、同步互斥与回读结果

依赖 Step 4。 [Design6 §10.2～10.3](Design6.md#edgeone-tag-cleanup) · [同步引擎](syncer/syncer.go) · [Provider 接口](provider/provider.go)

**实施与收口**　受理确认后在同步引擎中串行执行，和已准入的正式轮／TEO 确认错开。只在用户明确选中时通过现有协调器关闭 EdgeOne 模块，失败时零删除。取得新快照，复核范围、TAG、版本及唯一定位后才下发，避免把预览后出现的规则纳入该次执行。Lighthouse 使用整行原值及 `FirewallVersion`，CVM 使用批量入站 `PolicyIndex` 及 `Version`，SWAS/ECS 使用该次回读的稳定 ID。手动删除发出后使相关目标的站点覆盖证据失效，保留 TEO 过渡和确认记录。结果查询区分云端确认计数、回读已不存在、残留和结果未明。

**Checklist**

- [x] 四平台核对实际删除请求。Lighthouse 多端口任一功能 key 歧义、版本变化、CVM 索引漂移、阿里云缺失或重复 ID 的目标不发送不安全的请求。
- [x] 验证重复确认、排队期间配置变化、在途同步、总暂停、服务退出与开关关闭失败。清理调用无新增和 TEO 确认。
- [x] 验证独立目标部分完成、分批失败、幂等不存在、超时与回读失败。仅在所选目标可信回读零残留时返回已清空，重复操作先重新预览。

**本地实施证据（2026-11-23）**　实施前为干净的 `beta / d41452416c98c442707146deca08c86b086ca266`，Step 4 已在当前历史中。新增 `syncer/maintenance.go` 与 `webui/api/edgeone_cleanup_execute.go`，扩展现有预览注册表和 Provider 纯复核能力；四个平台 `DeleteRules` 补记成功回包可用的 RequestId，不改原删除结果与自动同步安全门。

- **确认与结果入口**：`POST /api/edgeone/firewall-cleanup` 严格接受 `preview_id` 与显式布尔 `disable_edgeone`，不接受客户端 TAG 或删除定位。以预览标识原子关联一个操作；初次受理为 202，重复提交为 200 并返回原操作，不改变原关闭选项、不重复下发。预览失效返回 409 和固定原因；引擎未运行／停止或服务退出时拒绝新的受理。`GET /api/edgeone/firewall-cleanup/{operation_id}` 只读进程内任务，未知操作返回 404。任务状态为 `queued/running/completed/rejected`；`completed` 仅表示收尾，不代表清空。完成超过一小时的任务在后续新确认时机会式淘汰；重启后不恢复任务、不续删，须新预览。
- **串行与生命周期**：确认通过 `Take` 消费预览；Run 的唯一维护队列在已准入正式轮与 TEO 确认结束后执行，维护期间新轮及其他维护不并行写入。总暂停仍可维护，HTTP 请求 context 取消不传播到已受理任务。停止后不接受新任务，已排队任务在 Run 退出前记录拒绝终态；已交给 SDK 的请求及必要只读回读沿原预算收尾，后续批次逐次复核生命周期。等待使用正式平台冷却表（Lighthouse/SWAS 5s、CVM/ECS 200ms），等待与云调用均在配置锁及 SQLite 事务外；响应写出也不持任务锁。
- **范围与发送复核**：排队结束、限速后及每次删除交给 Provider 前，在协调器稳定区复核预览期限、TAG、目标／全部别名、站点与 DNS 范围、凭据指纹及 `all` 目标集合。观察到配置变化即锁存失效，配置恢复不能让该次授权复活。显式关闭时先由协调器提交 `edgeone_enabled=false` 并发布运行时，任一失败为整个操作零删除；默认保持开关。
- **四平台定位**：`provider.ValidateFirewallCleanup` 在执行完整快照上重新使用 Step 4 全快照唯一性判据，并限定已预览且可删的原行；腾讯版本不符、候选功能字段／归属或定位变化，整目标停止且零删除，不自动扩大授权或重试旧定位。Lighthouse 多端口任一 key 歧义整行保留，CVM 同版批量入站索引避免漂移；阿里云使用新回读的唯一稳定 ID。ECS 每批至多 100 行，每个后续批次先重新读取完整快照，核对剩余已授权行后再准入。预览后新出现的当前 TAG 行不进入删除请求。旧候选已消失不增加确认删除计数。同一合法 TAG 下的人类备注不参与候选身份；腾讯版本变化仍按版本门停止，实际请求使用执行快照的原值。
- **覆盖与回读**：每次手动删除交给 Provider 前撤销相应物理目标的 `roundCoverage`，站点覆盖标记 `manual_cleanup_revalidation_required`；其他目标证明、TEO accepted／unknown 指纹及过渡保护记录保留。所有已发送目标均在成功、失败或超时后读取完整快照。每目标独立回显 `confirmed_deleted`（仅云明确确认）、`absent_rows`（本次授权旧身份在最终快照已不存在，含执行前已消失）、`remaining_rows`（当前 TAG 全部物理残留，含跳过与预览后新增）、`readback_verified`、`outcome_unknown` 与原因。未可信回读的计数为 null；超时且提交候选仍可见为 unknown，回读已消失则解除未知但不虚增确认删除数。独立目标继续处理，部分批次的确认计数保留；只有全部所选目标可信回读且当前 TAG 零残留才令 `cleared=true`。

新增 16 项 `TestBuild9S5*` 顶层回归（含子用例），分别覆盖 Provider 真 SDK 回环请求／候选变化／备注独立、真实 Run 与 TEO 在途互斥、暂停与停止／冷却、覆盖撤销及确认／过渡保留、正式 HTTP 确认与只读查询、重复确认、配置变化与恢复、开关事务失败、未读目标、预览后新增、批次部分失败／重新核对、幂等不存在、超时回读与回读失败、受理请求取消。

最终验证：`go test ./provider ./syncer ./webui/api -run '^TestBuild9S[45]' -race -count=10 -timeout=20m` 三包通过；使用任务独立 npm 缓存执行 `make all` 退出码 0，前端构建及 188 项行为回归全部通过，全仓 12 个 Go 包无缓存 race、`go vet ./...` 和产品构建通过。`npm ci` 此次报告 0 vulnerabilities，未执行独立 audit／依赖升级；本机 Go 1.27.3 darwin/arm64、Node 26.7.0，CI/Docker 固定 Node 24.21.0 的工具链边界保持。受影响 Go 文件 `gofmt` 与 `git diff --check` 通过。

11 组仓外 Go overlay 反向变体均被行为断言拦截：忽略腾讯版本、扩大到未预览行、删除前跳过配置准入、删除前不撤销覆盖、允许未读目标报清空、维护回调改为并发、关闭失败仍继续、ECS 后续批次不复核、压掉超时未知状态、配置恢复后允许旧授权复活、把人类备注加入删除身份。每组均产生实际 `TestBuild9S5*` 失败，非编译失败或零匹配。

边界：只使用本地 Provider／TEO 替身、真 SDK 回环 HTTP 与临时 SQLite；本步未执行真实云查询／删除、真实 TEO 确认、产品浏览器、Docker、远端 CI 或发布。WebUI 清理交互留 Step 6，真实二进制／浏览器过程验收留 Step 7，真实云补证留 Step 8。该批次当时尚未提交或推送，后续已提交为 `f173b72`，作为下方 Step 6 的干净基线。

<a name="step-6"></a>

### Step 6 · WebUI 配置、绑定提示与清理操作

依赖 Step 1、3、5。 [资源管理](webui/frontend/src/views/Targets.vue) · [EdgeOne 页面](webui/frontend/src/views/EdgeOne.vue) · [模拟结果](webui/frontend/src/components/DryRunResults.vue)

**实施与收口**　在资源编辑提供实例开关及风险额度。站点选择 Lighthouse 时即时提示配额、开关状态、可能绕过 EdgeOne 直接访问源站和换版风险，提供查看模拟及前往实例设置的入口。清理操作显示目标范围、TAG、明细、回源中断与自动重建提醒，确认后回显每个目标的实际结果。

**Checklist**

- [x] 新绑定、改绑、多个实例、同实例别名及已有绑定的提示正确；保存绑定不会自动开启压缩。
- [x] 模拟明确区分有效计划、假设启用、未知容量和退出压缩残留。v5 导入预览展示显式开启的实例与额度。
- [x] 预览、确认、取消、重复点击及 HTTP 断开后的进度回读通过。关闭 EdgeOne 选项默认保持现值，并提示其对所有站点的影响。

**本地实施证据（2026-11-23）**　实施前为干净的 `beta / f173b72c0f5279e85dc359176666273dfd649967`，相对本地 `origin/beta` ahead 1，Step 1～5 均在当前历史。生产变更限定在前端源码与 DTO，不修改 Go 同步、Provider、存储、清理授权或 API 请求契约。

- **实例设置**：新增 `LighthouseCompressionEditor.vue`，在已保存且身份未改动的 Lighthouse 资源编辑中单独读取／保存实例开关与整数额度（0～2^32，显式 0 为无损）。读取失败禁止保存，启用须卡片式风险确认，回显物理实例、全部别名、绑定站点协议／端口与输入额度。设置独立保存；身份被编辑后须先保存目标，再读取对应物理实例设置。实例保存期间锁定目标编辑、关闭、删除与切换，未知保存结果提示重新读取。关闭后待复查时间及云端可能残留分别展示。
- **绑定提示**：新增 `LighthouseBindingHints.vue`，创建／编辑表单及已有站点卡片均按物理身份归并 Lighthouse，分别读取开关、额度和待复查；切换选择后丢弃过时响应，读取中／失败显示未知。提示 100 条硬上限、96 条常态上限／4 条预留、额外 IPv4 绕过 EdgeOne 的风险及换版共存风险。提供模拟入口及 `/targets?compression=<id>` 路由查询入口（由现有 hash 路由承载）直达实例编辑；保存站点只提交原站点 DTO，零压缩设置写入。
- **模拟与备份**：新增 `CompressionPreview.vue`，接入 `execution_units[].compression`，区分有效规划、关闭态假设启用与证据不足，展示物理占用、同轮其他新增、压缩新增、预算／峰值／借用、预计清理后空位、额度、当前／峰值额外地址、最大连续段、逐端口风险范围、物理规则、阻断与警告。null 明确未知，不当成零；待复查、残留和预留状态独立展示，单元数据不足时不显示已知峰值。设置页选择文件后先调用只读 `/api/config/import/preview`，通过后才开放确认；v5 列出明确开启的实例、共享别名数与额度，旧包说明默认关闭。预览和导入均发送同一原始 File，不重编码、不丢重复字段或改写字节；导出兜底文件名升级为 v5。
- **手动清理**：新增 `EdgeOneCleanup.vue`，选择物理目标或显式全部，保留已解绑目标；空选择零请求。卡片式确认展示实际 TAG、别名／站点、快照版本、可删／跳过／未读、规则明细和 DNS 依赖，提醒回源中断、共享安全组影响与可能自动重建。关闭 EdgeOne 选项默认不勾选、保持当前开关，明确影响全部站点；只提交 `preview_id` 与显式布尔 `disable_edgeone`。预览、受理和回读各有在途守卫；取消零受理、过期或配置失效须新预览。
- **恢复与结果**：受理后按操作 ID 每 2 秒只读回查（前次返回后再调度），离页清定时器且丢弃晚到响应；sessionStorage 仅保存原预览 ID／原关闭选项或操作 ID，刷新后已有 ID 只发 GET。受理响应断开且尚无 ID 时不自动重发，用户显式点击“核对受理结果”后用原 ID 与原选项幂等核对。已登记但维护队列拒绝的 503 保留操作 ID 供查询，未受理的 503 可重新预览；重启／淘汰后的 404 提示新预览，不续删。逐目标区分确认删除、回读已不存在、当前 TAG 残留、未知与未验证，只有服务端 `cleared=true` 才显示已清空；`completed` 不等同清空。浏览器存储不可用时当前页面仍可回读，跨页面恢复依赖存储可用。

验证：`npm run build` 和前端统一入口通过；新增 `build9-step6.test.mjs` 19 项专项，以及真实请求封装的 503 操作 ID 回归，全部前端共 208 项。旧测试仅适配新增子组件依赖、v5 文件名、保存锁与只读导入预览接线，原有行为断言保持。使用任务独立 npm 缓存执行完整 `make all`，退出码 0：真实 `npm ci`／类型检查／Vite 构建、208 项前端回归、`go vet ./...`、全仓 12 个 Go 包 `-race -v -count=1`、产品构建全部通过。`npm ci` 报告 0 vulnerabilities；未升级依赖或执行独立 audit。末次文案／类型整理后另执行前端统一构建测试及产品重建；`git diff --check` 通过。

8 组仓外源码副本反向变体均触发实际 `B9S6` 行为断言失败：移除确认在途守卫、重试改用当前关闭选项、未知计数伪装为零、允许过时绑定读取回写、绕过启用确认、导入预览误接为写入口、以 completed 冒充清空、未知容量伪装为零。未以编译失败或零匹配登记反例通过。

证据边界：专项执行真实 SFC 脚本与模板，网络、计时器和 sessionStorage 使用本地替身；完整 Go 门禁包含既有 SDK 回环、临时 SQLite 和默认进程回归。本步没有执行产品真实浏览器、真实网络断开、四云查询／写删、真实 TEO 确认、Docker、远端 CI 或发布；这些不由本地前端回归外推。真实二进制／浏览器过程及调用计数留 Step 7，真实云补证留 Step 8。该批次当时未提交、推送或部署，后已提交为 `1c6598f`，作为下方 Step 7 的干净基线。

<a name="step-7"></a>

### Step 7 · 本地端到端验收

依赖 Step 3、5、6。沿用 [Build8 Step 16](Build8.md#step-16) 的独立进程包、临时 SQLite、回环云服务与真实浏览器。测试端点按现有接线注入。 [进程测试目录](tests/process/) · [Makefile](Makefile)

**收口判据**　以同一真实二进制完成配置、绑定、只读模拟、正式压缩、关闭后收窄、手动清理和后续同步，核对 HTTP、SQLite、调用日志以及行为状态。独立夹具覆盖四平台的精确删除。跑受影响包 race、全仓门禁与前端测试；各证据记录实际执行结果。

**Checklist**

- [x] 覆盖现有 DNS-only、EdgeOne-only、双开冲突、自动确认去重与过渡保护门。
- [x] 在有容量和无容量两种对照中验证开关、端口回读、风险峰值、旧规则保护和残留提示。
- [x] 核对清理预览到单次确认、正式轮互斥、部分失败、删除后回读和自动重建条件，验证云调用计数。

**本地实施证据（2026-11-23）**　实施前为干净的 `beta / 1c6598fcbe1dd62f5e7822a0d43497733b0947a4`。新增 `tests/process/build9_step7_process_test.go`、`build9_step7_browser_test.go` 和 `testdata/step7/` 脚本／说明；沿用独立 `step16` 标签、当前源码正式入口构建、链接期回环端点及隔离 SQLite。生产代码、依赖、部署接口、默认 Make／CI 接线均未修改。

- **配置、绑定与有损压缩**：同一真实二进制通过 HTTP 创建站点绑定，确认保存绑定后实例仍默认关闭；显式保存开启及额度 2 后，Dry Run 在 95 条手工规则上将两个离散 IPv4、TCP `80,443` 规划为一条 `203.0.113.0/30`，峰值 96，跨端口去重额外 IPv4 为 2。核对模拟零增删、零同步日志、零正式轮次推进；正式轮真实 SDK 发送一次新增、零删除，回读一条组合端口物理行，SQLite 同步日志 `added=1`。总暂停后用原二进制／数据目录重启，实例开关及额度保留。
- **关闭、满额和收窄**：把云替身补至 100 条后关闭压缩，HTTP 与 SQLite 均保留 `pending_review`；正式轮零增删、旧 `/30` 保留，模拟显示残留。外部释放七条手工行后，关闭态按原精确表示先新增四条（两地址×两端口），再删除一条旧压缩行，最终可信回读为 96 条、零有损残留，HTTP 与 SQLite 的待复查标记清除。随后在同一二进制／数据目录内暂停并手动清理这四条精确规则，可信回读为 92 条；恢复正式同步只重建四条、回到 96，完成从配置到后续同步的全流程。实际动作顺序由替身日志核对。
- **端口与确认门**：S1 仅回显 `80`、缺失 `443` 的反向输入使目标 failed；已确认新增计数保留，零删除／零 TEO 确认、旧规则保留。下一轮完整回读恢复后确认一次，后续同指纹不重复确认，过渡保护期间零删除。测试等待来源 `LastCompletedAt` 再断言 TEO 终态；目标 `LastSync`／轮次汇总先于确认发布，不能用作确认完成信号。
- **借用、实际生效与还位**：96 条起步（92 条手工＋4 条旧版），待更新版新增四条时模拟峰值 100、借用 4、预计生效清理后 96；正式一次新增四条、零删除、确认一次，当前旧版四条仍在。原二进制重启且 TEO 替身查实新版成为当前后，零新增、一次精确删除旧版四条、最终 96，过渡记录清除且确认不重发，模拟回显预留已恢复。对照为 93 条手工＋3 条旧版，同样 96 起步／预计峰值 100，但新版生效后只能降至 97，正式 partial、零增删／零确认。
- **手动清理与重建**：总暂停时只读预览当前 TAG，保留 `[edgeone]foo`、DNS TAG 与手工行；一次确认返回操作 ID，重复确认（即使提交相反关闭选项）只返回原操作和原选项。清理只删除已授权的一条组合端口行，逐目标确认删除 1、回读不存在 1、残留 0，零 TEO 查询／确认、零新增。保持 EdgeOne 开启并恢复正式轮后重建一次；再次清理并明确关闭 EdgeOne，开关落库，恢复和手动触发不重建。
- **互斥与部分失败**：两个目标均取得覆盖后阻塞真实 TEO 确认 HTTP；此时清理确认只入队，GET 仍为 queued 且零删除。释放确认后唯一 Run 顺序维护，第一个目标一次删除两条、可信回读零残留；第二个目标一次删除权限失败、回读仍残留两条，整体 `cleared=false`。成功目标计数保留，两个目标各一次新增／一次删除尝试，TEO 总确认一次，SQLite accepted 过渡记录仍保留。
- **真实 Chrome**：Chrome `158.0.8127.36` 的真实页面完成绑定风险提示→实例设置入口→取消启用确认→双击保存（实际 PUT 一次）→模拟峰值／风险／规则展示→清理预览取消→双击确认。通过 CDP 在服务端受理后的响应阶段制造 `ConnectionReset`，浏览器确实看到请求失败且不自动重发；刷新保留原预览，用户显式核对原操作，再刷新只发 GET。全程两个确认 POST（首次＋显式幂等核对）、云端删除一次，最终逐目标结果为可信回读零残留，开关已关闭；无未捕获页面异常。截图核对了设置、模拟和清理结果，路径见[复跑说明](tests/process/testdata/step7/README.md)。浏览器网络错误为本地 CDP 注入，不外推真实代理／公网故障恢复。

**夹具补齐**：旧 Lighthouse 替身未处理 `Offset/Limit`，满 100 条会重复第一页并触发快照查询次数上限；现按请求分页，满页后有合法空尾页。新增指定回读端口缺失和删除权限失败场景，仅在测试标签内生效。旧 Step 16 从 v5 导出构造合法 v3 包时同步移除 `lighthouse_compression`，修正测试输入，严格拒绝未知字段的生产契约保持。原浏览器脚本导出共享 CDP 帮助函数，直接运行时的 `ui/edge` 场景仍完整回归。

**命令与结果**（全部退出码 0）：

```sh
go test -tags=step16 ./tests/process -run '^TestBuild9S7' -race -count=2 -v -timeout=8m
go test -tags=step16 ./tests/process -run '^TestBuild9S7CompressionLifecycle$' -race -count=2 -v -timeout=3m
go test -tags=step16 ./tests/process -run '^TestBuild9S7Borrow' -race -count=2 -v -timeout=3m
go test -tags=step16 ./tests/process -run '^TestBuild9S7Browser$' -race -count=1 -v -timeout=4m
go test -tags=step16 ./tests/process -run '^TestStep16' -race -count=1 -v -timeout=15m
go test ./provider ./syncer ./webui/api -run '^TestBuild9S[345]' -race -count=3 -timeout=20m
NPM_CONFIG_CACHE=/tmp/fwalizer-b9s7-npm-cache make all
```

新专项共 6 项顶层测试，借用含两个对照子场景，全部两轮通过（143.962s）；最后将同一二进制流程延伸至收窄后清理／重建，定向 race 两轮通过（38.299s）；借用阻断对照补强至同峰值 100／预计清理后 97 后也另定向 race 两轮通过，浏览器断网／恢复及截图整理后再定向 race 一轮通过（17.737s）。Build8 Step 16 全部 12 项顶层测试（含两项真实浏览器）通过（204.347s），覆盖 DNS-only、双开冲突、单侧继续、unknown 只读复查、自动确认去重、跨重启保护／生效清理与在途 SIGTERM。受影响三包专项均通过；四平台精确删除沿用 `TestBuild9S5FourPlatformDeleteWire` 独立真 SDK 回环夹具，核对 Lighthouse 整行原值／版本、CVM 入站索引／版本、SWAS RuleIds 与 ECS SecurityGroupRuleId，定位／版本漂移及超时／回读失败等由既有 S4/S5 回归覆盖，与 Lighthouse 产品过程证据分别记录。

最终完整 `make all` 通过：真实 npm 安装／类型检查／Vite 构建、前端 208 项、全仓 12 个 Go 包 `-race -v -count=1`、`go vet ./...` 和产品构建；npm 安装报告 0 vulnerabilities，未独立 audit 或升级依赖。本机 Go 1.27.3 darwin/arm64、Node 26.7.0；`-race` 覆盖 Go 测试进程和回环服务，产品子进程沿用正常 `go build`。受影响 Go 文件 gofmt、两份浏览器脚本 `node --check` 与 `git diff --check` 通过。

4 组仓外 Go overlay 变体由新增过程测试按实际行为拒绝：放宽 TAG 前缀、常态上限改为 100、绕过预览到操作的幂等关联、部分目标残留时仍报清空。每组均触发相应 `TestBuild9S7*` 断言失败，不以编译失败、Skip 或零匹配登记通过；变体只进入临时构建，未改仓内生产源码。

**证据边界**　原批次使用本地回环 TEO／Lighthouse、四平台 SDK 替身、临时 SQLite 与真实 Chrome。原测试及文档已提交为 `837c6c6`。真实云、远端 CI 与镜像证据见 [Step 8](#step-8)。

<a name="reserve-rules-local"></a>

#### 2026-12-08 · 可配置预留量与自动风险计算的本地验收

`beta / 14a4f5e` 将编辑项改为「预留防火墙规则数（条）」，默认 4，可输入 0～100。单条目标记录省略别名提示，多条记录指向同一实例时显示共用设置。绑定提示、模拟和 v5 导入预览同步展示预留量，模拟展示系统计算的额外 IPv4 数量与范围。

- SQLite `user_version` 由 3 升为 4。回归覆盖旧设置保留、显式 0 持久化、非法值拒绝和新旧 v5 往返。纯规划覆盖 0／2／3／4／5 条预留、扣除已有规则和同轮其他新增、换版借用边界，以及 218 个合成前缀在默认搜索预算内生成 88 条最优候选。
- 在同一份已有 95 条手工规则的回环快照上，预留 0 条时模拟新增两条精确规则、额外 IPv4 为 0。预留 4 条时模拟新增一条组合端口规则、峰值 96、额外 IPv4 为 2。模拟零写入，正式轮实测一次新增并回读，重启保留设置。Chrome 核对默认 4、可输入 0、确认取消零保存、单条记录文案及模拟风险展示。
- 修改后通过全仓 12 包 Go race、`go vet ./...`、`go build ./...`、前端构建及 208 项回归。独立命令 `go test -tags=step16 ./tests/process -run '^TestBuild9S7' -race -count=1 -v -timeout=8m` 通过，包含真实本地 Chrome、回环 TEO／Lighthouse 和临时 SQLite。`v3.0.5` 的真实云和发布证据对应早一版实现。 [复跑说明](tests/process/testdata/step7/README.md)

<a name="step-8"></a>

### Step 8 · 真实云验收与发布证据

对应功能通过 Step 7 的本地验收后，可开始该功能的真实云补证。使用已授权的测试站点与云目标，关联 [Build8 Step 17](Build8.md#step-17) 的真实证据。用新一轮只读查询确认实际端口、网段、现有规则和剩余名额，再按明确范围执行。整步收口时逐项记录两项功能及外部待补项。

**Checklist**

- [x] Lighthouse 用受控测试目标核验组合端口的真实创建、读取及带版本删除。记录原值、当前／待更新版本和 RequestId。
- [x] 在隔离实例用新快照复算 88 条候选，确认范围后验证当前版正式写入及回读覆盖。保留历史 67,696,480 个额外地址下界作为测算对照。
- [ ] 获取真实待更新窗口，核对新旧规则共存峰值、预留借用、站点确认 RequestId、新版实际生效、安全清理旧版及回读恢复预留。
- [ ] 在真实 Lighthouse 上核验关闭压缩后的精确补配、覆盖回读、旧压缩规则条件删除与待复查收口。
- [x] Lighthouse TAG 清理已取得前后快照、匹配规则、余留及实际删除 RequestId。
- [ ] 腾讯云 CVM TAG 清理待取得前后快照、匹配规则、余留及实际删除 RequestId。
- [ ] 阿里云 SWAS TAG 清理待取得前后快照、匹配规则、余留及实际删除 RequestId。
- [ ] 阿里云 ECS 已完成零候选回读，待在有可删测试规则的目标上取得实际删除与最终回读证据。
- [x] `v3.0.5` 已登记 revision、Actions、目标架构、镜像摘要及实物结果。

#### 2026-12-08 · KCS Aliyun 首轮实机验收

从干净的 `beta` 开始，本地 `origin/beta` 与 `v3.0.5` 均指向 `250498bb167b997b2a20f5576c0140e2722c4daf`。下列时间均为 UTC+8。

| 项目 | 实际结果 |
|---|---|
| 远端 CI 与发布 | `v3.0.5` 的 Docker Build & Publish 成功。作业包含前端构建和行为回归、两档依赖审计、Go 可达漏洞检查、编译、测试和 GHCR 推送。直接查询 `ghcr.io/alcaprophet/fwalizer:3.0.5` 得到 OCI 索引 `sha256:d0432e731b1019405c95839c6fe478a3f9b080562623b11f167587c3bf1a660f`，`linux/amd64` manifest 为 `sha256:e8a770ab6cca40c2a205306dff920f65b0e57977cf216097e119443f1fe6475a`。[Actions 47972806564](https://github.com/AlcaProphet/cloudhost-firewall-autoupdater/actions/runs/47972806564) |
| KCS Aliyun 容器 | `KCS_Aliyun_GZ_1` 的 `fwalizer` 于 10:49:29 启动。`docker inspect` 得到 `running / healthy`，经镜像代理拉取的 RepoDigest 与 GHCR 索引一致，OCI 标签为版本 `3.0.5`、同一完整 revision。实物为 `linux/amd64`、Alpine `3.24.4`、UID `1000`。容器回环 `/api/health` 与 `/api/health/operational` 都返回 `status=ok`，运行健康的 `reasons=[]`。 |
| 真实云只读模拟 | WebUI 模拟于 10:51:33 完成。EdgeOne 关闭且无站点绑定，运行口径为 DNS。5 个物理目标覆盖、数据均完整，10 项需求全部由现有 DNS TAG 满足，待新增、清理候选和错误均为 0。此结果覆盖 DNS 与云规则读取。 |
| EdgeOne 只读查询 | 对当前账号可见的付费站点（`ZoneId` 脱敏）通过腾讯云 API Explorer 运行 `DescribeOriginACL`。RequestId `24053e67-0013-44a0-becd-a9f196fccb15`，`Status=offline`，`CurrentOriginACL=null`、`NextOriginACL=null`、`L7Hosts=[]`、`L4ProxyIds=[]`。该站点当前无可供测算的网段、当前版或待更新窗口。Build8 Step 17 的 312 个 IPv4 和 67,696,480 个额外 IPv4 下界仍为历史样本。[腾讯云查询接口](https://cloud.tencent.com/document/product/1552/120408) |
| TAG 预览与零候选回读 | `[edgeone]` 的全部已配置目标为 4 个 Lighthouse 和 1 个 ECS。首次预览 0 可删、0 跳过、0 未读。按该零候选预览确认，保持 EdgeOne 开关，操作 `1bfcb8d07229f97d6c57b33e5c53e0f8` 于 10:53:04–10:53:20 完成。WebUI 显示已清空，正式结果 API 返回 `completed / cleared=true`。每个目标均为 `readback_verified=true`、`authorized_rows=0`、`requests_sent=0`、`confirmed_deleted=0`、`remaining_rows=0`。再次只读预览得到下表相同的规则数和版本。 |

| 平台与本地目标 ID | 预览前后保留规则数 | 预览前后快照版本 | 命中 EdgeOne TAG／实际删除 |
|---|---:|---|---|
| Lighthouse 1 | 8 → 8 | `189` → `189` | 0／0 |
| Lighthouse 2 | 13 → 13 | `115` → `115` | 0／0 |
| Lighthouse 3 | 12 → 12 | `105` → `105` | 0／0 |
| ECS 4 | 7 → 7 | API 预览无版本号 | 0／0 |
| Lighthouse 5 | 7 → 7 | `50` → `50` | 0／0 |

**首轮待补**　需要已启用源站防护的测试站点及指定的隔离 Lighthouse 目标，才能以新快照复算 88 条候选，核对风险额度并验证组合端口真实创建、回读、带版本删除及压缩后的覆盖与收窄。新版确认、实际生效和换版峰值还需要真实待更新窗口。四平台 TAG 实际删除需各自带可删除测试规则的目标和授权范围。首轮 Lighthouse 与 ECS 仅验证空 TAG 回读，CVM 与 SWAS 未配置，均无删除 RequestId。

#### 2026-12-08 · 指定站点与 Lighthouse 目标复验

用户指定 `kyleworks.com`、上海 `lhins-3j99jcrw`、`TCP 80,443`，随后确认可临时应用复算后的 88 条候选，验收回读后撤除测试新增规则。

| 项目 | 实际结果 |
|---|---|
| TEO 当前版 | API Explorer 以控制台身份查询成功。RequestId `c85d6754-4f01-44f3-a258-d1041c0b0885`，`Status=online`，当前版 `gaz-0.0.5-20261130`，`IsPlaned=false`，`NextOriginACL=null`。同版控制台公开网段为 272 个 IPv4、178 个 IPv6。本次测算和写入确认范围为 IPv4。 |
| Lighthouse 实测前快照 | `DescribeFirewallRules` 读到 8 条、`FirewallVersion=189`，RequestId `f3936e0d-e38f-4952-972a-d1cf77129379`。 |
| 组合端口真实创建与回读 | API Explorer 按版本 `189` 新建且仅新建文档保留地址 `192.0.2.73/32` 的 `TCP ACCEPT 80,443` 测试行，描述为 `[edgeone] Build9 Step8 20261208 test-only`。创建 RequestId `25bc8a32-e64e-4d1f-9001-e80b93814d78`。独立回读 9 条／版本 `190`，云端端口原值为 `443,80`，仍是一条物理行。回读 RequestId `4edc00e0-8b59-43a9-bc46-891e88b85a69`。 |
| Lighthouse TAG 实际删除 | v3.0.5 仅预览目标 1，显示版本 `190`、可删测试行 1 条、其他保留 8 条。确认执行 `ba61fb48b2968a04b189ae7bf0dc0402`，`requests_sent=1`、`confirmed_deleted=1`、`absent_rows=1`、`remaining_rows=0`、`readback_verified=true`。Lighthouse 正式 Provider 按回读的端口原值和快照版本删除，容器日志记录 RequestId `c8e3c303-5ea5-4bf2-9a42-a4e92fa9a446`。独立回读恢复 8 条／版本 `191`，RequestId `2155de14-50b6-492a-a855-d9b008df9078`。本项已取得 Lighthouse 实际删除证据，CVM、SWAS、ECS 的实际删除仍待补。 |
| 88 条候选复算 | 使用版本 `191` 的目标现有占用、当前 IPv4 网段及两条已覆盖的 DNS 地址。独立前缀测算与 `v3.0.5` 纯规划器一致，无损需 208 条。有损计划 88 条，每行 `TCP 80,443`，544 项原始授权见证，计划峰值 96，保留 4 个名额且借用 0。两端口合并去重后额外 24,056,800 个 IPv4，最长连续额外段 1,459,968 个地址，候选最宽前缀为 `/10`。用该精确额度和 `2^32` 两档得到相同结果，未使用历史样本代替本轮输入。 |
| 实机正式 Dry Run | 在 KCS Aliyun 用相同 v3.0.5 镜像和隔离 SQLite 启动回环临时实例，仅保留目标 1 和适用的两条 DNS 规则。总同步暂停。Lighthouse S0 读取 8 条成功，DNS 数据完整。FWAlizer 原 CAM 凭据查询 TEO 被拒，`AuthFailure.UnauthorizedOperation`，RequestId `cfcb7312-7a54-4a6c-861f-0195f4c5ed78`。比对已保存的密钥标识后确认其归属 `AutoLighthouseFirewallUpdateTool`（CAM 子用户 `26144808`），该子用户现有关联策略仅为 Lighthouse。Dry Run 显示 `data_unavailable`、`snapshot_incomplete`、新增计划 0。此时正式同步仍暂停，88 条候选尚未写入。当前版覆盖实测需该子用户获得站点级 `teo:DescribeOriginACL`。[腾讯云 CAM 授权粒度](https://cloud.tencent.com/document/product/598/99327) |

权限被拒的临时实例在 `enabled=false` 且 `last_round=null` 时停止，容器及隔离 SQLite 已移除。当时主实例复核 `status=ok`，总同步和 DNS 启用，EdgeOne 关闭且站点列表为空，目标 1 压缩关闭、额度 0、无需复查。

#### 2026-12-08 · 补权后当前版正式写入与撤除

用户已补 CAM 授权并要求继续。KCS Aliyun 再次使用相同 `v3.0.5` 镜像、回环端口及独立 SQLite 创建临时实例，仅配置 `lhins-3j99jcrw` 和该目标的两条 DNS 规则。实例压缩额度设为本次确认值 24,056,800。下列时间均为 UTC+8。

| 项目 | 实际结果 |
|---|---|
| 写入前正式 Dry Run | 临时实例总同步暂停。DNS 和 EdgeOne 数据完整，预检 `clear`，无地址冲突。当前版 `gaz-0.0.5-20261130`，无待更新版。基线只读云快照版本 `191`、8 条原规则、`[edgeone]` 匹配 0。产品模拟确认常态预算 88、新增 88、其他来源新增 0、峰值 96、借用 0、额外 24,056,800，无阻断。 |
| 单轮正式同步 | 11:29:32 完成，1 个目标发生变更，确认新增 88、删除 0、失败 0。持久化同步日志显示首次尝试的 S1 范围完整、无法实施 0、自动清理候选 0。正式站点查询 RequestId `a2e8b5a4-a592-48db-aef9-f25faf36fb0d`。腾讯云操作审计确认 11:29:31 的 `CreateFirewallRules` 由 `AutoLighthouseFirewallUpdateTool` 对指定实例发起，RequestId `af0fcf7e-aed4-4a0d-830c-fc64d61c91bb`。 |
| 写后覆盖 | 暂停临时实例后读取版本 `192` 的云快照。96 条物理规则中，88 条 `[edgeone]` 规则按 CIDR、协议、端口集合和描述与已确认计划逐条匹配，其他规则 8 条。独立归并实际云 CIDR，确认 TCP 80 和 443 均覆盖当前版全部 208 个归并网段，额外地址仍为 24,056,800。站点状态接口在暂停后显示 `no_coverage`，暂停发布新配置会清空上一代运行时覆盖证明。该接口读数采集于暂停后，覆盖验收依据为同步 S1 日志与独立云快照。 |
| 手动撤除与最终快照 | 仅撤除已与计划逐条匹配的 88 条。操作 `69b277f0a67592dfbc969e69e2797970` 于 11:29:38 完成，`requests_sent=1`、`confirmed_deleted=88`、`absent_rows=88`、`remaining_rows=0`、`readback_verified=true`。产品日志与腾讯云操作审计的删除 RequestId 一致，均为 `2dd264b7-cb05-4ae5-ac46-d8e93291a363`。独立 `DescribeFirewallRules` RequestId `b586f242-2def-4650-8bed-5e92a6d95650` 读到版本 `193`、8 条、EdgeOne TAG 零残留。与版本 `191` 的原 8 条逐字段一致。 |
| 实机收尾 | 临时容器和隔离 SQLite 已移除。主实例返回 `status=ok`，总同步与 DNS 启用，EdgeOne 关闭且站点列表为空，目标 1 压缩关闭、额度 0、无需复查。CAM 授权由用户添加，实测已生效。 |

当前版真实压缩写入、回读全覆盖和验收后手动撤除通过。正式轮未遇到待更新版，保留位借用、换版确认、新版实际生效、自动收窄及旧版自动清理待补。CVM、SWAS 和 ECS 的实际 TAG 删除仍待指定测试资源。 [腾讯云操作审计](https://console.cloud.tencent.com/cloudaudit)

<a name="step-8-closure"></a>

#### 2026-12-08 · 收口复核

**结论为部分通过，进度索引保留未完成。** 实测时 `NextOriginACL=null`。规则从 8 条增至 96 条证明当前版压缩写入和覆盖，随后经独立手动清理回到 8 条。真实新旧版共存、确认、生效与还位仍需待更新窗口。关闭压缩后的自动收窄，以及 CVM、SWAS、ECS 的实际删除，仍需对应的真实云证据。

只读复核确认 Actions 运行 `47972806564` 成功，`v3.0.5` 指向 `250498b`，GHCR OCI 索引及 `linux/amd64` manifest 摘要与实机记录一致。当前远端 `beta` 为 `14a4f5e`，按完整提交查询 Actions 无运行记录，现有实机验收和镜像发布证据均归属 `v3.0.5`。本次复核使用台账、GitHub Actions 和镜像索引，实机结果沿用上方当时记录。 [Actions 47972806564](https://github.com/AlcaProphet/cloudhost-firewall-autoupdater/actions/runs/47972806564)

<a name="build8-step17-link"></a>

## 与 Build8 Step 17 的验收衔接

| 已有证据或补验路径 | 台账归属 |
|---|---|
| 已确认真实 Describe；样本有 312 个 IPv4 网段及 8 条现有 Lighthouse 规则，精确聚合为 218 个 IPv4 CIDR。按 `80,443` 共用一条规则，只读测算压到 92 条至少额外放行 53,246,048 个 IPv4，预留 4 条时至少为 67,696,480 个。 | 保留在 [Build8 Step 17](Build8.md#step-17)，作为 Build9 规划和风险展示的输入。 |
| Build8 基础验收可使用现有策略能容纳并覆盖全部测试源站的目标，按原流程完成真实写入、回读、确认和生效。 | 继续记录在 Build8 Step 17，可与 Build9 本地实施并行。 |
| 若继续使用需要压缩才能容纳网段的 Lighthouse 目标，先完成 Build9 本地验收，再按实际额度和完整绑定执行真实写入。 | 压缩及手动 TAG 清理证据填 Build9 Step 8。一站多目标覆盖、确认和生效等共用证据可交叉引用，注明实际 revision、配置和 RequestId。 |

Build8 原有真实 DNS、待更新窗口及远端发布项目各按实际结果收口。Build9 的本地结果和真实查询按对应范围记录。

<a name="acceptance-matrix"></a>

## 跨 Step 验收矩阵

| 场景 | 关键断言 | 收口 Step |
|---|---|---|
| 旧库、旧包、物理别名；绑定一个或多个 Lighthouse | 默认关闭；同实例共享、其他实例独立；绑定出现风险提示并可继续保存。 | [1](#step-1)、[6](#step-6) |
| TCP 80/443 授权集合相同／不同；新旧规则同时占用配额 | 同集合时可合并物理行，不同集合保留各自授权并联合选候选。常态上限为 100 减预留量，预计安全清理后能恢复预留才可临时用到 100 条。 | [2](#step-2)、[3](#step-3) |
| 新增导致超额；回读缺端口或前缀 | 保留旧规则，阻断不安全写入或站点确认；模拟给出对应原因。 | [3](#step-3)、[7](#step-7) |
| 关闭压缩时无名额，随后释放容量 | 保持待复查并展示残留；只有可信回读满足覆盖、额度和过渡门才完成收窄。 | [3](#step-3)、[7](#step-7) |
| 清理混合 TAG、别名、过期预览与云端并发变化 | 仅精确匹配、已预览确认且唯一定位的物理行可进入删除请求。 | [4](#step-4)、[5](#step-5) |
| 独立目标部分成功、超时或回读失败 | 成功计数保留，残留及未知按目标可见；可信回读零残留才显示已清空。 | [5](#step-5)、[7](#step-7) |
| 真实测试目标及实际换版窗口 | 分别记录写删、回读、确认、生效和发布证据，留存两阶段关联。 | [8](#step-8) |
