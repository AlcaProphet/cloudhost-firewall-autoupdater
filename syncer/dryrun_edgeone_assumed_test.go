package syncer

import (
	"context"
	"errors"
	"net/netip"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/alcaprophet/cloudhost-firewall-autoupdater/config"
	"github.com/alcaprophet/cloudhost-firewall-autoupdater/provider"
)

func assumedDryRunSite(zone string, targetID int) config.EdgeOneSite {
	site := step8Site(zone)
	site.TargetIDs = []int{targetID}
	return site
}

func assumedDryRunState(t *testing.T, p *targetProbeProvider, dns, edge bool, sites ...config.EdgeOneSite) *RuntimeState {
	t.Helper()
	state := step8State(t, dns, edge, time.Hour, time.Hour, p, sites)
	state.Config.DomainRules[0].Targets = []int{p.TargetIndex()}
	return state
}

func TestDryRunAssumedEdgeOneMatchesEnabled(t *testing.T) {
	const current = "203.0.113.0/24"
	const pending = "198.51.100.0/24"
	fixedTime := time.Date(2026, 12, 8, 8, 0, 0, 0, time.UTC)
	for _, tc := range []struct {
		name, answer string
		dns          bool
		preflight    PreflightState
	}{
		{"双源无重叠", "192.0.2.10/32", true, PreflightStateClear},
		{"双源重叠保留规划", "203.0.113.10/32", true, PreflightStateOverlap},
		{"仅 EdgeOne", "", false, PreflightStateSingleSource},
	} {
		t.Run(tc.name, func(t *testing.T) {
			run := func(enabled bool) DryRunResponse {
				p := newProbeProvider(config.CloudAliECS, 1, step11Rule(current, "443"), step11Rule("10.0.0.0/8", "443"))
				site := assumedDryRunSite("zone-a", 1)
				st := assumedDryRunState(t, p, tc.dns, enabled, site)
				st.Config.SyncEnabled = false
				teo := &step8FakeTEO{snapshot: step11Snapshot("v1", []string{current}, "v2", []string{pending})}
				teo.snapshot.ObservedAt = fixedTime
				transitions := newStep10Store()
				protected := []netip.Prefix{netip.MustParsePrefix(pending)}
				transitions.rows[site.ZoneID] = step11Row(site.ZoneID, "v1", "v2", protected, nil, config.EdgeOneConfirmationUnknown, "")
				conflicts := &step8MemConflictStore{}
				s := step11Syncer(t, st, teo, transitions, map[string]string{"home.example": tc.answer})
				s.SetConflictState(NewAddressConflictState(conflicts))
				st.Breaker.SetThreshold(2)
				st.Breaker.RecordFailure("home.example")
				before := s.Status()
				coverage := s.RoundCoverage()
				rows := step12RowsSnapshot(transitions)
				events, unsubscribe := s.bus.SubscribeChan()
				defer unsubscribe()

				resp, err := s.DryRun()
				if err != nil {
					t.Fatal(err)
				}
				if resp.Simulation == nil || resp.Simulation.ActualEdgeOneEnabled != enabled ||
					resp.Simulation.AssumedEdgeOneEnabled == enabled || resp.Simulation.ValidBindings != 1 ||
					resp.Simulation.ConfiguredSites != 1 || resp.Simulation.DNSSource != "current" {
					t.Fatalf("simulation = %+v", resp.Simulation)
				}
				if enabled {
					if resp.Simulation.Mode != "current" || len(resp.Warnings) != 0 {
						t.Fatalf("打开态标识 = %+v warnings=%v", resp.Simulation, resp.Warnings)
					}
				} else if resp.Simulation.Mode != "assumed_edgeone" || resp.Simulation.Reason != "configured_edgeone_binding" ||
					len(resp.Warnings) != 1 || !strings.Contains(resp.Warnings[0], "当前关闭") {
					t.Fatalf("假设态标识 = %+v warnings=%v", resp.Simulation, resp.Warnings)
				}
				if resp.Preflight.State != tc.preflight || len(resp.ExecutionUnits) != 1 || len(resp.Results) != 1 {
					t.Fatalf("预检 = %+v, 执行单元/目标 = %d/%d", resp.Preflight, len(resp.ExecutionUnits), len(resp.Results))
				}
				unit := resp.ExecutionUnits[0]
				if len(unit.Sites) != 1 || unit.Sites[0].PendingVersion != "v2" || unit.PlannedAdd == 0 ||
					len(unit.CleanupCandidates) == 0 || unit.TransitionPeak != unit.CurrentRuleCount+unit.PlannedAdd {
					t.Fatalf("预览规划 = %+v", unit)
				}
				if !tc.dns && (len(resp.Results[0].Domains) != 0 || len(resp.Results[0].DNSErrors) != 0) {
					t.Fatalf("停用 DNS 被模拟: %+v", resp.Results[0])
				}
				describes, confirms := teo.counts()
				reads, creates, deletes := p.counts()
				if describes != 1 || reads != 1 || confirms != 0 || creates != 0 || deletes != 0 {
					t.Fatalf("TEO 查询/确认=%d/%d，防火墙读取/新增/删除=%d/%d/%d", describes, confirms, reads, creates, deletes)
				}
				conflict, _ := conflicts.GetAddressConflict(context.Background())
				if s.runtime.Snapshot() != st || st.Config.EdgeOneEnabled != enabled || len(s.edgeCache) != 0 ||
					!reflect.DeepEqual(before, s.Status()) || !reflect.DeepEqual(coverage, s.RoundCoverage()) ||
					!reflect.DeepEqual(rows, step12RowsSnapshot(transitions)) || conflict != nil ||
					st.Breaker.IsOpen("home.example") || len(s.targetNextStart) != 0 {
					t.Fatal("Dry Run 写入了正式状态")
				}
				st.Breaker.RecordFailure("home.example")
				if !st.Breaker.IsOpen("home.example") {
					t.Fatal("Dry Run 清除了 DNS 熔断进度")
				}
				select {
				case ev := <-events:
					t.Fatalf("Dry Run 发布事件: %s", ev.Type)
				default:
				}
				if !enabled && !tc.dns {
					dispatch := s.runScheduledRound(s.runtime.Snapshot(), false, true)
					describes, confirms = teo.counts()
					reads, creates, deletes = p.counts()
					if dispatch.EdgeDue || describes != 1 || confirms != 0 || reads != 1 || creates != 0 || deletes != 0 {
						t.Fatalf("关闭的 EdgeOne 在 Dry Run 后被正式派发: %+v", dispatch)
					}
				}
				return resp
			}
			assumed, enabled := run(false), run(true)
			if !reflect.DeepEqual(assumed.Results, enabled.Results) ||
				!reflect.DeepEqual(assumed.ExecutionUnits, enabled.ExecutionUnits) ||
				!reflect.DeepEqual(assumed.Preflight, enabled.Preflight) {
				t.Fatalf("假设口径与启用口径不一致: assumed=%+v enabled=%+v", assumed, enabled)
			}
		})
	}
}

