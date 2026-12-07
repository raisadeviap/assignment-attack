"use client";

import React from "react";
import CustomerRouteGuard from "@/components/customer/guards/CustomerRoutesGuards";

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return <CustomerRouteGuard>{children}</CustomerRouteGuard>;
}