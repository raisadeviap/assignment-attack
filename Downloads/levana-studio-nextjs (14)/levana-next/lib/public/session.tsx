"use client";
// Customer session for the public website.
// This is the login / cart-count / wishlist logic that was previously copied
// into every public page (Shop, Product, Style, Guide…), moved into one place.
// The Supabase queries and localStorage keys are unchanged, so the customer
// area (cart, checkout, wishlist pages) keeps working exactly as before.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import type { CatalogProduct } from "@/lib/public/catalog";
import { escapeLike } from "@/lib/escapeLike";

const FALLBACK_CART_KEY = "levana_fallback_cart";
const PENDING_ACTION_KEY = "levana_pending_product_action";

type Toast = { id: number; text: string; type: "success" | "error" };

export type StaffRole = "owner" | "staff" | null;

const STAFF_KEY = "levana_staff_role";
const readStaffCache = (uid: string | null | undefined): StaffRole | undefined => {
  if (!uid || typeof window === "undefined") return undefined;
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(STAFF_KEY) || "null") as { uid: string; role: StaffRole } | null;
    return raw && raw.uid === uid ? raw.role : undefined;
  } catch {
    return undefined;
  }
};

/** Same lookup as the admin route guard: by auth id, then by email. */
async function lookupStaffRole(uid: string, mail: string): Promise<StaffRole> {
  const byId = await supabase.from("admins").select("role, status").eq("auth_user_id", uid).maybeSingle();
  let row = byId.data as { role?: string; status?: string } | null;
  if (!row && mail) {
    const byEmail = await supabase.from("admins").select("role, status").ilike("email", escapeLike(mail)).maybeSingle();
    row = byEmail.data as { role?: string; status?: string } | null;
  }
  if (!row) return null;
  const r = (row.role || "").trim().toLowerCase();
  return r === "owner" || r === "super_admin" || r === "super admin" ? "owner" : "staff";
}

type SessionValue = {
  ready: boolean;
  isLoggedIn: boolean;
  userId: string | null;
  /** "owner" / "staff" when the signed-in account is an admin; null for customers & guests */
  staffRole: StaffRole;
  fullName: string;
  email: string;
  avatarUrl: string;
  cartCount: number;
  wishlistIds: string[];
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string) => Promise<void>;
  addToCart: (product: CatalogProduct, quantity?: number, shadeName?: string, imageUrl?: string) => Promise<boolean>;
  requireLogin: (action: "cart" | "wishlist" | "checkout", redirectTo: string, extra?: Record<string, unknown>) => boolean;
  logout: () => Promise<void>;
  toast: (text: string, type?: "success" | "error") => void;
  toasts: Toast[];
  dismissToast: (id: number) => void;
};

const SessionContext = createContext<SessionValue | null>(null);

function readFallbackCartCount(): number {
  if (typeof window === "undefined") return 0;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(FALLBACK_CART_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.reduce((acc: number, r: { quantity?: number }) => acc + Number(r.quantity || 1), 0) : 0;
  } catch {
    return 0;
  }
}

// ── Shared session snapshot ──────────────────────────────────────────────
// PublicLayout mounts again on every page, so without this the profile, cart and
// wishlist were re-read (twice, one after another) on each navigation.
type Snapshot = {
  userId: string;
  fullName: string;
  email: string;
  avatarUrl: string;
  cartCount: number;
  wishlistIds: string[];
  at: number;
};
const SNAPSHOT_TTL = 5_000; // within 5s reuse; older snapshots render instantly, then refresh in background
let snapshot: Snapshot | null = null;
let snapshotInflight: { userId: string; job: Promise<Snapshot> } | null = null;

