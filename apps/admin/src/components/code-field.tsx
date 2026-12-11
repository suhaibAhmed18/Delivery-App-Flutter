import { TextField } from "./ui/field";

/** A 6-digit code from an email or an authenticator app. */
export function CodeField({ label, error, defaultValue }: { label: string; error?: string; defaultValue?: string }) {
  return (
    <TextField
      label={label}
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9 ]*"
      maxLength={7}
      required
      defaultValue={defaultValue}
      error={error}
      className="[&_input]:tabular [&_input]:text-[22px] [&_input]:font-extrabold [&_input]:tracking-[0.3em]"
    />
  );
}