func TestDryRunAssumedEdgeOneFiltersBindings(t *testing.T) {
	dangling := assumedDryRunSite("zone-dangling", 999)
	invalid := assumedDryRunSite("zone-invalid", 1)
	invalid.Ports = "invalid"
	alias := assumedDryRunSite("zone-a", 2)
	for _, tc := range []struct {
		name, mode  string
		sites       []config.EdgeOneSite
		wantQueries int
		warnings    int
	}{
		{"无站点", "current", nil, 0, 0},
		{"仅无效站点", "skipped_no_valid_binding", []config.EdgeOneSite{dangling, invalid}, 0, 1},
		{"有效物理别名及无效站点", "assumed_edgeone", []config.EdgeOneSite{alias, dangling, invalid}, 1, 2},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p := newProbeProvider(config.CloudAliECS, 1)
			st := assumedDryRunState(t, p, false, false, tc.sites...)
			aliasTarget := st.Config.Targets[0]
			aliasTarget.ID = 2
			st.Config.Targets = append(st.Config.Targets, aliasTarget)
			teo := &step8FakeTEO{snapshot: step11Snapshot("v1", []string{"203.0.113.0/24"}, "", nil)}
			s := step11Syncer(t, st, teo, newStep10Store(), nil)
			resp, err := s.DryRun()
			if err != nil {
				t.Fatal(err)
			}
			queries, _ := teo.counts()
			reads, _, _ := p.counts()
			unit := resp.ExecutionUnits[0]
			if resp.Simulation == nil || resp.Simulation.Mode != tc.mode || resp.Simulation.ConfiguredSites != len(tc.sites) ||
				resp.Simulation.ValidBindings != tc.wantQueries || len(resp.Warnings) != tc.warnings ||
				len(unit.Sites) != tc.wantQueries || queries != tc.wantQueries || reads != tc.wantQueries {
				t.Fatalf("simulation=%+v warnings=%v sites=%+v reads=%d queries=%d", resp.Simulation, resp.Warnings, unit.Sites, reads, queries)
			}
			if len(unit.Sites) > 0 && unit.Sites[0].ZoneID != alias.ZoneID {
				t.Fatalf("物理别名站点 = %+v", unit.Sites)
			}
			if !reflect.DeepEqual(st.Config.EdgeOneSites, tc.sites) && len(tc.sites) > 0 {
				t.Fatalf("正式绑定被改写: %+v", st.Config.EdgeOneSites)
			}
		})
	}
}