async function loadSnapshot(authUserId: string, fallbackEmail: string, meta: Record<string, unknown>): Promise<Snapshot> {
  if (snapshot && snapshot.userId === authUserId && Date.now() - snapshot.at < SNAPSHOT_TTL) return snapshot;
  if (snapshotInflight && snapshotInflight.userId === authUserId) return snapshotInflight.job;
  const job = (async () => {
    // independent queries run in parallel
    const [profileRes, cartRes, wishRes] = await Promise.all([
      supabase.from("profiles").select("name, email, avatar_url").eq("id", authUserId).maybeSingle(),
      supabase.from("carts").select("id").eq("user_id", authUserId).maybeSingle(),
      supabase.from("wishlists").select("*").eq("user_id", authUserId),
    ]);
    let cartCount = 0;
    if (cartRes.data?.id) {
      const { data: items } = await supabase.from("cart_items").select("quantity").eq("cart_id", cartRes.data.id);
      cartCount = (items || []).reduce((acc, r) => acc + Number(r.quantity || 0), 0);
    }
    const profileRow = profileRes.data;
    const resolvedEmail = String(profileRow?.email || fallbackEmail || "");
    const snap: Snapshot = {
      userId: authUserId,
      email: resolvedEmail,
      fullName: String(profileRow?.name || meta.name || meta.full_name || (resolvedEmail ? resolvedEmail.split("@")[0] : "") || "Member Levana"),
      avatarUrl: String(profileRow?.avatar_url || meta.avatar_url || ""),
      cartCount,
      wishlistIds: Array.isArray(wishRes.data) ? wishRes.data.map((w: Record<string, unknown>) => String(w.product_id || w.menu_id || "")).filter(Boolean) : [],
      at: Date.now(),
    };
    snapshot = snap;
    return snap;
  })();
  snapshotInflight = { userId: authUserId, job };
  try {
    return await job;
  } finally {
    if (snapshotInflight?.job === job) snapshotInflight = null;
  }
}

/** Call after the cart or wishlist changes elsewhere (e.g. cart page) so the header refreshes. */
export function invalidateSessionSnapshot() {
  snapshot = null;
}

