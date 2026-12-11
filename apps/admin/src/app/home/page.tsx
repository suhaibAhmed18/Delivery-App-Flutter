import { redirect } from "next/navigation";

import { homeFor, requireViewer } from "@/lib/session";

/** Sends someone who just signed in to their panel or their account. */
export default async function HomeRedirect() {
  const viewer = await requireViewer("/home");
  redirect(homeFor(viewer.roles));
}
