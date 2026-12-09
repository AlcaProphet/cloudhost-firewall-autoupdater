package syncer

import (
	"context"
	"errors"
	"fmt"
	"net"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/alcaprophet/cloudhost-firewall-autoupdater/config"
	"github.com/alcaprophet/cloudhost-firewall-autoupdater/dns"
	"github.com/alcaprophet/cloudhost-firewall-autoupdater/provider"
)

type compressionPreviewTEO struct {
	step8FakeTEO
	zones       []string
	unavailable string
}

func (f *compressionPreviewTEO) DescribeOriginACL(ctx context.Context, zone string) (provider.OriginACLSnapshot, error) {
	f.zones = append(f.zones, zone)
	if zone == f.unavailable {
		return provider.OriginACLSnapshot{}, errors.New("private backend detail")
	}
	out, err := f.step8FakeTEO.DescribeOriginACL(ctx, zone)
	out.ZoneID = zone
	return out, err
}

func TestI1106CompressionPreviewScopesPhysicalInstance(t *testing.T) {
	primary := newProbeProvider(config.CloudTCLighthouse, 1, step11Rule("203.0.113.0/24", "443"))
	alias := newProbeProvider(config.CloudTCLighthouse, 2)
	other := newProbeProvider(config.CloudTCLighthouse, 3)
	teo := &compressionPreviewTEO{}
	teo.snapshot = step11Snapshot("v1", []string{"203.0.113.0/24", "198.51.100.0/24"}, "", nil)
	st := assumedDryRunState(t, primary, false, true, assumedDryRunSite("zone-a", 1), assumedDryRunSite("zone-b", 2), assumedDryRunSite("zone-other", 3))
	aliasTarget := st.Config.Targets[0]
	aliasTarget.ID = 2
	otherTarget := aliasTarget
	otherTarget.ID, otherTarget.ResourceID = 3, "other-lighthouse"
	st.Config.Targets = append(st.Config.Targets, aliasTarget, otherTarget)
	st.Providers = append(st.Providers, alias, other)
	st.Config.LighthouseCompression = []config.LighthouseCompression{step3Settings(true, 0)}
	st.TEO = teo
	store := newStep3CompressionStore()
	transitions := newStep10Store()
	s := step3Syncer(t, st, store)
	s.SetEdgeOneTransitionStore(transitions)
	observedAt := time.Now().Add(-time.Minute)
	cachedSite := st.Config.EdgeOneSites[1]
	cached := teo.snapshot
	cached.ZoneID = cachedSite.ZoneID
	s.storeEdgeOneCacheLocked(cachedSite, cached, observedAt, st)
	beforeCache := s.edgeCache[cachedSite.ZoneID]
	events, unsubscribe := s.bus.SubscribeChan()
	defer unsubscribe()
	before := s.now()

	got, err := s.PreviewEdgeOneCompression([]int{2, 2})
	if err != nil {
		t.Fatal(err)
	}
	if got.Status != "ready" || !got.DataComplete || got.GlobalPreflight != "not_evaluated" ||
		got.S0Revision != "1" || got.RulesRead == nil || *got.RulesRead != 1 ||
		got.ComputedAt.Before(before) || got.ConfigEpoch != s.Generation() ||
		!slices.Equal(got.Instance.TargetIDs, []int{1, 2}) || len(got.Rows) != 2 {
		t.Fatalf("实例结果: %+v", got)
	}
	if got.Rows[0].Reused == got.Rows[1].Reused {
		t.Fatalf("应分别标注新增和 S0 复用: %+v", got.Rows)
	}
	if len(got.Sites) != 2 || got.Sites[0].DataSource != "query" || got.Sites[0].ObservedAt == nil ||
		!got.Sites[1].CacheReused || got.Sites[1].ObservedAt == nil || !got.Sites[1].ObservedAt.Equal(observedAt) ||
		!slices.Equal(teo.zones, []string{"zone-a"}) {
		t.Fatalf("站点缓存、时间或查询范围: sites=%+v queries=%v", got.Sites, teo.zones)
	}
	if !reflect.DeepEqual(s.edgeCache[cachedSite.ZoneID], beforeCache) || len(s.edgeCache) != 1 || len(transitions.rows) != 0 {
		t.Fatal("测算不应改写缓存或过渡保护")
	}
	for _, test := range []struct {
		provider *targetProbeProvider
		wantRead int
	}{{primary, 1}, {alias, 0}, {other, 0}} {
		if reads, adds, deletes := test.provider.counts(); reads != test.wantRead || adds != 0 || deletes != 0 {
			t.Fatalf("平台计数 %s: read=%d add=%d delete=%d", test.provider.Name(), reads, adds, deletes)
		}
	}
	if _, confirms := teo.counts(); confirms != 0 || store.saves != 0 || store.deletes != 0 {
		t.Fatal("测算不应确认或写入压缩状态")
	}
	select {
	case event := <-events:
		t.Fatalf("测算不应发送事件: %+v", event)
	default:
	}
	full, err := s.DryRun()
	index := slices.IndexFunc(full.ExecutionUnits, func(unit DryRunExecutionUnit) bool {
		return slices.Equal(unit.TargetIDs, got.Instance.TargetIDs)
	})
	if err != nil || index == -1 || !slices.Equal(full.ExecutionUnits[index].Compression.Rows, got.Rows) {
		t.Fatalf("全量模拟应复用同一实例规划: full=%+v, error=%v", full.ExecutionUnits, err)
	}
}

