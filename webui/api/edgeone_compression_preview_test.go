package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"testing"

	"github.com/alcaprophet/cloudhost-firewall-autoupdater/config"
	"github.com/alcaprophet/cloudhost-firewall-autoupdater/provider"
	"github.com/alcaprophet/cloudhost-firewall-autoupdater/syncer"
)

func TestI1106CompressionPreviewHTTPValidatesScope(t *testing.T) {
	e := newTestEnv(t)
	first := e.seedTarget(t, config.CloudTCLighthouse, "ap-guangzhou", "lh-bound")
	alias := e.seedTarget(t, config.CloudTCLighthouse, "ap-guangzhou", "lh-bound")
	unbound := e.seedTarget(t, config.CloudTCLighthouse, "ap-guangzhou", "lh-unbound")
	cvm := e.seedTarget(t, config.CloudTCCVM, "ap-guangzhou", "sg")
	s4SeedSite(t, e, config.EdgeOneSite{ZoneID: "zone-a", TargetIDs: []int{first}, Protocol: "TCP", Ports: "443", AddressFamily: "ipv4"})
	p := &s4FakeProvider{cloudType: config.CloudTCLighthouse, targetIndex: first}
	teo := &s4FakeTEO{}
	s4ApplyRuntime(t, e, []provider.Provider{p}, teo, nil)
	s := syncer.New(e.runtime)
	s.SetLighthouseCompressionStore(e.store)
	e.deps.Syncer = s

	const path = "/api/edgeone/compression-preview"
	for _, tc := range []struct{ name, body string }{
		{"顶层对象", "null"},
		{"非法 JSON", "{"},
		{"缺字段", "{}"},
		{"空数组", `{"target_ids":[]}`},
		{"未指定 ID", `{"target_ids":[null]}`},
		{"未知字段", `{"target_ids":[1],"all":true}`},
		{"尾随对象", `{"target_ids":[1]}{}`},
		{"未知目标", `{"target_ids":[1000]}`},
		{"非 Lighthouse", fmt.Sprintf(`{"target_ids":[%d]}`, cvm)},
		{"混合实例", fmt.Sprintf(`{"target_ids":[%d,%d]}`, first, unbound)},
		{"无站点", fmt.Sprintf(`{"target_ids":[%d]}`, unbound)},
	} {
		t.Run(tc.name, func(t *testing.T) {
			w := e.do(t, http.MethodPost, path, tc.body)
			if w.Code != http.StatusBadRequest || w.Header().Get("Cache-Control") != "no-store" {
				t.Fatalf("HTTP %d headers=%v body=%s", w.Code, w.Header(), w.Body.String())
			}
		})
	}

	w := e.do(t, http.MethodPost, path, fmt.Sprintf(`{"target_ids":[%d,%d]}`, alias, alias))
	var out syncer.EdgeOneCompressionPreview
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if w.Code != http.StatusOK || w.Header().Get("Cache-Control") != "no-store" ||
		out.Status != "unconfigured" || out.Configured || out.Rows == nil || out.Blockers == nil || out.Warnings == nil ||
		!slicesEqualInt(out.Instance.TargetIDs, []int{first, alias}) || out.GlobalPreflight != "not_evaluated" {
		t.Fatalf("未配置响应错误: HTTP %d %s", w.Code, w.Body.String())
	}
	if p.snapshotCalls != 0 || p.createCalls != 0 || p.deleteCalls != 0 || teo.describeCalls != 0 || teo.confirmCalls != 0 || e.applyCount() != 0 {
		t.Fatal("非法范围和未配置请求应为零云读取、零写和零发布")
	}
}

type compressionPreviewErrorSyncer struct {
	*stubSyncer
	err error
}

func (s *compressionPreviewErrorSyncer) PreviewEdgeOneCompression([]int) (syncer.EdgeOneCompressionPreview, error) {
	return syncer.EdgeOneCompressionPreview{}, s.err
}

func TestI1106CompressionPreviewHTTPServiceStates(t *testing.T) {
	e := newTestEnv(t)
	for _, tc := range []struct {
		syncer Syncer
		code   int
	}{
		{nil, http.StatusServiceUnavailable},
		{&stubSyncer{}, http.StatusServiceUnavailable},
		{&compressionPreviewErrorSyncer{&stubSyncer{}, syncer.ErrCompressionPreviewUnavailable}, http.StatusServiceUnavailable},
		{&compressionPreviewErrorSyncer{&stubSyncer{}, syncer.ErrCompressionPreviewStale}, http.StatusConflict},
		{&compressionPreviewErrorSyncer{&stubSyncer{}, syncer.ErrDryRunInProgress}, http.StatusConflict},
	} {
		e.deps.Syncer = tc.syncer
		w := e.do(t, http.MethodPost, "/api/edgeone/compression-preview", `{"target_ids":[1]}`)
		if w.Code != tc.code || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("HTTP %d headers=%v body=%s, want %d", w.Code, w.Header(), w.Body.String(), tc.code)
		}
	}
}
