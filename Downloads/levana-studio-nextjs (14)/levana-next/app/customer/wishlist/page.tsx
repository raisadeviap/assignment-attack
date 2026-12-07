"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  Search,
  ShoppingBag,
  ChevronDown,
  ChevronRight,
  User,
  ClipboardList,
  LogOut,
  Heart,
  MapPin,
  Mail,
  MessageCircle,
  Package,
  ArrowRight,
  X,
} from "lucide-react";

import PublicLayout from "@/components/public/PublicLayout";
import { Breadcrumb } from "@/components/public/ui";
import { enrichWishlistRows } from "@/lib/public/cartMerge";
import AccountSidebar from "@/components/public/AccountSidebar";
import { invalidateSessionSnapshot } from "@/lib/public/session";

type WishlistItem = {
  id: string;
  productId: string;
  name: string;
  categoryTag: string;
  materialTone: string;
  sizeLabel: string;
  description: string;
  price: number;
  stockAvailable: boolean;
  imageUrl: string;
  createdAt: string;
};

type SortOption = "newest" | "price_asc" | "price_desc" | "name_asc";

const ADMIN_SESSION_KEY = "levana_admin_session";

function clearStaleAdminSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ADMIN_SESSION_KEY);
}

function formatRupiah(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

function normalizeWishlistRecord(
  raw: Record<string, unknown>,
  fallbackIndex = 0
): WishlistItem {
  const id = String(
    raw.id || raw.product_id || raw.productId || `wish-${fallbackIndex}`
  );
  const productId = String(
    raw.product_id || raw.productId || raw.id || `wish-${fallbackIndex}`
  );
  const name = String(
    raw.product_name || raw.name || "Espresso Klasik"
  );
  const rawVariant = String(raw.variant || raw.variantLabel || "").trim();
  const materialTone = String(
    raw.materialTone ||
      raw.material_tone ||
      (rawVariant ? `MODAL VISCOSE • ${rawVariant.toUpperCase()}` : "MODAL VISCOSE • DEEP EARTH TONE")
  );
  const sizeLabel = String(raw.sizeLabel || raw.size_label || "155 × 60 cm");
  const description = String(
    raw.description ||
      "Warna kopi pekat serbaguna yang menjadi fondasi lemari kapsul harian dengan jatuh kain lembut."
  );

  return {
    id,
    productId,
    name,
    categoryTag: String(raw.categoryTag || raw.category_tag || "ESENSIAL NETRAL"),
    materialTone,
    sizeLabel,
    description,
    price: Number(raw.price || 119000),
    stockAvailable:
      raw.stockAvailable === false || raw.stock_available === false
        ? false
        : true,
    imageUrl: String(
      raw.image_url ||
        raw.imageUrl ||
        raw.image ||
        "/images/product-burgundy.png"
    ),
    createdAt: String(
      raw.created_at ||
        raw.createdAt ||
        new Date(Date.now() - fallbackIndex * 60000).toISOString()
    ),
  };
}

export default function CustomerWishlistPage(): React.JSX.Element {
  const router = useRouter();
  const profileRef = useRef<HTMLDivElement | null>(null);

  const [userId, setUserId] = useState<string | null>(null);
  const [fullName, setFullName] = useState<string>("Member Levana");
  const [email, setEmail] = useState<string>("");
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [menuOpen, setMenuOpen] = useState<boolean>(false);

  const [items, setItems] = useState<WishlistItem[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [loadingWishlist, setLoadingWishlist] = useState<boolean>(true);
  const [cartCount, setCartCount] = useState<number>(0);
  const [activeOrdersCount, setActiveOrdersCount] = useState<number>(0);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const persistWishlistLocal = (
    uid: string | null,
    nextList: WishlistItem[]
  ) => {
    if (typeof window === "undefined") return;
    try {
      const payload = JSON.stringify(nextList);
      if (uid) {
        window.localStorage.setItem(`levana_wishlist_${uid}`, payload);
      }
      window.localStorage.setItem("levana_wishlist", payload);
    } catch {
      // abaikan jika storage penuh
    }
  };

  useEffect(() => {
    let active = true;

    async function loadWishlistPage() {
      const { data: sessionData } = await supabase.auth.getSession();
      const authUser = sessionData?.session?.user;

      if (!authUser) {
        router.replace(`/auth?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }

      clearStaleAdminSession();

      if (!active) return;
      setUserId(authUser.id);

      const { data: profileRow } = await supabase
        .from("profiles")
        .select("name, email, avatar_url, role")
        .eq("id", authUser.id)
        .maybeSingle();

      const roleVal = String(profileRow?.role || "customer")
        .trim()
        .toLowerCase();
      if (roleVal === "owner" || roleVal === "staff" || roleVal === "admin") {
        router.replace("/admin");
        return;
      }

      const meta = authUser.user_metadata || {};
      if (active) {
        setFullName(
          String(
            profileRow?.name ||
              meta.name ||
              authUser.email?.split("@")[0] ||
              "Member Levana"
          )
        );
        setEmail(String(profileRow?.email || authUser.email || ""));
        if (profileRow?.avatar_url || meta.avatar_url) {
          setAvatarUrl(String(profileRow?.avatar_url || meta.avatar_url));
        }
      }

      const collected: WishlistItem[] = [];
      const seenKeys = new Set<string>();

      const pushUnique = (raw: Record<string, unknown>, idx: number) => {
        const mapped = normalizeWishlistRecord(raw, idx);
        const key = mapped.productId;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          collected.push(mapped);
        }
      };

      const { data: wishRows, error: wishError } = await supabase
        .from("wishlists")
        .select("*")
        .eq("user_id", authUser.id)
        .order("created_at", { ascending: false });

      if (Array.isArray(wishRows)) {
        (await enrichWishlistRows(wishRows as Record<string, unknown>[])).forEach((row, idx) =>
          pushUnique(row as Record<string, unknown>, idx)
        );
      }

      // the database is the source of truth; the local copy is only used when it can't be read
      if (wishError && typeof window !== "undefined") {
        const keys = [`levana_wishlist_${authUser.id}`, "levana_wishlist"];
        for (const k of keys) {
          const rawLocal = window.localStorage.getItem(k);
          if (!rawLocal) continue;
          try {
            const parsed = JSON.parse(rawLocal);
            if (Array.isArray(parsed)) {
              parsed.forEach((entry, idx) => {
                if (entry && typeof entry === "object") {
                  pushUnique(entry as Record<string, unknown>, idx);
                }
              });
            }
          } catch {
            // abaikan JSON tidak valid
          }
        }
      }

      if (active) {
        setItems(collected);
        persistWishlistLocal(authUser.id, collected);
      }

      let resolvedCartQty = 0;
      const { data: cartRow } = await supabase
        .from("carts")
        .select("id")
        .eq("user_id", authUser.id)
        .maybeSingle();

      if (cartRow?.id) {
        const { data: cartItems } = await supabase
          .from("cart_items")
          .select("quantity")
          .eq("cart_id", cartRow.id);

        if (Array.isArray(cartItems)) {
          resolvedCartQty = cartItems.reduce(
            (sum, r) => sum + Math.max(1, Number(r.quantity || 1)),
            0
          );
        }
      }

      if (resolvedCartQty === 0 && typeof window !== "undefined") {
        const rawFallbackCart = window.localStorage.getItem(
          "levana_fallback_cart"
        );
        if (rawFallbackCart) {
          try {
            const arr = JSON.parse(rawFallbackCart);
            if (Array.isArray(arr)) {
              resolvedCartQty = arr.reduce(
                (sum, r) =>
                  sum +
                  Math.max(
                    1,
                    Number((r as Record<string, unknown>).quantity || 1)
                  ),
                0
              );
            }
          } catch {
            // abaikan
          }
        }
      }

      if (active) {
        setCartCount(resolvedCartQty);
      }

      const { data: orderRows } = await supabase
        .from("orders")
        .select("id, status")
        .eq("user_id", authUser.id);

      if (Array.isArray(orderRows) && active) {
        const activeCount = orderRows.filter(
          (o) =>
            ![
              "completed",
              "delivered",
              "cancelled",
              "canceled",
              "selesai",
              "batal",
            ].includes(String(o.status || "").trim().toLowerCase())
        ).length;
        setActiveOrdersCount(activeCount);
      }

      if (active) {
        setLoadingWishlist(false);
      }
    }

    loadWishlistPage();
    return () => {
      active = false;
    };
  }, [router]);

  const sortedItems = useMemo(() => {
    const copy = [...items];
    if (sortBy === "price_asc") {
      return copy.sort((a, b) => a.price - b.price);
    }
    if (sortBy === "price_desc") {
      return copy.sort((a, b) => b.price - a.price);
    }
    if (sortBy === "name_asc") {
      return copy.sort((a, b) => a.name.localeCompare(b.name, "id"));
    }
    return copy.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [items, sortBy]);

  const handleToggleRemoveWishlist = async (id: string) => {
    const updated = items.filter((item) => item.id !== id);
    setItems(updated);
    persistWishlistLocal(userId, updated);
    setActionNotice("Item dihapus dari Wishlist Saya.");

    if (userId) {
      const target = items.find((item) => item.id === id);
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sess?.session?.access_token || ""}` },
        body: JSON.stringify({ productId: target?.productId, action: "remove" }),
      }).catch(() => null);
      if (!res || !res.ok) {
        await supabase.from("wishlists").delete().eq("id", id).eq("user_id", userId);
      }
      invalidateSessionSnapshot();
    }
  };

  const handleAddToCart = async (item: WishlistItem) => {
    const cartEntry = {
      id: item.productId,
      name: item.name,
      variant: item.name,
      spec: `${item.name} • ${item.sizeLabel} • Double Stitch`,
      price: item.price,
      imageUrl: item.imageUrl || "/images/product-burgundy.png",
      quantity: 1,
    };

    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem("levana_fallback_cart");
        const parsed = raw ? JSON.parse(raw) : [];
        const existing = Array.isArray(parsed) ? parsed : [];
        existing.push(cartEntry);
        window.localStorage.setItem(
          "levana_fallback_cart",
          JSON.stringify(existing)
        );
      } catch {
        // abaikan jika storage penuh
      }
    }

    if (userId) {
      let activeCartId: string | null = null;
      const { data: existingCart } = await supabase
        .from("carts")
        .select("id")
        .eq("user_id", userId)
        .maybeSingle();

      if (existingCart?.id) {
        activeCartId = String(existingCart.id);
      } else {
        const { data: createdCart } = await supabase
          .from("carts")
          .insert({ user_id: userId })
          .select("id")
          .maybeSingle();
        if (createdCart?.id) activeCartId = String(createdCart.id);
      }

      if (activeCartId) {
        const uuidPattern =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (uuidPattern.test(item.productId)) {
          const { data: existingItem } = await supabase
            .from("cart_items")
            .select("id, quantity")
            .eq("cart_id", activeCartId)
            .eq("menu_id", item.productId)
            .maybeSingle();

          if (existingItem?.id) {
            await supabase
              .from("cart_items")
              .update({ quantity: Number(existingItem.quantity || 1) + 1 })
              .eq("id", existingItem.id);
          } else {
            await supabase.from("cart_items").insert({
              cart_id: activeCartId,
              menu_id: item.productId,
              quantity: 1,
            });
          }
        }
      }
    }

    setCartCount((prev) => prev + 1);
    setActionNotice(`"${item.name}" berhasil dimasukkan ke keranjang.`);
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    clearStaleAdminSession();
    await supabase.auth.signOut();
    router.push("/auth");
    router.refresh();
  };

  const firstName =
    fullName.trim().split(/\s+/)[0] ||
    (email ? email.split("@")[0] : "Member");

  const initials =
    fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "AS";

  return (
    <PublicLayout>
      <div className="text-ink">

      {/* Main Content */}
      <div className="container-page pt-6 pb-20">
        <Breadcrumb items={[{ label: "Beranda", href: "/" }, { label: "Akun saya", href: "/customer/profile" }, { label: "Wishlist" }]} />

        {actionNotice && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-success/25 bg-success-soft px-4 py-2.5 text-xs text-success">
            <span>{actionNotice}</span>
            <div className="flex items-center gap-3">
              <Link
                href="/customer/cart"
                className="font-semibold underline hover:text-success"
              >
                Lihat Keranjang
              </Link>
              <button
                type="button"
                onClick={() => setActionNotice(null)}
                className="text-success hover:text-success"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <AccountSidebar className="lg:col-span-3" />

          {/* Kolom Kanan: Wishlist Saya */}
          <div className="lg:col-span-9">
            <section className="rounded-xl border border-line bg-surface p-6">
              {/* Top Heading & Sort Dropdown */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-5">
                <div className="flex items-center gap-2.5">
                  <Heart className="h-5 w-5 fill-brand text-brand" />
                  <h1 className="font-serif text-2xl text-ink font-medium">
                    Wishlist Saya
                  </h1>
                  <span className="text-sm font-medium text-ink-2">
                    ({items.length})
                  </span>
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-line bg-subtle px-3 py-1.5 text-2xs">
                  <span className="font-semibold tracking-caps text-ink-2 uppercase">
                    URUTKAN:
                  </span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    aria-label="Urutkan wishlist"
                    className="bg-transparent font-semibold text-ink outline-none"
                  >
                    <option value="newest">Terbaru Ditambahkan</option>
                    <option value="price_asc">Harga Terendah</option>
                    <option value="price_desc">Harga Tertinggi</option>
                    <option value="name_asc">Nama A–Z</option>
                  </select>
                </div>
              </div>

              {loadingWishlist ? (
                <div className="py-12 text-center text-xs text-ink-2">
                  Memuat daftar wishlist...
                </div>
              ) : sortedItems.length === 0 ? (
                <div className="py-12 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-subtle text-brand">
                    <Heart className="h-5 w-5" />
                  </div>
                  <h2 className="mt-3 text-lg font-medium text-ink">
                    Wishlist Masih Kosong
                  </h2>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-ink-2">
                    Kamu belum menyimpan produk favorit apa pun. Mulai
                    jelajahi koleksi Mini Pashmina kami.
                  </p>
                  <div className="mt-5">
                    <Link
                      href="/shop"
                      className="btn-primary btn-sm"
                    >
                      <span>Jelajahi produk</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {sortedItems.map((item) => (
                    <article
                      key={item.id}
                      className="flex flex-col justify-between rounded-xl border border-line bg-surface p-3 transition hover:border-line-strong"
                    >
                      <div>
                        {/* Photo Container */}
                        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-subtle">
                          <Link
                            href={`/product/${encodeURIComponent(
                              item.productId
                            )}`}
                            className="block h-full w-full"
                          >
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="h-full w-full object-cover transition duration-300"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-ink-3">
                                <Package className="h-8 w-8" />
                              </div>
                            )}
                          </Link>

                          <span className="pointer-events-none absolute top-2.5 left-2.5 rounded bg-surface/95 px-2 py-0.5 text-2xs font-semibold tracking-caps text-ink uppercase shadow-xs">
                            {item.categoryTag}
                          </span>

                          <button
                            type="button"
                            onClick={() => handleToggleRemoveWishlist(item.id)}
                            aria-label={`Hapus ${item.name} dari wishlist`}
                            title="Hapus dari wishlist"
                            className="absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-surface/95 text-brand shadow-xs transition hover:bg-surface"
                          >
                            <Heart className="h-3.5 w-3.5 fill-brand text-brand" />
                          </button>

                          <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded bg-ink/80 px-2 py-0.5 text-2xs font-semibold text-white">
                            {item.sizeLabel}
                          </span>
                        </div>

                        {/* Metadata & Title */}
                        <div className="mt-3">
                          <p className="truncate text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                            {item.materialTone}
                          </p>
                          <Link
                            href={`/product/${encodeURIComponent(
                              item.productId
                            )}`}
                            className="mt-0.5 block text-base font-medium text-ink hover:text-brand"
                          >
                            {item.name}
                          </Link>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-2">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      {/* Price, Stock & CTA */}
                      <div className="mt-3 pt-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-brand">
                            {formatRupiah(item.price)}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 text-2xs font-semibold ${
                              item.stockAvailable
                                ? "bg-success-soft text-success"
                                : "bg-subtle text-ink-2"
                            }`}
                          >
                            {item.stockAvailable ? "Stok Tersedia" : "Habis"}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={!item.stockAvailable}
                          onClick={() => handleAddToCart(item)}
                          className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-brand px-3 text-2xs font-semibold tracking-caps text-white uppercase transition hover:bg-brand-hover disabled:opacity-50"
                        >
                          <ShoppingBag className="h-3 w-3" />
                          <span>+ masukkan keranjang</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      </div>
    </PublicLayout>
  );
}