func TestI1106CompressionPreviewDNSOutsideInstance(t *testing.T) {
	for _, tc := range []struct {
		name, address, want string
	}{
		{"额外范围外生成有损行", "192.0.2.210", "ready"},
		{"额外范围内阻断", "10.0.0.128", "blocked"},
		{"DNS 不可用时阻断有损", "", "blocked"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rules := make([]config.RuleInfo, 95)
			for i := range rules {
				rules[i] = config.RuleInfo{Protocol: "TCP", Port: "9999", CidrBlock: fmt.Sprintf("192.0.2.%d/32", i+1), Action: "ACCEPT"}
			}
			primary := newProbeProvider(config.CloudTCLighthouse, 1, rules...)
			other := newProbeProvider(config.CloudTCLighthouse, 2)
			teo := &compressionPreviewTEO{unavailable: "zone-other"}
			teo.snapshot = step11Snapshot("v1", []string{"10.0.0.0/25", "10.0.0.192/26"}, "", nil)
			st := assumedDryRunState(t, primary, true, true, assumedDryRunSite("zone-a", 1), assumedDryRunSite("zone-other", 2))
			st.Config.LighthouseCompression = []config.LighthouseCompression{step3Settings(true, 64)}
			st.Config.Targets = append(st.Config.Targets, config.TargetConfig{ID: 2, CloudType: config.CloudTCLighthouse, Region: "ap-guangzhou", ResourceID: "other"})
			st.Config.DomainRules[0].Targets = []int{2}
			st.Providers = append(st.Providers, other)
			st.TEO = teo
			s := step3Syncer(t, st, newStep3CompressionStore())
			var resolved []string
			s.resolveHostFn = func(host string) ([]dns.ResolvedIP, error) {
				resolved = append(resolved, host)
				if tc.address == "" {
					return nil, errors.New("DNS unavailable")
				}
				return []dns.ResolvedIP{{IP: net.ParseIP(tc.address)}}, nil
			}
			got, err := s.PreviewEdgeOneCompression([]int{1})
			if err != nil || got.Status != tc.want || !slices.Equal(resolved, []string{"home.example"}) ||
				probeSnapshotCalls(other) != 0 || !slices.Equal(teo.zones, []string{"zone-a"}) {
				t.Fatalf("DNS 或云读取范围/结果错误: %+v %v，DNS=%v TEO=%v", got, err, resolved, teo.zones)
			}
			if tc.want == "ready" {
				if len(got.Rows) != 1 || got.Rows[0].CIDR != "10.0.0.0/24" || !got.Rows[0].Lossy {
					t.Fatalf("预期本实例有损行: %+v", got.Rows)
				}
				full, err := s.DryRun()
				if err != nil || full.Preflight.State != PreflightStateDataUnavailable {
					t.Fatalf("全量预检应看到另一实例的站点读取失败: %+v %v", full.Preflight, err)
				}
			} else if len(got.Rows) != 0 || len(got.Blockers) == 0 {
				t.Fatalf("受阻时应返回原因和空数组: %+v", got)
			}
		})
	}
}

