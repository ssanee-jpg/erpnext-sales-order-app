import React, { useEffect, useState, useCallback, useRef } from "react";

/**
 * SidePanel component
 *
 * Props:
 * - open: boolean (whether panel is visible)
 * - onClose: () => void
 * - itemCode: string
 * - customer: string | null
 *
 * Usage:
 * <SidePanel open={isOpen} onClose={() => setIsOpen(false)} itemCode="ITEM-001" customer="CUST-1"/>
 *
 * This component listens for the following renderer events emitted by main:
 * - "sidepanel:stage:start"  { requestId, stage }
 * - "sidepanel:stage:complete" { requestId, stage, data }
 * - "sidepanel:stage:error" { requestId, stage, error }
 * - "sidepanel:complete" { requestId }
 *
 * It invokes: ipc.invoke('erp:openSidePanel', { item_code, customer })
 * It cancels with: ipc.send('sidepanel:cancel', requestId) when closing/unmounting.
 */

const initialStageState = {
  status: "idle", // idle | loading | done | error
  data: null,
  error: null
};

function Skeleton({ height = 16, width = "100%", style = {} }) {
  return (
    <div
      style={{
        background: "#eee",
        borderRadius: 4,
        height,
        width,
        marginBottom: 8,
        ...style
      }}
    />
  );
}

