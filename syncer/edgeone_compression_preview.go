package syncer

import (
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/alcaprophet/cloudhost-firewall-autoupdater/config"
	"github.com/alcaprophet/cloudhost-firewall-autoupdater/provider"
)

var (
	ErrCompressionPreviewUnavailable = errors.New("实例测算所需的运行时状态不可用")
	ErrCompressionPreviewStale       = errors.New("测算期间配置已变更，请重新测算")
)

type CompressionPreviewInputError string

func (e CompressionPreviewInputError) Error() string { return string(e) }

type CompressionPreviewInstance struct {
	CloudType  config.CloudType `json:"cloud_type"`
	Region     string           `json:"region"`
	ResourceID string           `json:"resource_id"`
	TargetIDs  []int            `json:"target_ids"`
}

type CompressionPreviewSite struct {
	ZoneID         string     `json:"zone_id"`
	CurrentVersion string     `json:"current_version"`
	PendingVersion string     `json:"pending_version"`
	ObservedAt     *time.Time `json:"observed_at"`
	DataSource     string     `json:"data_source"`
	CacheReused    bool       `json:"cache_reused"`
	DataComplete   bool       `json:"data_complete"`
	Reasons        []string   `json:"reasons"`
	Error          string     `json:"error"`
}

type EdgeOneCompressionPreview struct {
	Instance         CompressionPreviewInstance    `json:"instance"`
	Simulation       *DryRunSimulation             `json:"simulation"`
	ModuleEnabled    bool                          `json:"module_enabled"`
	ConfigEpoch      uint64                        `json:"config_epoch"`
	ProcessStartedAt time.Time                     `json:"process_started_at"`
	Configured       bool                          `json:"configured"`
	Enabled          bool                          `json:"enabled"`
	Assumed          bool                          `json:"assumed"`
	PendingReview    bool                          `json:"pending_review"`
	PendingKnown     bool                          `json:"pending_known"`
	Reserved         *int                          `json:"reserved_rules"`
	ResidualRows     *int                          `json:"residual_rows"`
	ComputedAt       time.Time                     `json:"computed_at"`
	S0Revision       string                        `json:"s0_revision"`
	RulesRead        *int                          `json:"rules_read"`
	DataComplete     bool                          `json:"data_complete"`
	Status           string                        `json:"status"`
	Sites            []CompressionPreviewSite      `json:"sites"`
	Rows             []DryRunCompressionRow        `json:"rows"`
	Blockers         []provider.CompressionBlocker `json:"blockers"`
	Warnings         []provider.CompressionBlocker `json:"warnings"`
	GlobalPreflight  string                        `json:"global_preflight"`
}

// PreviewEdgeOneCompression 仅计算一个物理实例的压缩行。全局 DNS 地址仍是有损
// 规划的输入，站点资料、同轮新增规则和云防火墙快照则限于选中的实例。
func (s *Syncer) PreviewEdgeOneCompression(targetIDs []int) (EdgeOneCompressionPreview, error) {
	if !s.dryRunMu.TryLock() {
		return EdgeOneCompressionPreview{}, ErrDryRunInProgress
	}
	defer s.dryRunMu.Unlock()

	s.mu.RLock()
	actual, epoch, started := s.runtime.Snapshot(), s.generation, s.processStarted
	s.mu.RUnlock()
	if actual == nil || s.compressionStateStore() == nil {
		return EdgeOneCompressionPreview{}, ErrCompressionPreviewUnavailable
	}
	instance, identity, err := compressionPreviewInstance(actual.Config.Targets, targetIDs)
	if err != nil {
		return EdgeOneCompressionPreview{}, err
	}
	bound := provider.SelectEdgeOneSitesForIdentity(actual.Config.EdgeOneSites, actual.Config.Targets, identity)
	if len(bound) == 0 {
		return EdgeOneCompressionPreview{}, CompressionPreviewInputError("该实例未绑定 EdgeOne 站点")
	}
	state, simulation := dryRunPreviewState(actual)
	for _, group := range s.targetGroups(state) {
		if group.identity != identity {
			continue
		}
		if len(group.sites) == 0 {
			return EdgeOneCompressionPreview{}, CompressionPreviewInputError("该实例没有有效的 EdgeOne 站点绑定")
		}
		out := s.previewCompressionGroup(state, group, instance, simulation)
		if s.runtime.Snapshot() != actual {
			return EdgeOneCompressionPreview{}, ErrCompressionPreviewStale
		}
		out.ComputedAt = s.now()
		out.ConfigEpoch, out.ProcessStartedAt = epoch, started
		return out, nil
	}
	return EdgeOneCompressionPreview{}, ErrCompressionPreviewUnavailable
}

func compressionPreviewInstance(targets []config.TargetConfig, targetIDs []int) (CompressionPreviewInstance, string, error) {
	if len(targetIDs) == 0 {
		return CompressionPreviewInstance{}, "", CompressionPreviewInputError("target_ids 必须包含至少一个目标记录 ID")
	}
	byID := make(map[int]config.TargetConfig, len(targets))
	for _, target := range targets {
		byID[target.ID] = target
	}
	var instance CompressionPreviewInstance
	var identity string
	for _, id := range targetIDs {
		target, ok := byID[id]
		if id <= 0 || !ok || target.CloudType != config.CloudTCLighthouse {
			return instance, "", CompressionPreviewInputError("目标记录必须是已配置的腾讯云 Lighthouse 实例")
		}
		key := config.TargetIdentity(target)
		if identity == "" {
			instance = CompressionPreviewInstance{CloudType: target.CloudType, Region: target.Region, ResourceID: target.ResourceID}
			identity = key
		}
		if key != identity {
			return instance, "", CompressionPreviewInputError("一次只能测算一个物理实例")
		}
	}
	for _, target := range targets {
		if config.TargetIdentity(target) == identity {
			instance.TargetIDs = append(instance.TargetIDs, target.ID)
		}
	}
	slices.Sort(instance.TargetIDs)
	return instance, identity, nil
}

