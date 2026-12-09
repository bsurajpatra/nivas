/**
 * Gate security console for 6-digit visitor pass check-in / check-out
 * and monitoring visitors currently inside the community.
 */
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, LogIn, LogOut as ExitIcon } from "lucide-react";
import Navbar from "../components/Navbar";
import StatusBadge from "../components/StatusBadge";
import apiClient from "../api/client";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function GuardGate() {
  const [passCode, setPassCode] = useState("");
  const [passes, setPasses] = useState([]);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const activeInsideCount = passes.filter(
    (p) => String(p.status).toLowerCase() === "checked in"
  ).length;
  useDocumentTitle("Gate Security", activeInsideCount);

  const loadGateLog = useCallback(async () => {
    try {
      const { data } = await apiClient.get("/visitors/gate");
      setPasses(data?.passes || data || []);
    } catch {
      // Fallback to general visitor list if dedicated /gate endpoint is absent.
      apiClient
        .get("/visitors")
        .then(({ data }) => setPasses(data?.passes || data || []))
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    loadGateLog();
  }, [loadGateLog]);

  const handleGateAction = async (action) => {
    const cleaned = passCode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setFeedback({ type: "error", message: "Enter a valid 6-digit visitor code." });
      return;
    }

    setFeedback({ type: "", message: "" });
    try {
      await apiClient.post(`/visitors/${action}`, { passCode: cleaned });
      setPassCode("");
      setFeedback({
        type: "success",
        message:
          action === "checkin"
            ? `Visitor ${cleaned} checked in.`
            : `Visitor ${cleaned} checked out.`,
      });
      loadGateLog();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.message || `Failed to ${action} visitor.`,
      });
    }
  };

  const activeVisitors = passes.filter(
    (p) => String(p.status).toLowerCase() === "checked in"
  );

  return (
    <div className="min-h-screen">
      <Navbar />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold text-[#18222B]">Gate Security</h1>
          <p className="text-sm text-[#5A6872]">
            Verify 6-digit resident visitor codes for entry check-in and exit check-out.
          </p>
        </div>

        {feedback.message && (
          <div
            className="rounded-xl px-4 py-3 text-sm font-medium"
            style={{
              backgroundColor:
                feedback.type === "error"
                  ? "var(--status-danger-bg)"
                  : "var(--status-success-bg)",
              color:
                feedback.type === "error"
                  ? "var(--status-danger-fg)"
                  : "var(--status-success-fg)",
            }}
          >
            {feedback.message}
          </div>
        )}

        <section className="rounded-2xl border border-[#E2DBD0] bg-white p-6">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-[#18222B]">
            <ShieldCheck className="h-5 w-5 text-[#D96B43]" />
            Verify 6-Digit Visitor Pass
          </h2>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={passCode}
              onChange={(e) => setPassCode(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter 6-digit code"
              className="flex-1 rounded-xl border border-[#E2DBD0] px-4 py-3 font-mono text-lg tracking-widest outline-none focus:border-[#D96B43]"
            />
            <button
              type="button"
              onClick={() => handleGateAction("checkin")}
              className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <LogIn className="h-4 w-4" />
              Check In
            </button>
            <button
              type="button"
              onClick={() => handleGateAction("checkout")}
              className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
              style={{ backgroundColor: "var(--brand-secondary)" }}
            >
              <ExitIcon className="h-4 w-4" />
              Check Out
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
          <h2 className="mb-4 text-base font-bold text-[#18222B]">
            Active Visitors Inside ({activeVisitors.length})
          </h2>

          {activeVisitors.length === 0 ? (
            <p className="text-sm text-[#5A6872]">No visitors currently checked in.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {activeVisitors.map((visitor) => (
                <div
                  key={visitor._id}
                  className="flex items-center justify-between rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4"
                >
                  <div>
                    <p className="font-semibold text-[#18222B]">{visitor.visitorName}</p>
                    <p className="text-xs text-[#5A6872]">
                      Flat {visitor.flatId?.flatNumber || visitor.flatNumber || "—"} • {visitor.purpose}
                    </p>
                    <p className="mt-1 font-mono text-xs font-bold text-[#D96B43]">
                      Code: {visitor.passCode || visitor.code}
                    </p>
                  </div>
                  <StatusBadge status={visitor.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
