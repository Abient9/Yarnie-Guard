import { useMemo, useId } from "react";

/**
 * Pakistan phone input.
 * - Locked +92 prefix (non-editable).
 * - Accepts only digits, auto-strips a leading 0.
 * - Max 10 digits after +92.
 * - Emits full E.164 value (e.g. "+923001234567") or "" when empty.
 */
export function normalizePkLocal(input: string): string {
  let digits = (input || "").replace(/\D/g, "");
  if (digits.startsWith("0092")) digits = digits.slice(4);
  else if (digits.startsWith("92") && digits.length > 10) digits = digits.slice(2);
  while (digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, 10);
}

/** True only for a full +92 mobile number: +92 followed by 10 digits starting with 3. */
export function isValidPkMobile(value: string): boolean {
  return /^\+923\d{9}$/.test(value || "");
}

/**
 * Friendly, PK-specific message for a phone value.
 * Pass the local part (digits after +92) or the full +92 value.
 * Returns null when the value is valid (or empty and not required).
 */
export function pkPhoneErrorMessage(value: string, required = false): string | null {
  const local = value?.startsWith("+92") ? value.slice(3) : normalizePkLocal(value || "");
  if (!local) {
    return required ? "Phone number is required." : null;
  }
  if (local.length < 10) {
    return "Number looks too short. Enter your 10-digit number after +92 (e.g. 300 1234567).";
  }
  if (local.length > 10) {
    return "Number is too long. Pakistan mobile numbers are 10 digits after +92.";
  }
  if (!local.startsWith("3")) {
    return "Enter a Pakistan mobile number. It should start with 3 (like 03001234567).";
  }
  return null;
}

export function PKPhoneInput({
  label = "Phone / WhatsApp *",
  value,
  onChange,
  required,
  placeholder = "300 1234567",
}: {
  label?: string;
  value: string;
  onChange: (fullE164: string) => void;
  required?: boolean;
  placeholder?: string;
}) {
  const local = useMemo(() => {
    if (!value) return "";
    if (value.startsWith("+92")) return value.slice(3);
    return normalizePkLocal(value);
  }, [value]);

  // Only surface inline errors once the user has typed something.
  const errorMsg = local.length > 0 ? pkPhoneErrorMessage(local, false) : null;
  const invalid = !!errorMsg;
  const errorId = useId();

  return (
    <label className="block">
      <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <div
        className={`mt-1 flex items-stretch bg-background ring-1 rounded-xl overflow-hidden focus-within:ring-primary ${
          invalid ? "ring-destructive" : "ring-border"
        }`}
      >
        <span
          aria-hidden
          className="grid place-items-center px-3 bg-muted text-sm font-mono select-none border-r border-border"
        >
          +92
        </span>
        <input
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={local}
          required={required}
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(e) => {
            const next = normalizePkLocal(e.target.value);
            onChange(next ? `+92${next}` : "");
          }}
          onPaste={(e) => {
            e.preventDefault();
            const pasted = e.clipboardData.getData("text");
            const next = normalizePkLocal(pasted);
            onChange(next ? `+92${next}` : "");
          }}
          className="flex-1 bg-transparent px-3 py-3 text-sm focus:outline-none"
        />
      </div>
      {invalid && (
        <span id={errorId} className="mt-1 block text-[11px] text-destructive">
          {errorMsg}
        </span>
      )}
    </label>
  );
}