func (s *Syncer) previewCompressionGroup(state *RuntimeState, group targetGroup, instance CompressionPreviewInstance, simulation *DryRunSimulation) EdgeOneCompressionPreview {
	settings, configured := compressionSettingsForIdentity(state, group.identity)
	out := EdgeOneCompressionPreview{
		Instance: instance, Simulation: simulation, ModuleEnabled: simulation.ActualEdgeOneEnabled,
		Configured: configured, Enabled: settings.Enabled,
		GlobalPreflight: "not_evaluated", Sites: make([]CompressionPreviewSite, 0, len(group.sites)),
		Rows: []DryRunCompressionRow{}, Blockers: []provider.CompressionBlocker{}, Warnings: []provider.CompressionBlocker{},
	}
	for _, site := range group.sites {
		out.Sites = append(out.Sites, CompressionPreviewSite{ZoneID: site.ZoneID, Reasons: []string{}})
	}
	if !configured {
		out.Status = "unconfigured"
		return out
	}
	out.Reserved = intPtr(config.LighthouseReservedRules(settings.ReservedRules))
	if !slices.ContainsFunc(group.sites, provider.CompressionSiteEligible) {
		out.Status = "not_applicable"
		out.DataComplete = true
		return out
	}
	out.Assumed = !settings.Enabled
	edgeData := s.previewEdgeOneData(state, group.sites)
	dnsData := s.previewDNS(state)
	s.finalizeEdgeOneData(state, edgeData)
	for i, site := range dryRunSites(group.sites, edgeData) {
		out.Sites[i] = CompressionPreviewSite{
			ZoneID: site.ZoneID, CurrentVersion: site.CurrentVersion, PendingVersion: site.PendingVersion,
			ObservedAt: site.ObservedAt, DataSource: site.DataSource, CacheReused: site.Reused,
			DataComplete: site.DataComplete, Reasons: site.Reasons, Error: site.Error,
		}
	}
	_, edgeComplete := edgePrefixInputs(edgeData)
	edgeComplete = edgeComplete && edgePreviewComplete(group.sites, edgeData)
	admission := DecideAdmission(Preflight{
		EdgeOneEnabled: true, EdgeOneComplete: edgeComplete,
		DNSEnabled: state.Config.DNSFeatureEnabled(), DNSComplete: dnsData.complete,
	})
	exec := targetExecution{
		identity: group.identity, provider: group.primary, targetIDs: group.targetIDs,
		rules: group.rules, edgeSites: group.sites, edgeData: edgeData,
		dnsData:   &roundDNSData{resolved: dnsData.resolved, errors: dnsData.errors, addresses: dnsData.addresses, complete: dnsData.complete},
		dnsActive: admission.DNS, edgeActive: admission.EdgeOne,
	}
	cctx := s.compressionContextFor(state, exec)
	out.PendingReview, out.PendingKnown = cctx.Pending.PendingReview, cctx.PendingKnown
	resolved, dnsErrors := subsetDNSData(dnsData, group.rules)
	localDNSComplete := desiredInputComplete(group.rules, resolved, dnsErrors)
	if !edgeComplete || cctx.StateErr != "" || !localDNSComplete {
		out.Status = "data_unavailable"
		if cctx.StateErr != "" {
			out.Warnings = append(out.Warnings, provider.CompressionBlocker{Code: "compression_state_unavailable", Message: cctx.StateErr})
		}
		if !localDNSComplete {
			out.Warnings = append(out.Warnings, provider.CompressionBlocker{Code: provider.CompressionBlockedDNSIncomplete, Message: "本实例适用的域名规则数据不足，无法计算同轮新增"})
		}
		return out
	}
	snapshot, err := s.readPreviewSnapshot(group.primary)
	if err != nil || strings.TrimSpace(snapshot.Revision) == "" {
		out.Status = "snapshot_failed"
		return out
	}
	out.S0Revision, out.RulesRead = snapshot.Revision, intPtr(len(snapshot.Rules))
	baseInput := previewTargetPlanInput(state, exec, cctx.BaseSites, snapshot, resolved, dnsErrors)
	plan := provider.PlanTarget(baseInput)
	cctx.planAttempt(state, exec, snapshot, plan)
	compression := dryRunCompressionForUnit(state, exec, baseInput, cctx)
	out.Assumed, out.Blockers, out.Warnings = compression.Assumed, compression.Blockers, compression.Warnings
	if state.Config.DNSFeatureEnabled() && !dnsData.complete {
		out.Warnings = append(out.Warnings, provider.CompressionBlocker{Code: "preview_global_dns_incomplete", Message: "部分适用域名未取得完整结果，本次无法评估有损扩张"})
	}
	out.DataComplete = compression.Peak != nil && dnsData.complete
	if compression.Peak != nil {
		out.ResidualRows = intPtr(len(cctx.cleanupPlan(snapshot, plan).Candidates))
	}
	switch {
	case compression.Mode == provider.CompressionModeCleanupOnly:
		out.Status = "cleanup_only"
	case compression.Mode == provider.CompressionModeBlocked || len(compression.Blockers) > 0:
		out.Status = "blocked"
	case compression.Peak == nil:
		out.Status = "data_unavailable"
	default:
		out.Status = "ready"
		out.Rows = compression.Rows
	}
	return out
}
