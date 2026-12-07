"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { clearAdminSession } from "@/lib/adminAuth";

export default function CustomerRouteGuard({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element | null {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let active = true;

    async function verifyCustomerAccess() {
      // Gunakan getSession() dulu agar sesi tidak hilang saat reload
      const { data: sessionData } = await supabase.auth.getSession();
      const authUser = sessionData?.session?.user;

      if (!authUser) {
        router.replace("/auth");
        return;
      }

      const { data: adminRow } = await supabase
        .from("admins")
        .select("id")
        .eq("auth_user_id", authUser.id)
        .maybeSingle();

      if (adminRow) {
        router.replace("/admin");
        return;
      }

      clearAdminSession();

      if (active) setAllowed(true);
    }

    verifyCustomerAccess();
    return () => {
      active = false;
    };
  }, [router]);

  if (!allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-subtle text-xs text-ink-2">
        Memverifikasi sesi pelanggan...
      </div>
    );
  }

  return <>{children}</>;
}