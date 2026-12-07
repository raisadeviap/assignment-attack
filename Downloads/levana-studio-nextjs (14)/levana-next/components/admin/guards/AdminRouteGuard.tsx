"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { escapeLike } from "@/lib/escapeLike";
import {
  clearAdminSession,
  getAdminSession,
  isActiveAdminStatus,
  normalizeAdminRole,
  saveAdminSession,
} from "@/lib/adminAuth";

type AdminRouteGuardProps = {
  children: React.ReactNode;
  ownerOnly?: boolean;
};

export default function AdminRouteGuard({
  children,
  ownerOnly = false,
}: AdminRouteGuardProps): React.JSX.Element | null {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let active = true;

    async function verifyAdminAccess() {
      // Gunakan getSession() dulu agar membaca token dari localStorage secara instan saat reload
      const { data: sessionData } = await supabase.auth.getSession();
      const authUser = sessionData?.session?.user;

      if (!authUser) {
        clearAdminSession();
        router.replace("/auth");
        return;
      }

      let { data: adminRow } = await supabase
        .from("admins")
        .select("id, auth_user_id, full_name, email, phone, role, status")
        .eq("auth_user_id", authUser.id)
        .maybeSingle();

      if (!adminRow && authUser.email) {
        const byEmail = await supabase
          .from("admins")
          .select("id, auth_user_id, full_name, email, phone, role, status")
          .ilike("email", escapeLike(authUser.email))
          .maybeSingle();
        adminRow = byEmail.data ?? null;
      }

      if (!adminRow || !isActiveAdminStatus(adminRow.status)) {
        clearAdminSession();
        router.replace("/");
        return;
      }

      const role = normalizeAdminRole(adminRow.role);

      if (ownerOnly && role !== "owner") {
        router.replace("/admin");
        return;
      }

      const currentStored = getAdminSession();
      if (
        !currentStored ||
        currentStored.email !== (adminRow.email || authUser.email)
      ) {
        saveAdminSession({
          id: String(adminRow.id),
          authUserId: String(adminRow.auth_user_id || authUser.id),
          name:
            (adminRow.full_name || "").trim() ||
            (role === "owner" ? "Owner Levana" : "Staf Operasional"),
          email: adminRow.email || authUser.email || "",
          phone: adminRow.phone || "",
          role,
          status: adminRow.status || "active",
        });
      }

      if (active) setAllowed(true);
    }

    verifyAdminAccess();
    return () => {
      active = false;
    };
  }, [router, ownerOnly]);

  if (!allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-subtle text-xs text-ink-2">
        Memverifikasi hak akses portal admin...
      </div>
    );
  }

  return <>{children}</>;
}