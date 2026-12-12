import { redirect } from "next/navigation";

/** The operations panel opens on the applications waiting for review. */
export default function AdminHome() {
  redirect("/admin/applications");
}
