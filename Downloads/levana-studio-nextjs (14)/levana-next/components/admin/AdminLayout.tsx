"use client";

import React from "react";
import Sidebar from "@/components/admin/Sidebar";
import AdminTopbar from "@/components/admin/AdminTopbar";
import AdminRouteGuard from "@/components/admin/guards/AdminRouteGuard";

type AdminLayoutProps = {
  children: React.ReactNode;
  ownerOnly?: boolean;
};

export default function AdminLayout({
  children,
  ownerOnly = false,
}: AdminLayoutProps): React.JSX.Element {
  return (
    <AdminRouteGuard ownerOnly={ownerOnly}>
      <div className="flex min-h-screen bg-canvas text-ink">
        {/* sidebar stays put; only the content column scrolls */}
        <div className="sticky top-0 flex h-screen shrink-0">
          <Sidebar />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <AdminTopbar />
          <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </AdminRouteGuard>
  );
}