func TestI1106CompressionPreviewStates(t *testing.T) {
	for _, tc := range []struct {
		name, want   string
		adjust       func(*RuntimeState, *targetProbeProvider, *step8FakeTEO)
		reads, sites int
	}{
		{"未保存", "unconfigured", func(st *RuntimeState, _ *targetProbeProvider, _ *step8FakeTEO) {
			st.Config.LighthouseCompression = nil
			st.Config.SetDNSFeatureEnabled(true)
		}, 0, 0},
		{"同时假设启用", "ready", func(st *RuntimeState, _ *targetProbeProvider, _ *step8FakeTEO) {
			st.Config.EdgeOneEnabled = false
			st.Config.LighthouseCompression[0].Enabled = false
		}, 1, 1},
		{"仅 IPv6", "not_applicable", func(st *RuntimeState, _ *targetProbeProvider, _ *step8FakeTEO) {
			st.Config.EdgeOneSites[0].AddressFamily = config.EdgeOneAddressFamilyIPv6
		}, 0, 0},
		{"站点查询失败", "data_unavailable", func(_ *RuntimeState, _ *targetProbeProvider, teo *step8FakeTEO) {
			teo.err = errors.New("private backend detail")
		}, 0, 1},
		{"实例快照失败", "snapshot_failed", func(_ *RuntimeState, p *targetProbeProvider, _ *step8FakeTEO) {
			p.snapshotErrs = []error{errors.New("private backend detail")}
		}, 1, 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p := newProbeProvider(config.CloudTCLighthouse, 1)
			site := assumedDryRunSite("zone-a", 1)
			teo := &step8FakeTEO{snapshot: step11Snapshot("v1", []string{"203.0.113.0/24"}, "", nil)}
			st := step3State(t, p, site, step3Settings(true, 0), teo)
			tc.adjust(st, p, teo)
			s := step3Syncer(t, st, newStep3CompressionStore())
			s.resolveHostFn = func(string) ([]dns.ResolvedIP, error) {
				t.Fatal("该场景无需解析 DNS")
				return nil, nil
			}
			got, err := s.PreviewEdgeOneCompression([]int{1})
			if err != nil || got.Status != tc.want || got.Rows == nil || probeSnapshotCalls(p) != tc.reads {
				t.Fatalf("状态/读取次数不符: %+v %v", got, err)
			}
			if queries, confirms := teo.counts(); queries != tc.sites || confirms != 0 {
				t.Fatalf("站点读取=%d 确认=%d", queries, confirms)
			}
			if tc.want == "ready" {
				if got.ModuleEnabled || got.Enabled || !got.Assumed || !got.Simulation.AssumedEdgeOneEnabled || len(got.Rows) != 1 {
					t.Fatalf("双重假设证据错误: %+v", got)
				}
			} else if len(got.Rows) > 0 || got.RulesRead != nil {
				t.Fatalf("未知/无适用状态不应伪造计数: %+v", got)
			}
		})
	}
}

func TestI1106CompressionPreviewSerializesAndRejectsChangedConfig(t *testing.T) {
	p := newProbeProvider(config.CloudTCLighthouse, 1)
	st := step3State(t, p, assumedDryRunSite("zone-a", 1), step3Settings(true, 0), &step8FakeTEO{
		snapshot: step11Snapshot("v1", []string{"203.0.113.0/24"}, "", nil),
	})
	s := step3Syncer(t, st, newStep3CompressionStore())
	s.dryRunNextRead = map[config.CloudType]time.Time{config.CloudTCLighthouse: time.Now().Add(time.Minute)}
	s.sleepFn = func(wait time.Duration) {
		if wait <= 0 {
			t.Fatal("应沿用 Dry Run 已登记的冷却")
		}
		if _, err := s.DryRun(); !errors.Is(err, ErrDryRunInProgress) {
			t.Fatalf("Dry Run 应拒绝并发: %v", err)
		}
		if _, err := s.PreviewEdgeOneCompression([]int{1}); !errors.Is(err, ErrDryRunInProgress) {
			t.Fatalf("同入口也应拒绝并发: %v", err)
		}
		updated := *st
		updated.Config.EdgeOneEnabled = false
		s.ApplyState(&updated)
	}
	if _, err := s.PreviewEdgeOneCompression([]int{1}); !errors.Is(err, ErrCompressionPreviewStale) {
		t.Fatalf("配置变更后旧结果应失效: %v", err)
	}
}
