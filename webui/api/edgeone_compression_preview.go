package api

import (
	"errors"
	"net/http"

	"github.com/alcaprophet/cloudhost-firewall-autoupdater/syncer"
)

type edgeOneCompressionPreviewer interface {
	PreviewEdgeOneCompression([]int) (syncer.EdgeOneCompressionPreview, error)
}

func (d *Deps) handleEdgeOneCompressionPreview(w http.ResponseWriter, r *http.Request) {
	var req struct {
		TargetIDs []int `json:"target_ids"`
	}
	if err := decodeJSONObjectStrict(w, r, maxJSONBodyBytes, &req); err != nil {
		writeRequestError(w, err)
		return
	}
	if len(req.TargetIDs) == 0 {
		writeRequestError(w, badRequest("target_ids 必须包含至少一个目标记录 ID"))
		return
	}
	previewer, ok := d.Syncer.(edgeOneCompressionPreviewer)
	if d.Store == nil || !ok {
		writeError(w, http.StatusServiceUnavailable, "实例测算所需的运行时状态不可用")
		return
	}
	out, err := previewer.PreviewEdgeOneCompression(req.TargetIDs)
	var inputErr syncer.CompressionPreviewInputError
	switch {
	case err == nil:
		writeJSON(w, http.StatusOK, out)
	case errors.As(err, &inputErr):
		writeRequestError(w, badRequest(inputErr.Error()))
	case errors.Is(err, syncer.ErrDryRunInProgress):
		writeError(w, http.StatusConflict, "模拟或实例测算正在进行，请稍后再试")
	case errors.Is(err, syncer.ErrCompressionPreviewStale):
		writeError(w, http.StatusConflict, err.Error())
	case errors.Is(err, syncer.ErrCompressionPreviewUnavailable):
		writeError(w, http.StatusServiceUnavailable, err.Error())
	default:
		writeInternalError(w, "实例压缩测算失败", err)
	}
}