export default function SidePanel({ open, onClose, itemCode, customer }) {
  const [requestId, setRequestId] = useState(null);
  const [stock, setStock] = useState(() => ({ ...initialStageState }));
  const [purchase, setPurchase] = useState(() => ({ ...initialStageState }));
  const [history, setHistory] = useState(() => ({ ...initialStageState }));
  const listenersRef = useRef([]);

  const resetStages = useCallback(() => {
    setStock({ ...initialStageState });
    setPurchase({ ...initialStageState });
    setHistory({ ...initialStageState });
    setRequestId(null);
  }, []);

  const start = useCallback(async () => {
    resetStages();

    try {
      // call main to open side panel; it returns a requestId used to filter events
      const id = await window.electron.invoke("erp:openSidePanel", {
        item_code: itemCode,
        customer
      });
      setRequestId(id);
    } catch (e) {
      console.error("Failed to open side panel:", e);
      // show a top-level error in all stages
      setStock(prev => ({ ...prev, status: "error", error: e.message || String(e) }));
      setPurchase(prev => ({ ...prev, status: "error", error: e.message || String(e) }));
      setHistory(prev => ({ ...prev, status: "error", error: e.message || String(e) }));
    }
  }, [itemCode, customer, resetStages]);

  useEffect(() => {
    if (!open) {
      // if panel is closed, cancel any active request and reset
      if (requestId) {
        window.electron.send("sidepanel:cancel", requestId);
      }
      resetStages();
      // remove listeners
      listenersRef.current.forEach(unsub => unsub && unsub());
      listenersRef.current = [];
      return;
    }

    // open -> start flow
    start();

    // Setup listeners once and keep them while open
    const unsubStart = window.electron.on("sidepanel:stage:start", payload => {
      if (!payload || payload.requestId !== requestId) {
        // If requestId not yet set, we still want to respond when it matches.
        if (payload && payload.requestId === requestId) {
          // no-op (this branch won't run often)
        }
        return;
      }

      if (payload.stage === "stock") setStock({ status: "loading", data: null, error: null });
      if (payload.stage === "purchase") setPurchase({ status: "loading", data: null, error: null });
      if (payload.stage === "history") setHistory({ status: "loading", data: null, error: null });
    });

    const unsubComplete = window.electron.on("sidepanel:stage:complete", payload => {
      if (!payload || payload.requestId !== requestId) return;
      const { stage, data } = payload;
      if (stage === "stock") setStock({ status: "done", data, error: null });
      if (stage === "purchase") setPurchase({ status: "done", data, error: null });
      if (stage === "history") setHistory({ status: "done", data, error: null });
    });

    const unsubError = window.electron.on("sidepanel:stage:error", payload => {
      if (!payload || payload.requestId !== requestId) return;
      const { stage, error } = payload;
      if (stage === "stock") setStock({ status: "error", data: null, error });
      if (stage === "purchase") setPurchase({ status: "error", data: null, error });
      if (stage === "history") setHistory({ status: "error", data: null, error });
    });

    // If main emits sidepanel:complete, we can optionally act (panel fully initiated)
    const unsubAll = window.electron.on("sidepanel:complete", payload => {
      if (!payload || payload.requestId !== requestId) return;
      // nothing special for now, but useful if you want to hide a global spinner
    });

    // Save unsub functions for cleanup
    listenersRef.current = [unsubStart, unsubComplete, unsubError, unsubAll];

    // Cleanup handler on unmount or when open toggles
    return () => {
      listenersRef.current.forEach(unsub => unsub && unsub());
      listenersRef.current = [];
    };
  }, [open, requestId, start, resetStages]);

  // If the user closes the panel while a request is in progress, cancel it.
  const handleClose = () => {
    if (requestId) {
      window.electron.send("sidepanel:cancel", requestId);
    }
    resetStages();
    onClose && onClose();
  };

  const handleRetry = () => {
    // For simplicity retry opens a fresh request (restarts all stages)
    start();
  };

  // Simple card UI
  if (!open) return null;

  return (
    <div style={styles.panel}>
      <div style={styles.header}>
        <div style={{ fontWeight: 700 }}>Item details</div>
        <div>
          <button onClick={handleRetry} style={styles.button}>Refresh</button>
          <button onClick={handleClose} style={styles.button}>Close</button>
        </div>
      </div>

      <div style={styles.section}>
        <h4 style={styles.sectionTitle}>1 — Stock</h4>
        {stock.status === "loading" && (
          <>
            <Skeleton height={18} width="50%" />
            <Skeleton height={14} width="70%" />
          </>
        )}
        {stock.status === "done" && (
          <div>
            <div><strong>Available:</strong> {stock.data?.stock ?? "—"}</div>
          </div>
        )}
        {stock.status === "error" && (
          <div style={styles.errorRow}>
            <div style={styles.errorText}>Could not load stock: {stock.error}</div>
            <button onClick={handleRetry} style={styles.smallButton}>Retry</button>
          </div>
        )}
      </div>

      <div style={styles.section}>
        <h4 style={styles.sectionTitle}>2 — Purchase</h4>
        {purchase.status === "loading" && (
          <>
            <Skeleton height={18} width="40%" />
            <Skeleton height={14} width="60%" />
          </>
        )}
        {purchase.status === "done" && (
          <div>
            <div><strong>Last purchase rate:</strong> {purchase.data?.last_purchase_rate ?? "—"}</div>
          </div>
        )}
        {purchase.status === "error" && (
          <div style={styles.errorRow}>
            <div style={styles.errorText}>Could not load purchase info: {purchase.error}</div>
            <button onClick={handleRetry} style={styles.smallButton}>Retry</button>
          </div>
        )}
      </div>

      <div style={styles.section}>
        <h4 style={styles.sectionTitle}>3 — Sales history & price tracker</h4>
        {history.status === "loading" && (
          <>
            <Skeleton height={14} width="90%" />
            <Skeleton height={14} width="80%" />
            <Skeleton height={14} width="60%" />
          </>
        )}

        {history.status === "done" && (
          <>
            <div style={{ marginBottom: 8 }}>
              <strong>Recent sales</strong>
              {history.data?.salesHistory?.length ? (
                <ul>
                  {history.data.salesHistory.map((s, idx) => (
                    <li key={idx}>
                      {s.date} — {s.qty} @ {s.rate} ({s.source})
                    </li>
                  ))}
                </ul>
              ) : (
                <div style={{ color: "#666" }}>No recent sales for this customer</div>
              )}
            </div>

            <div>
              <strong>Price trend</strong>
              {history.data?.priceTrend?.length ? (
                <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingTop: 8 }}>
                  {history.data.priceTrend.map((p, i) => (
                    <div key={i} style={styles.pricePoint}>
                      <div style={{ fontSize: 12 }}>{new Date(p.date).toLocaleDateString()}</div>
                      <div style={{ fontWeight: 700 }}>{p.price}</div>
                      <div style={{ fontSize: 11, color: "#666" }}>{p.price_list}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ color: "#666" }}>No price points</div>
              )}
            </div>
          </>
        )}

        {history.status === "error" && (
          <div style={styles.errorRow}>
            <div style={styles.errorText}>Could not load history/price: {history.error}</div>
            <button onClick={handleRetry} style={styles.smallButton}>Retry</button>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  panel: {
    width: 420,
    maxWidth: "90vw",
    background: "#fff",
    borderLeft: "1px solid #e6e6e6",
    padding: 16,
    position: "fixed",
    top: 0,
    right: 0,
    bottom: 0,
    boxShadow: "-4px 0 8px rgba(0,0,0,0.05)",
    overflowY: "auto",
    zIndex: 1000
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12
  },
  button: {
    marginLeft: 8,
    padding: "6px 10px",
    borderRadius: 6,
    border: "1px solid #ddd",
    background: "#fafafa",
    cursor: "pointer"
  },
  smallButton: {
    marginLeft: 8,
    padding: "4px 8px",
    borderRadius: 6,
    border: "1px solid #ddd",
    background: "#fff",
    cursor: "pointer"
  },
  section: {
    marginBottom: 18,
    paddingBottom: 8,
    borderBottom: "1px solid #f0f0f0"
  },
  sectionTitle: {
    margin: "6px 0 10px 0",
    fontSize: 14,
    color: "#333"
  },
  errorRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  errorText: {
    color: "#b00020",
    fontSize: 13
  },
  pricePoint: {
    minWidth: 110,
    padding: 8,
    borderRadius: 6,
    background: "#f9f9f9",
    border: "1px solid #eee",
    textAlign: "center"
  }
};