func TestDryRunAssumedEdgeOneSiteEvidence(t *testing.T) {
	now := time.Now().UTC()
	current := step11Snapshot("v1", []string{"203.0.113.0/24"}, "", nil)
	current.ObservedAt = now
	for _, tc := range []struct {
		name, source, reason, message string
		cachedAt                      time.Time
		snapshot                      provider.OriginACLSnapshot
		err                           error
		noClient                      bool
		complete                      bool
		queries                       int
	}{
		{name: "正式缓存", source: "cache", cachedAt: now.Add(-time.Minute), complete: true},
		{name: "缓存过期后查询", source: "query", cachedAt: now.Add(-2 * time.Hour), snapshot: current, complete: true, queries: 1},
		{name: "客户端未接线", reason: "snapshot_unavailable", message: "未接线", noClient: true},
		{name: "权限失败", source: "query", reason: "snapshot_unavailable", message: "kind=permission",
			err: &provider.TEOError{Kind: provider.TEOErrorPermission}, queries: 1},
		{name: "底层错误脱敏", source: "query", reason: "snapshot_unavailable", message: "TEO 查询失败",
			err: errors.New("private backend detail"), queries: 1},
		{name: "成功响应快照不完整", source: "query", reason: "snapshot_incomplete", queries: 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p := newProbeProvider(config.CloudAliECS, 1, step11Rule("203.0.113.0/24", "443"))
			site := assumedDryRunSite("zone-a", 1)
			st := assumedDryRunState(t, p, false, false, site)
			teo := &step8FakeTEO{snapshot: tc.snapshot, err: tc.err}
			var client provider.OriginACLClient = teo
			if tc.noClient {
				client = nil
			}
			s := step11Syncer(t, st, client, newStep10Store(), nil)
			if !tc.cachedAt.IsZero() {
				s.storeEdgeOneCacheLocked(site, current, tc.cachedAt, st)
			}
			priorCache := s.edgeCache[site.ZoneID]
			started := time.Now()
			resp, err := s.DryRun()
			if err != nil {
				t.Fatal(err)
			}
			unit := resp.ExecutionUnits[0]
			entry := unit.Sites[0]
			queries, _ := teo.counts()
			if resp.Simulation == nil || !resp.Simulation.AssumedEdgeOneEnabled || entry.DataSource != tc.source ||
				entry.Reused != (tc.source == "cache") || entry.DataComplete != tc.complete || unit.DataComplete != tc.complete ||
				queries != tc.queries || !reflect.DeepEqual(s.edgeCache[site.ZoneID], priorCache) {
				t.Fatalf("site=%+v complete=%t queries=%d", entry, unit.DataComplete, queries)
			}
			var observed time.Time
			if entry.Reused {
				observed = tc.cachedAt
			} else if tc.source == "query" && tc.err == nil {
				observed = tc.snapshot.ObservedAt
				if observed.IsZero() {
					if entry.ObservedAt == nil || entry.ObservedAt.Before(started) || entry.ObservedAt.After(time.Now()) {
						t.Fatalf("查询缺少 SDK 观测时间时应采用本次读取时间: %v", entry.ObservedAt)
					}
					observed = *entry.ObservedAt
				}
			}
			if (observed.IsZero() && entry.ObservedAt != nil) ||
				(!observed.IsZero() && (entry.ObservedAt == nil || !entry.ObservedAt.Equal(observed))) {
				t.Fatalf("观测时间=%v want=%v", entry.ObservedAt, observed)
			}
			if tc.reason != "" && !reflect.DeepEqual(entry.Reasons, []string{tc.reason}) {
				t.Fatalf("原因 = %v", entry.Reasons)
			}
			if !strings.Contains(entry.Error, tc.message) || strings.Contains(entry.Error, "private backend detail") ||
				(tc.complete && (unit.PlannedAdd != 0 || !unit.CoverageReady)) {
				t.Fatalf("错误/零变更口径: site=%+v unit=%+v", entry, unit)
			}
		})
	}
}

func TestDryRunAssumedEdgeOneIncludesDNSInCompressionBudget(t *testing.T) {
	p := newProbeProvider(config.CloudTCLighthouse, 1)
	site := assumedDryRunSite("zone-a", 1)
	site.Ports = "80,443"
	st := assumedDryRunState(t, p, true, false, site)
	st.Config.LighthouseCompression = []config.LighthouseCompression{step3Settings(true, 0)}
	teo := &step8FakeTEO{snapshot: step11Snapshot("v1", []string{"203.0.113.0/24"}, "", nil)}
	s := step11Syncer(t, st, teo, newStep10Store(), map[string]string{"home.example": "192.0.2.10/32"})
	store := newStep3CompressionStore()
	s.SetLighthouseCompressionStore(store)

	resp, err := s.DryRun()
	if err != nil {
		t.Fatal(err)
	}
	unit := resp.ExecutionUnits[0]
	c := unit.Compression
	if resp.Preflight.State != PreflightStateClear || resp.Simulation == nil || !resp.Simulation.AssumedEdgeOneEnabled ||
		!c.Enabled || c.Assumed || c.OtherNewRows != 1 || c.AddRows != 1 || c.Peak == nil || *c.Peak != 2 ||
		unit.PlannedAdd != 2 || unit.TransitionPeak != 2 {
		t.Fatalf("双源压缩预算: preflight=%+v unit=%+v", resp.Preflight, unit)
	}
	if store.saves != 0 || store.deletes != 0 {
		t.Fatalf("模拟修改了压缩待复查状态: saves=%d deletes=%d", store.saves, store.deletes)
	}
}
