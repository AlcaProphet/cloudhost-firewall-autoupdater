package syncer

import (
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"testing"
	"time"

	"github.com/alcaprophet/cloudhost-firewall-autoupdater/config"
	"github.com/alcaprophet/cloudhost-firewall-autoupdater/dns"
	"github.com/alcaprophet/cloudhost-firewall-autoupdater/provider"
)

func TestI1108DryRunUnsupportedCountPerResource(t *testing.T) {
	for _, tc := range []struct {
		name               string
		snapshotError      bool
		incompleteDNS      bool
		unused             bool
		wantCount          string
		wantComplete       bool
		wantMainAddLimited string
	}{
		{name: "别名的不同域名指向同一规则", wantCount: "1", wantComplete: true, wantMainAddLimited: "false"},
		{name: "部分解析失败保留已知数量", incompleteDNS: true, wantCount: "1", wantMainAddLimited: "null"},
		{name: "快照失败为未知", snapshotError: true, wantCount: "null", wantMainAddLimited: "null"},
		{name: "未参与为零且无需快照", unused: true, wantCount: "0", wantComplete: true, wantMainAddLimited: "false"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			primary := newProbeProvider(config.CloudAliSWAS, 0)
			alias := newProbeProvider(config.CloudAliSWAS, 1)
			if tc.snapshotError {
				primary.snapshotErrs = []error{errors.New("读取失败")}
			}
			state := step8State(t, true, false, time.Hour, time.Hour, primary, nil)
			aliasConfig := state.Config.Targets[0]
			aliasConfig.ID = 1
			state.Config.Targets = append(state.Config.Targets, aliasConfig)
			state.Providers = append(state.Providers, alias)
			state.Config.DomainRules[0].EnableIPv6 = true
			aliasRule := state.Config.DomainRules[0]
			aliasRule.ID, aliasRule.Host, aliasRule.Targets = 2, "alias.example", []int{1}
			state.Config.DomainRules = append(state.Config.DomainRules, aliasRule)
			if tc.unused {
				state.Config.DomainRules = nil
			}
			s := step3Syncer(t, state, nil)
			s.resolveHostFn = func(host string) ([]dns.ResolvedIP, error) {
				if tc.incompleteDNS && host == aliasRule.Host {
					return nil, errors.New("解析失败")
				}
				return []dns.ResolvedIP{{IP: net.ParseIP("2001:db8::10"), IsIPv6: true}}, nil
			}

			resp, err := s.DryRun()
			if err != nil || len(resp.Results) != 2 || len(resp.ExecutionUnits) != 1 {
				t.Fatalf("预览应保留两条目标记录和一个云资源: %+v, err=%v", resp, err)
			}
			if !tc.snapshotError && !tc.incompleteDNS && !tc.unused &&
				(len(resp.Results[0].Unsupported) != 1 || len(resp.Results[1].Unsupported) != 1) {
				t.Fatalf("两个目标记录应分别保留已知的限制: %+v", resp.Results)
			}
			unit := resp.ExecutionUnits[0]
			data, err := json.Marshal(unit)
			if err != nil {
				t.Fatal(err)
			}
			var fields map[string]json.RawMessage
			if err := json.Unmarshal(data, &fields); err != nil {
				t.Fatal(err)
			}
			if string(fields["unsupported_count"]) != tc.wantCount || string(fields["main_add_limited"]) != tc.wantMainAddLimited ||
				unit.DataComplete != tc.wantComplete || string(fields["cleanup_candidates"]) != "[]" {
				t.Fatalf("资源级数量、完整性或旧数组合同不符合预期: %s", data)
			}
			wantReads := 1
			if tc.unused {
				wantReads = 0
			}
			if reads, adds, deletes := primary.counts(); reads != wantReads || adds != 0 || deletes != 0 || probeSnapshotCalls(alias) != 0 {
				t.Fatalf("模拟应对资源至多读取一次且零写入: reads=%d adds=%d deletes=%d alias reads=%d", reads, adds, deletes, probeSnapshotCalls(alias))
			}
		})
	}
}

func TestI1108DryRunMainLimitIndependentFromAssumedCompression(t *testing.T) {
	for _, tc := range []struct {
		name            string
		rows            int
		reserve         int
		enabled         bool
		mainLimited     bool
		previewBlocked  bool
		expectedMainAdd int
		localAdd        int
	}{
		{name: "主计划受限且试算正常", rows: 99, mainLimited: true, expectedMainAdd: 1, localAdd: 2},
		{name: "主计划正常且试算受限", rows: 96, reserve: 4, previewBlocked: true, expectedMainAdd: 2, localAdd: 2},
		{name: "已启用的压缩主计划整批受阻", rows: 96, reserve: 4, enabled: true, mainLimited: true, previewBlocked: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rules := make([]config.RuleInfo, 0, tc.rows)
			for i := 0; i < tc.rows; i++ {
				rules = append(rules, config.RuleInfo{
					CidrBlock: fmt.Sprintf("198.51.100.%d/32", i), Protocol: "TCP", Port: "443",
					Action: "ACCEPT", Description: "manual",
				})
			}
			p := newProbeProvider(config.CloudTCLighthouse, 0, rules...)
			site := step3Site("zone-a", "TCP", "80,443")
			teo := &step10TEO{snapshots: []provider.OriginACLSnapshot{step11Snapshot("v1", []string{"203.0.113.0/24"}, "", nil)}}
			settings := step3Settings(tc.enabled, 0)
			settings.ReservedRules = &tc.reserve
			resp, err := step3Syncer(t, step3State(t, p, site, settings, teo), newStep3CompressionStore()).DryRun()
			if err != nil || len(resp.ExecutionUnits) != 1 || len(resp.Results) != 1 {
				t.Fatalf("预览: %+v, err=%v", resp, err)
			}
			unit := resp.ExecutionUnits[0]
			if unit.MainAddLimited == nil || *unit.MainAddLimited != tc.mainLimited || unit.PlannedAdd != tc.expectedMainAdd ||
				unit.Compression.Assumed != !tc.enabled || (len(unit.Compression.Blockers) != 0) != tc.previewBlocked ||
				unit.LimitExceeded || len(resp.Results[0].ToAdd) != tc.localAdd {
				t.Fatalf("主计划与试算应各自反映限制: %+v", unit)
			}
			if _, adds, deletes := p.counts(); adds != 0 || deletes != 0 {
				t.Fatalf("模拟发生写入: adds=%d deletes=%d", adds, deletes)
			}
		})
	}
}
