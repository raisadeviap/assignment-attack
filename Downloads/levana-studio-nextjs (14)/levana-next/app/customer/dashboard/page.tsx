import { redirect } from "next/navigation";

// The "Ringkasan" account page was removed; keep old links and bookmarks working.
export default function CustomerDashboardRedirect() {
  redirect("/customer/orders");
}
