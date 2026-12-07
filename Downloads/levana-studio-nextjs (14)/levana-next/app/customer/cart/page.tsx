"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  ChevronDown,
  User,
  ClipboardList,
  LogOut,
  ShoppingBag,
  Search,
  Minus,
  Plus,
  Trash2,
  ArrowRight,
  ArrowLeft,
  MapPin,
  Mail,
  MessageCircle,
  ShieldCheck,
  Heart,
  Tag,
  X,
} from "lucide-react";

import PublicLayout from "@/components/public/PublicLayout";
import { Breadcrumb } from "@/components/public/ui";
import { cartMergeKey, enrichDbCartRows } from "@/lib/public/cartMerge";

type CartItemRow = {
  id: string;
  cartItemId?: string;
  menuId?: string | null;
  name: string;
  variant: string;
  specText: string;
  price: number;
  compareAtPrice?: number;
  badgeLabel?: string;
  quantity: number;
  imageUrl: string;
  selected: boolean;
  /** current stock from `menus` (undefined = not tracked) */
  stock?: number;
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidUuid(val: unknown): val is string {
  return typeof val === "string" && UUID_REGEX.test(val.trim());
}

function formatRupiah(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

function mergeCartItems(rawItems: Record<string, unknown>[]): CartItemRow[] {
  const dbKeys = new Set<string>();
  const merged = new Map<string, CartItemRow>();

  rawItems.forEach((raw, idx) => {
    const rawMenuId = isValidUuid(raw.menu_id)
      ? String(raw.menu_id)
      : isValidUuid(raw.product_id)
      ? String(raw.product_id)
      : isValidUuid(raw.id)
      ? String(raw.id)
      : null;

    const id = String(
      raw.id || raw.product_id || raw.menu_id || `cart-item-${idx}`
    );
    const variant = String(raw.variant || raw.shade_name || "Burgundy Elegan");
    const mergeKey = cartMergeKey(rawMenuId, id, variant);
    const fromDb = raw.__db === true;
    const qty = Math.max(1, Number(raw.quantity || 1));
    const price = Number(raw.price ?? 119000);
    const compareAtPrice =
      raw.compareAtPrice !== undefined
        ? Number(raw.compareAtPrice)
        : raw.compare_at_price !== undefined
        ? Number(raw.compare_at_price)
        : 145000;
    const name = String(raw.name || "Mini Pashmina Modal Viscose");
    const specText = String(
      raw.spec || `${variant} • 155 × 60 cm`
    );
    const imageUrl = String(
      raw.imageUrl || raw.image_url || "/images/product-burgundy.png"
    );
    const badgeLabel = raw.badgeLabel
      ? String(raw.badgeLabel)
      : idx === 0
      ? "Signature"
      : "Best Pick";
    const cartItemId = isValidUuid(raw.cartItemId)
      ? String(raw.cartItemId)
      : isValidUuid(raw.cart_item_id)
      ? String(raw.cart_item_id)
      : undefined;

    const existing = merged.get(mergeKey);
    if (existing) {
      // the database row is the source of truth; localStorage is only a mirror
      if (fromDb) {
        existing.quantity = dbKeys.has(mergeKey) ? existing.quantity + qty : qty;
        dbKeys.add(mergeKey);
      } else if (!dbKeys.has(mergeKey)) {
        existing.quantity += qty;
      }
      if (!existing.cartItemId && cartItemId) {
        existing.cartItemId = cartItemId;
      }
      if (!existing.menuId && rawMenuId) {
        existing.menuId = rawMenuId;
      }
      if (typeof raw.stock === "number" && Number.isFinite(raw.stock)) {
        existing.stock = Math.max(0, raw.stock);
      }
    } else {
      if (fromDb) dbKeys.add(mergeKey);
      merged.set(mergeKey, {
        id,
        cartItemId,
        menuId: rawMenuId,
        name,
        variant,
        specText,
        price,
        compareAtPrice,
        badgeLabel,
        quantity: qty,
        imageUrl,
        selected: raw.selected === false ? false : true,
        stock: typeof raw.stock === "number" && Number.isFinite(raw.stock) ? Math.max(0, raw.stock) : undefined,
      });
    }
  });

  return Array.from(merged.values());
}

function CustomerCartInner(): React.JSX.Element {
  const router = useRouter();

  const [loading, setLoading] = useState<boolean>(true);
  const [userId, setUserId] = useState<string>("");
  const [cartId, setCartId] = useState<string | null>(null);
  const [fullName, setFullName] = useState<string>("Member Levana");
  const [email, setEmail] = useState<string>("");
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const [items, setItems] = useState<CartItemRow[]>([]);
  const [voucherInput, setVoucherInput] = useState<string>("");
  const [appliedVoucher, setAppliedVoucher] = useState<string>("");
  const [voucherNotice, setVoucherNotice] = useState<string | null>(null);
  const [wishlistNotice, setWishlistNotice] = useState<string | null>(null);
  const [stockError, setStockError] = useState<string | null>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const persistLocalCart = (nextList: CartItemRow[]) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        "levana_fallback_cart",
        JSON.stringify(nextList)
      );
    }
  };

  const ensureCartRow = async (uid: string): Promise<string | null> => {
    if (cartId) return cartId;

    const { data: existingCart } = await supabase
      .from("carts")
      .select("id")
      .eq("user_id", uid)
      .maybeSingle();

    if (existingCart?.id) {
      setCartId(String(existingCart.id));
      return String(existingCart.id);
    }

    const { data: createdCart } = await supabase
      .from("carts")
      .insert({ user_id: uid })
      .select("id")
      .maybeSingle();

    if (createdCart?.id) {
      setCartId(String(createdCart.id));
      return String(createdCart.id);
    }

    return null;
  };

  const syncCartItemQuantityToDb = async (
    uid: string,
    item: CartItemRow,
    newQty: number
  ) => {
    const activeCartId = await ensureCartRow(uid);
    if (!activeCartId) return;

    if (item.cartItemId) {
      await supabase
        .from("cart_items")
        .update({ quantity: newQty })
        .eq("id", item.cartItemId)
        .eq("cart_id", activeCartId);
      return;
    }

    if (item.menuId) {
      const { data: existingItem } = await supabase
        .from("cart_items")
        .select("id")
        .eq("cart_id", activeCartId)
        .eq("menu_id", item.menuId)
        .maybeSingle();

      if (existingItem?.id) {
        await supabase
          .from("cart_items")
          .update({ quantity: newQty })
          .eq("id", existingItem.id);
      } else {
        const { data: inserted } = await supabase
          .from("cart_items")
          .insert({
            cart_id: activeCartId,
            menu_id: item.menuId,
            quantity: newQty,
          })
          .select("id")
          .maybeSingle();

        if (inserted?.id) {
          setItems((prev) =>
            prev.map((row) =>
              row.id === item.id && row.variant === item.variant
                ? { ...row, cartItemId: String(inserted.id) }
                : row
            )
          );
        }
      }
    }
  };

  useEffect(() => {
    let active = true;

    async function loadCart() {
      const { data: sessionData } = await supabase.auth.getSession();
      const authUser = sessionData?.session?.user;

      if (!authUser) {
        router.replace(`/auth?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }

      if (!active) return;
      setUserId(authUser.id);

      // profile + cart row in parallel (fewer round-trips before the cart shows)
      const [{ data: profileRow }, { data: cartRow }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", authUser.id).maybeSingle(),
        supabase.from("carts").select("id").eq("user_id", authUser.id).maybeSingle(),
      ]);

      if (profileRow?.role === "owner" || profileRow?.role === "staff") {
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

      const collected: Record<string, unknown>[] = [];

      if (typeof window !== "undefined") {
        const rawFallback = window.localStorage.getItem("levana_fallback_cart");
        if (rawFallback) {
          try {
            const parsed = JSON.parse(rawFallback);
            if (Array.isArray(parsed)) {
              for (const row of parsed) {
                collected.push(row as Record<string, unknown>);
              }
            }
          } catch {
            // abaikan jika format JSON tidak valid
          }
        }
      }

      if (cartRow?.id) {
        if (active) setCartId(String(cartRow.id));

        const { data: dbItems } = await supabase
          .from("cart_items")
          .select("id, cart_id, menu_id, quantity, created_at")
          .eq("cart_id", cartRow.id)
          .order("created_at", { ascending: true });

        if (Array.isArray(dbItems) && dbItems.length > 0) {
          for (const dbRow of dbItems) {
            collected.push({
              id: String(dbRow.menu_id || dbRow.id),
              cartItemId: String(dbRow.id),
              __db: true,
              menu_id: dbRow.menu_id ? String(dbRow.menu_id) : null,
              quantity: Number(dbRow.quantity || 1),
            });
          }
        }
      }

      const mergedList = mergeCartItems(await enrichDbCartRows(collected));
      if (active) {
        setItems(mergedList);
        persistLocalCart(mergedList);
        setLoading(false);
      }
    }

    loadCart();
    return () => {
      active = false;
    };
  }, [router]);

  const allSelected = items.length > 0 && items.every((it) => it.selected);

  const handleToggleSelectAll = () => {
    const nextVal = !allSelected;
    const updated = items.map((it) => ({ ...it, selected: nextVal }));
    setItems(updated);
    persistLocalCart(updated);
  };

  const handleToggleItemSelect = (index: number) => {
    const updated = items.map((it, i) =>
      i === index ? { ...it, selected: !it.selected } : it
    );
    setItems(updated);
    persistLocalCart(updated);
  };

  const handleUpdateQty = async (index: number, delta: number) => {
    const current = items[index];
    if (!current) return;

    let nextQty = Math.max(1, current.quantity + delta);
    // not more than what is in stock
    if (current.stock !== undefined && delta > 0 && nextQty > current.stock) nextQty = Math.max(1, current.stock);
    if (nextQty === current.quantity) return;

    const updated = items.map((row, i) =>
      i === index ? { ...row, quantity: nextQty } : row
    );
    setItems(updated);
    persistLocalCart(updated);

    if (userId) {
      await syncCartItemQuantityToDb(
        userId,
        { ...current, quantity: nextQty },
        nextQty
      );
    }
  };

  const handleRemoveItem = async (index: number) => {
    const target = items[index];
    const updated = items.filter((_, i) => i !== index);
    setItems(updated);
    persistLocalCart(updated);

    if (!target || !userId) return;

    const activeCartId = cartId || (await ensureCartRow(userId));
    if (!activeCartId) return;

    if (target.cartItemId) {
      await supabase
        .from("cart_items")
        .delete()
        .eq("id", target.cartItemId)
        .eq("cart_id", activeCartId);
    } else if (target.menuId) {
      await supabase
        .from("cart_items")
        .delete()
        .eq("cart_id", activeCartId)
        .eq("menu_id", target.menuId);
    }
  };

  const handleApplyVoucher = () => {
    const clean = voucherInput.trim().toUpperCase();
    if (!clean) {
      setAppliedVoucher("");
      setVoucherNotice("Kode voucher dikosongkan.");
      return;
    }
    if (clean === "HELLOMINI" || clean === "LEVANA10") {
      setVoucherInput(clean);
      setAppliedVoucher(clean);
      setVoucherNotice(null);
    } else {
      setAppliedVoucher("");
      setVoucherNotice(
        "Kode voucher tidak dikenali. Periksa lagi penulisannya ya."
      );
    }
  };

  const handleSaveAllToWishlist = async () => {
    const targetItems = items.filter((it) => it.selected);
    const listToSave = targetItems.length > 0 ? targetItems : items;
    if (listToSave.length === 0) return;

    // saved to the account (same as the heart button), not only in this browser
    const { data: sess } = await supabase.auth.getSession();
    const ids = [...new Set(listToSave.map((it) => it.menuId).filter((v): v is string => isValidUuid(v)))];
    const results = await Promise.all(
      ids.map((productId) =>
        fetch("/api/wishlist", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${sess?.session?.access_token || ""}` },
          body: JSON.stringify({ productId, action: "add" }),
        })
          .then((r) => r.ok)
          .catch(() => false)
      )
    );
    const saved = results.filter(Boolean).length;
    setWishlistNotice(
      saved > 0
        ? `${saved} produk disimpan ke Wishlist.`
        : "Wishlist belum bisa disimpan. Coba lagi sebentar."
    );
  };

  const handleProceedCheckout = () => {
    const selectedItems = items.filter((it) => it.selected);
    const listToCheckout = selectedItems.length > 0 ? selectedItems : items;
    const short = listToCheckout.find((it) => it.stock !== undefined && it.quantity > it.stock);
    if (short) {
      setStockError(
        short.stock === 0
          ? `Stok ${short.name} sudah habis. Hapus dari keranjang untuk lanjut.`
          : `Stok ${short.name} tinggal ${short.stock}. Kurangi jumlahnya untuk lanjut.`
      );
      return;
    }
    setStockError(null);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        "levana_fallback_cart",
        JSON.stringify(listToCheckout)
      );
      // carry a voucher the shopper applied here over to checkout (never auto-applied)
      if (appliedVoucher) window.localStorage.setItem("levana_active_voucher", appliedVoucher);
      else window.localStorage.removeItem("levana_active_voucher");
    }
    router.push("/customer/checkout");
  };

  const handleLogout = async () => {
    setMenuOpen(false);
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
      .join("") || "NI";

  const selectedItems = items.filter((it) => it.selected);
  const activeSummaryItems = selectedItems.length > 0 ? selectedItems : items;

  const headerCartQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const selectedQty = activeSummaryItems.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
  const subtotal = activeSummaryItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const discountAmount = appliedVoucher ? Math.round(subtotal * 0.1) : 0;
  const totalPayment = Math.max(0, subtotal - discountAmount);

  return (
    <PublicLayout>
      <div className="text-ink">

      <div className="container-page pt-6 pb-20">
        {/* Breadcrumb */}
        <Breadcrumb items={[{ label: "Beranda", href: "/" }, { label: "Belanja", href: "/shop" }, { label: "Keranjang belanja" }]} />

        {/* Title & Security Badge */}
        <div className="mt-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-serif text-3xl text-ink font-medium">
                Keranjang Belanja
              </h1>
              <span className="rounded bg-subtle px-2 py-0.5 text-2xs font-semibold text-brand">
                {items.length} Item
              </span>
            </div>
            <p className="mt-1 text-xs text-ink-2">
              Periksa kembali pilihan warna dan jumlah pesananmu sebelum
              melanjutkan ke tahap pembayaran.
            </p>
          </div>

          <p className="inline-flex items-center gap-1.5 text-2xs font-medium text-ink-2">
            <ShieldCheck className="h-3.5 w-3.5 text-brand" />
            <span>Transaksi Terenkripsi &amp; Aman</span>
          </p>
        </div>

        {stockError && (
          <div role="alert" className="mt-4 rounded-xl border border-danger/25 bg-danger-soft px-4 py-2.5 text-xs text-danger">
            {stockError}
          </div>
        )}

        {wishlistNotice && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-success/25 bg-success-soft px-4 py-2.5 text-xs text-success">
            <span>{wishlistNotice}</span>
            <button
              type="button"
              onClick={() => setWishlistNotice(null)}
              className="text-success hover:text-success"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="mt-6 rounded-2xl border border-line bg-surface p-10 text-center text-xs text-ink-2">
            Memuat isi keranjang...
          </div>
        ) : items.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-line bg-surface p-10 text-center">
            <p className="text-lg font-medium text-ink">
              Keranjang belanja kamu masih kosong
            </p>
            <p className="mt-1 text-xs text-ink-2">
              Yuk pilih koleksi Mini Pashmina favoritmu terlebih
              dahulu.
            </p>
            <Link
              href="/shop"
              className="btn-primary btn-sm mt-4"
            >
              <span>Mulai belanja</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Items Column */}
            <div className="space-y-3 lg:col-span-8">
              {/* Select All & Column Headers */}
              <div className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                <label className="flex cursor-pointer items-center gap-2.5 text-ink">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={handleToggleSelectAll}
                    className="h-3.5 w-3.5 rounded border-line-strong accent-brand"
                  />
                  <span>PILIH SEMUA</span>
                </label>

                <div className="flex items-center gap-6 sm:gap-10">
                  <span className="hidden sm:inline">HARGA SATUAN</span>
                  <span>JUMLAH</span>
                  <span className="min-w-[68px] text-right">SUBTOTAL</span>
                </div>
              </div>

              {/* Cart Item Cards */}
              {items.map((item, idx) => (
                <div
                  key={`${item.id}-${item.variant}-${idx}`}
                  className="rounded-2xl border border-line bg-surface p-4"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={item.selected}
                        onChange={() => handleToggleItemSelect(idx)}
                        aria-label={`Pilih ${item.name}`}
                        className="mt-7 h-3.5 w-3.5 shrink-0 rounded border-line-strong accent-brand"
                      />

                      <Link
                        href={`/product/${encodeURIComponent(item.id)}`}
                        className="btn-secondary relative w-20 shrink-0"
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                        {item.badgeLabel && (
                          <span className="absolute top-1.5 left-1.5 rounded bg-ink/80 px-1.5 py-0.5 text-2xs font-semibold text-white">
                            {item.badgeLabel}
                          </span>
                        )}
                      </Link>

                      <div className="min-w-0">
                        <p className="text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                          MINI PASHMINA SERIES
                        </p>
                        <Link
                          href={`/product/${encodeURIComponent(item.id)}`}
                          className="mt-0.5 block text-sm font-medium text-ink hover:text-brand"
                        >
                          {item.name}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-2xs text-ink-2">
                          <span className="inline-flex items-center gap-1 font-medium text-ink">
                            <span className="h-2 w-2 rounded-full bg-brand" />
                            <span>{item.variant}</span>
                          </span>
                          <span>•</span>
                          <span>155 × 60 cm</span>
                        </div>
                        {item.stock !== undefined &&
                          (item.stock === 0 ? (
                            <p className="mt-1 text-2xs font-medium text-danger">Stok habis — hapus dari keranjang untuk lanjut checkout</p>
                          ) : item.quantity > item.stock ? (
                            <p className="mt-1 text-2xs font-medium text-danger">Stok tinggal {item.stock} — kurangi jumlahnya</p>
                          ) : item.stock <= 10 ? (
                            <p className="mt-1 text-2xs text-warning">Sisa {item.stock}</p>
                          ) : null)}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 pl-6 sm:justify-end sm:gap-6 sm:pl-0">
                      <div className="text-left sm:text-right">
                        <p className="text-xs font-semibold text-ink">
                          {formatRupiah(item.price)}
                        </p>
                        {item.compareAtPrice &&
                          item.compareAtPrice > item.price && (
                            <p className="text-2xs text-ink-3 line-through">
                              {formatRupiah(item.compareAtPrice)}
                            </p>
                          )}
                      </div>

                      <div className="flex h-8 items-center rounded-lg border border-line-strong bg-subtle px-1.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(idx, -1)}
                          aria-label="Kurangi jumlah"
                          className="p-0.5 text-ink-2 hover:text-brand"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[22px] text-center text-xs font-semibold text-ink">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(idx, 1)}
                          aria-label="Tambah jumlah"
                          disabled={item.stock !== undefined && item.quantity >= item.stock}
                          className="p-0.5 text-ink-2 hover:text-brand disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:text-ink-2"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <span className="min-w-[68px] text-right text-xs font-medium text-ink">
                        {formatRupiah(item.price * item.quantity)}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        aria-label="Hapus item"
                        className="rounded-lg p-1 text-ink-3 transition hover:bg-brand-soft hover:text-brand"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {/* Bottom Links Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-xs">
                <Link
                  href="/shop"
                  className="inline-flex items-center gap-1.5 font-medium text-ink-2 hover:text-brand"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Lanjut Belanja Koleksi Lain</span>
                </Link>

                <button
                  type="button"
                  onClick={handleSaveAllToWishlist}
                  className="inline-flex items-center gap-1.5 font-medium text-ink-2 hover:text-brand"
                >
                  <Heart className="h-3.5 w-3.5 text-brand" />
                  <span>Simpan Seluruh Item ke Wishlist</span>
                </button>
              </div>
            </div>

            {/* Right Summary Column */}
            <div className="lg:col-span-4">
              <section className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <h2 className="text-base font-medium text-ink">
                    Ringkasan Belanja
                  </h2>
                  <ShoppingBag className="h-4 w-4 text-brand" />
                </div>

                <div className="mt-3.5 space-y-2.5 border-b border-line pb-4 text-xs">
                  <div className="flex justify-between text-ink-2">
                    <span>Subtotal ({selectedQty} Barang)</span>
                    <span className="font-semibold text-ink">
                      {formatRupiah(subtotal)}
                    </span>
                  </div>

                  {appliedVoucher && (
                    <div className="flex justify-between text-brand">
                      <span className="inline-flex items-center gap-1">
                        <Tag className="h-3 w-3" />
                        <span>Diskon voucher ({appliedVoucher})</span>
                      </span>
                      <span className="font-semibold">
                        -{formatRupiah(discountAmount)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-2 text-ink-2">
                    <div>
                      <span className="block font-medium text-ink">
                        Estimasi Ongkos Kirim
                      </span>
                      <span className="block text-2xs text-ink-2">
                        Dari Jakarta Selatan via JNE, SiCepat, atau J&amp;T
                      </span>
                    </div>
                    <span className="shrink-0 italic text-ink-2">
                      Dihitung saat checkout
                    </span>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-medium text-ink">
                      Total Pembayaran
                    </span>
                    <span className="text-xl font-medium text-brand">
                      {formatRupiah(totalPayment)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-right text-2xs text-ink-2">
                    Belum termasuk ongkir &amp; biaya layanan
                  </p>
                </div>

                {/* Voucher Box */}
                <div className="mt-4">
                  <label className="block text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                    KODE VOUCHER PROMO
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
                      <input
                        type="text"
                        value={voucherInput}
                        onChange={(e) => setVoucherInput(e.target.value)}
                        placeholder="Masukkan kode"
                        className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full pr-3 pl-8 font-semibold tracking-caps text-ink uppercase"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyVoucher}
                      className="rounded-lg bg-subtle px-3.5 py-2 text-xs font-medium text-ink-2 transition hover:bg-brand hover:text-white"
                    >
                      Terapkan
                    </button>
                  </div>

                  {appliedVoucher && (
                    <div className="mt-2 flex items-center justify-between rounded-lg border border-brand/20 bg-brand-soft px-3 py-1.5 text-2xs font-semibold text-brand">
                      <span>
                        ✓ {appliedVoucher} aktif · potongan 10%
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedVoucher("");
                          setVoucherInput("");
                        }}
                        aria-label="Hapus voucher"
                        className="text-brand hover:opacity-75"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )}

                  {voucherNotice && (
                    <p className="mt-1.5 text-2xs text-brand">
                      {voucherNotice}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleProceedCheckout}
                  className="btn-primary btn-sm mt-4 flex w-full"
                >
                  <span>Lanjut ke checkout</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </section>
            </div>
          </div>
        )}
      </div>

      </div>
    </PublicLayout>
  );
}

export default function CustomerCartPage(): React.JSX.Element {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-subtle text-xs text-ink-2">
          Memuat keranjang belanja...
        </div>
      }
    >
      <CustomerCartInner />
    </Suspense>
  );
}