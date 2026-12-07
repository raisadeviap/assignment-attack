export type AdminRole = "owner" | "staff";

export type AdminSession = {
  id: string;
  authUserId: string;
  name: string;
  email: string;
  phone: string;
  role: AdminRole;
  status: string;
};

const SESSION_KEY = "levana_admin_session";

export function isAdminRoleValue(rawRole?: string | null): boolean {
  const val = (rawRole || "").trim().toLowerCase();
  return (
    val === "owner" ||
    val === "super_admin" ||
    val === "superadmin" ||
    val === "staff" ||
    val === "admin"
  );
}

export function normalizeAdminRole(rawRole?: string | null): AdminRole {
  const val = (rawRole || "").trim().toLowerCase();
  if (val === "owner" || val === "super_admin" || val === "superadmin") {
    return "owner";
  }
  return "staff";
}

export function isActiveAdminStatus(rawStatus?: string | null): boolean {
  const val = (rawStatus || "active").trim().toLowerCase();
  return (
    val !== "inactive" &&
    val !== "nonaktif" &&
    val !== "suspended" &&
    val !== "blocked"
  );
}

export function saveAdminSession(session: AdminSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function getAdminSession(): AdminSession | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(SESSION_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<AdminSession>;
    if (!parsed.email) return null;
    const role = normalizeAdminRole(parsed.role);
    return {
      id: parsed.id || "",
      authUserId: parsed.authUserId || "",
      name:
        parsed.name || (role === "owner" ? "Owner Levana" : "Staf Operasional"),
      email: parsed.email,
      phone: parsed.phone || "",
      role,
      status: parsed.status || "active",
    };
  } catch {
    return null;
  }
}

export function clearAdminSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_KEY);
}