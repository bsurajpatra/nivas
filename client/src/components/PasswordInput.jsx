/**
 * Accessible password input with an inline Eye / EyeOff visibility toggle button.
 * Reused across Login, ResetPassword, and ProfilePanel password fields.
 */
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function PasswordInput({
  value,
  onChange,
  placeholder = "••••••••",
  minLength,
  required = false,
  leftIcon: LeftIcon = null,
  autoComplete,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      {LeftIcon && (
        <LeftIcon className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6872]" />
      )}
      <input
        type={visible ? "text" : "password"}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        minLength={minLength}
        required={required}
        autoComplete={autoComplete}
        className={`w-full rounded-xl border border-[#E2DBD0] bg-white py-2.5 pr-10 text-sm outline-none focus:border-[#D96B43] ${
          LeftIcon ? "pl-10" : "pl-3.5"
        }`}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className="absolute right-2.5 top-2 rounded-lg p-1 text-[#5A6872] transition hover:bg-[#F1ECE4] hover:text-[#18222B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B43]"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