export function PublicSessionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  // start from the last snapshot so the header renders instantly on page changes
  const [ready, setReady] = useState(() => snapshot !== null);
  const [isLoggedIn, setIsLoggedIn] = useState(() => snapshot !== null);
  const [userId, setUserId] = useState<string | null>(() => snapshot?.userId ?? null);
  const [fullName, setFullName] = useState(() => snapshot?.fullName ?? "Member Levana");
  const [email, setEmail] = useState(() => snapshot?.email ?? "");
  const [avatarUrl, setAvatarUrl] = useState(() => snapshot?.avatarUrl ?? "");
  const [cartCount, setCartCount] = useState(() => snapshot?.cartCount ?? 0);
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => snapshot?.wishlistIds ?? []);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [staffRole, setStaffRole] = useState<StaffRole>(() => readStaffCache(snapshot?.userId) ?? null);

  // Is the signed-in account an admin/owner? (cached per tab)
  useEffect(() => {
    let alive = true;
    if (!userId) {
      setStaffRole(null);
      return;
    }
    const cached = readStaffCache(userId);
    if (cached !== undefined) {
      setStaffRole(cached);
      return;
    }
    (async () => {
      const { data } = await supabase.auth.getUser();
      const role = await lookupStaffRole(userId, data.user?.email || email).catch(() => null);
      if (!alive) return;
      setStaffRole(role);
      try { window.sessionStorage.setItem(STAFF_KEY, JSON.stringify({ uid: userId, role })); } catch { /* ignore */ }
    })();
    return () => { alive = false; };
  }, [userId, email]);

  const toast = useCallback((text: string, type: "success" | "error" = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // keep the shared snapshot in step with local changes (add to cart, wishlist toggles)
  useEffect(() => {
    if (snapshot && userId && snapshot.userId === userId) {
      snapshot = { ...snapshot, cartCount, wishlistIds, fullName, avatarUrl };
    }
  }, [userId, cartCount, wishlistIds, fullName, avatarUrl]);

  useEffect(() => {
    let active = true;

    async function hydrate(authUserId: string | null, fallbackEmail = "", meta: Record<string, unknown> = {}) {
      if (!active) return;
      if (!authUserId) {
        snapshot = null;
        setIsLoggedIn(false);
        setUserId(null);
        setWishlistIds([]);
        setCartCount(readFallbackCartCount());
        setReady(true);
        return;
      }
      setIsLoggedIn(true);
      setUserId(authUserId);
      const snap = await loadSnapshot(authUserId, fallbackEmail, meta);
      if (!active) return;
      setEmail(snap.email);
      setFullName(snap.fullName);
      setAvatarUrl(snap.avatarUrl);
      setCartCount(snap.cartCount);
      setWishlistIds(snap.wishlistIds);
      setReady(true);
    }

    supabase.auth.getSession().then(({ data }) => {
      const user = data?.session?.user ?? null;
      hydrate(user?.id ?? null, user?.email ?? "", (user?.user_metadata as Record<string, unknown>) || {});
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session?.user) hydrate(session.user.id, session.user.email ?? "", (session.user.user_metadata as Record<string, unknown>) || {});
      else if (event === "SIGNED_OUT") hydrate(null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  /** Guests are sent to /auth (with a redirect back) — PRD "Login Required". */
  const requireLogin = useCallback(
    (action: "cart" | "wishlist" | "checkout", redirectTo: string, extra: Record<string, unknown> = {}) => {
      if (isLoggedIn && userId && staffRole) {
        toast("Akun admin hanya untuk melihat toko. Pakai akun customer untuk berbelanja.", "error");
        return false;
      }
      if (isLoggedIn && userId) return true;
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(PENDING_ACTION_KEY, JSON.stringify({ action, redirectTo, ...extra }));
      }
      toast("Masuk dulu untuk melanjutkan belanja", "error");
      router.push(`/auth?redirect=${encodeURIComponent(redirectTo || pathname || "/")}`);
      return false;
    },
    [isLoggedIn, userId, staffRole, router, pathname, toast],
  );

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!requireLogin("wishlist", pathname || "/shop", { productId })) return;
      const exists = wishlistIds.includes(productId);
      setWishlistIds((prev) => (exists ? prev.filter((x) => x !== productId) : [...prev, productId]));

      // saved on the server (see /api/wishlist); the browser only does it itself when the
      // server key is not configured
      let errorText: string | null = null;
      try {
        const { data: sess } = await supabase.auth.getSession();
        const res = await fetch("/api/wishlist", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${sess?.session?.access_token || ""}` },
          body: JSON.stringify({ productId, action: exists ? "remove" : "add" }),
        });
        if (res.status === 503) {
          if (exists) {
            const { error } = await supabase.from("wishlists").delete().eq("user_id", userId).eq("product_id", productId);
            errorText = error?.message || null;
          } else {
            const { data: found } = await supabase.from("wishlists").select("id").eq("user_id", userId).eq("product_id", productId);
            if (!found?.length) {
              const { error } = await supabase.from("wishlists").insert({ user_id: userId, product_id: productId });
              errorText = error?.message || null;
            }
          }
        } else if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          errorText = j.error || "Wishlist gagal disimpan.";
        }
      } catch {
        errorText = "Koneksi terputus. Coba lagi.";
      }

      if (errorText) {
        // undo the optimistic change
        setWishlistIds((prev) => (exists ? [...prev, productId] : prev.filter((x) => x !== productId)));
        toast(errorText, "error");
        return;
      }
      invalidateSessionSnapshot();
      toast(exists ? "Dihapus dari wishlist" : "Disimpan ke wishlist");
    },
    [requireLogin, pathname, wishlistIds, userId, toast],
  );

  /** Same persistence as the original product page (`carts` + `cart_items`, plus the local fallback list). */
  const addToCart = useCallback(
    async (product: CatalogProduct, quantity = 1, shadeName?: string, imageUrl?: string) => {
      if (!requireLogin("cart", `/product/${encodeURIComponent(product.id)}`, { productId: product.id, quantity })) return false;
      let qty = Math.max(1, quantity);

      // cart row + what is already in the cart for this product
      let cartId: string | undefined;
      let row: { id: string; quantity: number } | null = null;
      if (userId) {
        const { data: existingCart } = await supabase.from("carts").select("id").eq("user_id", userId).maybeSingle();
        cartId = existingCart?.id;
        if (!cartId) {
          const { data: created } = await supabase.from("carts").insert({ user_id: userId }).select("id").single();
          cartId = created?.id;
        }
        if (cartId) {
          const { data } = await supabase.from("cart_items").select("id, quantity").eq("cart_id", cartId).eq("menu_id", product.id).maybeSingle();
          row = data ? { id: String(data.id), quantity: Number(data.quantity || 0) } : null;
        }
      }

      // never more than the current stock (read fresh — the page may be old)
      const { data: fresh } = await supabase.from("menus").select("stock").eq("id", product.id).maybeSingle();
      const stockRaw = fresh?.stock ?? product.stock;
      if (stockRaw !== null && stockRaw !== undefined) {
        const stock = Math.max(0, Number(stockRaw));
        const inCart = row?.quantity || 0;
        const room = stock - inCart;
        if (room <= 0) {
          toast(stock === 0 ? "Stok warna ini sedang habis" : `Stok tinggal ${stock} dan semuanya sudah ada di keranjangmu`, "error");
          return false;
        }
        if (qty > room) qty = room;
      }

      if (typeof window !== "undefined") {
        let list: unknown[] = [];
        try {
          list = JSON.parse(window.localStorage.getItem(FALLBACK_CART_KEY) || "[]");
        } catch {
          list = [];
        }
        const variant = (shadeName || product.color).toUpperCase();
        const same = (list as Record<string, unknown>[]).find((r) => r && r.id === product.id && String(r.variant || "").toUpperCase() === variant);
        if (same) same.quantity = Number(same.quantity || 0) + qty;
        else list.push({ id: product.id, menu_id: product.id, name: product.name, price: product.price, quantity: qty, imageUrl: imageUrl || product.imageUrl, variant });
        window.localStorage.setItem(FALLBACK_CART_KEY, JSON.stringify(list));
      }
      // cart_items uses `menu_id` (same column as the customer cart & checkout pages)
      if (cartId) {
        if (row?.id) await supabase.from("cart_items").update({ quantity: row.quantity + qty }).eq("id", row.id);
        else await supabase.from("cart_items").insert({ cart_id: cartId, menu_id: product.id, quantity: qty });
      }
      setCartCount((c) => c + qty);
      toast(qty < Math.max(1, quantity) ? `Hanya ${qty} lagi yang tersedia — ${qty} × ${product.color} ditambahkan` : `${qty} × ${product.color} ditambahkan ke keranjang`);
      return true;
    },
    [requireLogin, userId, toast],
  );

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    setIsLoggedIn(false);
    setUserId(null);
    setStaffRole(null);
    try { window.sessionStorage.removeItem(STAFF_KEY); } catch { /* ignore */ }
    router.push("/auth");
    router.refresh();
  }, [router]);

  const value = useMemo<SessionValue>(
    () => ({
      ready, isLoggedIn, userId, staffRole, fullName, email, avatarUrl, cartCount, wishlistIds,
      isWishlisted: (id: string) => wishlistIds.includes(id),
      toggleWishlist, addToCart, requireLogin, logout, toast, toasts, dismissToast,
    }),
    [ready, isLoggedIn, userId, staffRole, fullName, email, avatarUrl, cartCount, wishlistIds, toggleWishlist, addToCart, requireLogin, logout, toast, toasts, dismissToast],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function usePublicSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("usePublicSession must be used inside <PublicLayout>");
  return ctx;
}
