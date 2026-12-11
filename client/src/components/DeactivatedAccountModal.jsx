/**
 * Modal displayed immediately when an authenticated user's account is deactivated
 * while they are logged in, prompting them to return to Sign In.
 */
import { ShieldAlert } from "lucide-react";

export default function DeactivatedAccountModal({ message, onAcknowledge }) {
  if (!message) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="deactivated-account-title"
      aria-describedby="deactivated-account-desc"
    >
      <div
        className="w-full max-w-md rounded-2xl border p-6 shadow-xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="mb-3 flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: "var(--status-danger-bg)",
              color: "var(--status-danger-fg)",
            }}
          >
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h2
            id="deactivated-account-title"
            className="text-lg font-bold text-[#18222B]"
          >
            Account Deactivated
          </h2>
        </div>

        <p
          id="deactivated-account-desc"
          className="text-sm leading-relaxed text-[#5A6872]"
        >
          {message}
        </p>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onAcknowledge}
            className="rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-95"
            style={{ backgroundColor: "var(--brand-primary)" }}
          >
            Go to Sign In
          </button>
        </div>
      </div>
    </div>
  );
}
