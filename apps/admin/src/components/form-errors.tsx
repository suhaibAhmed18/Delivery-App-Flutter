import type { FormState } from "@/lib/auth-forms";

import { Notice } from "./ui/notice";

/** The form-level message after a submit: an error, or a notice. */
export function FormMessage({ state }: { state: FormState }) {
  if (state.error) return <Notice tone="error">{state.error}</Notice>;
  if (state.notice) return <Notice tone="success">{state.notice}</Notice>;
  return null;
}
