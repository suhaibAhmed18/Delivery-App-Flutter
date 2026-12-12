import { redirect } from "next/navigation";

import { callService } from "@/lib/api";
import { requireViewer } from "@/lib/session";

/**
 * Where Stripe sends the restaurant after paying. Asks the service to
 * confirm the payment with Stripe (it reads the application's own checkout,
 * so nothing in this address is trusted), then shows where things stand.
 */
export async function GET() {
  const viewer = await requireViewer("/restaurant");
  try {
    await callService("/v1/merchant/application/confirm", { token: viewer.token, method: "POST" });
  } catch {
    // The restaurant page shows the current state either way.
  }
  redirect("/restaurant?paid=1");
}
