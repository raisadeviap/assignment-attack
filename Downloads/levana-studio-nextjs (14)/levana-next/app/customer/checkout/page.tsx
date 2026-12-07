"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  DestinationPicker,
  ShippingRates,
  destinationArea,
  destinationZip,
  type DestinationOption,
  type ShippingRateOption,
} from "@/components/ShippingEstimator";
import {
  ChevronDown,
  User,
  ClipboardList,
  LogOut,
  ShoppingBag,
  Search,
  Mail,
  Check,
  Tag,
  ArrowRight,
  Lock,
  QrCode,
  MapPin,
  Plus,
} from "lucide-react";

import PublicLayout from "@/components/public/PublicLayout";
import { Breadcrumb } from "@/components/public/ui";
import { cartMergeKey, enrichDbCartRows } from "@/lib/public/cartMerge";
import { areaLine, loadAddresses, MAX_ADDRESSES, saveAddresses, type SavedAddress } from "@/lib/public/addresses";

type CheckoutItem = {
  id: string;
  menuId?: string | null;
  name: string;
  variant: string;
  specText: string;
  price: number;
  quantity: number;
  imageUrl: string;
  tagLabel?: string;
  stock?: number;
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidUuid(val: unknown): val is string {
  return typeof val === "string" && UUID_REGEX.test(val.trim());
}

const MAX_LOCAL_ORDERS = 12;

function formatRupiah(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

function sanitizeImageForStorage(img: unknown): string {
  if (typeof img !== "string") return "";
  if (img.startsWith("data:image/")) return "";
  return img;
}

function sanitizeOrderRecord(
  record: Record<string, unknown>
): Record<string, unknown> {
  const rawItems = Array.isArray(record.items) ? record.items : [];
  const cleanItems = rawItems.map((entry) => {
    if (!entry || typeof entry !== "object") return entry;
    const item = entry as Record<string, unknown>;
    return {
      ...item,
      imageUrl: sanitizeImageForStorage(item.imageUrl),
      image_url: sanitizeImageForStorage(item.image_url),
    };
  });

  return {
    ...record,
    imageUrl: sanitizeImageForStorage(record.imageUrl),
    image_url: sanitizeImageForStorage(record.image_url),
    item_image: sanitizeImageForStorage(record.item_image),
    items: cleanItems,
  };
}

function saveOrdersSafelyToStorage(
  ordersKey: string,
  newOrderRecord: Record<string, unknown>,
  existingList: unknown[]
) {
  if (typeof window === "undefined") return;

  const cleanNew = sanitizeOrderRecord(newOrderRecord);
  const cleanExisting = existingList
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object"
    )
    .filter(
      (existing) =>
        String(existing.order_code || "") !== String(cleanNew.order_code || "")
    )
    .map(sanitizeOrderRecord);

  const candidateLengths = [MAX_LOCAL_ORDERS, 5, 2, 1];

  for (const maxLen of candidateLengths) {
    try {
      const nextList = [
        cleanNew,
        ...cleanExisting.slice(0, Math.max(0, maxLen - 1)),
      ];
      window.localStorage.setItem(ordersKey, JSON.stringify(nextList));
      return;
    } catch {
      // Coba kurangi jumlah riwayat order jika kuota masih penuh
    }
  }

  try {
    window.localStorage.removeItem(ordersKey);
    window.localStorage.setItem(ordersKey, JSON.stringify([cleanNew]));
  } catch {
    // Jika kuota browser benar-benar penuh, biarkan data tetap tersimpan di Supabase
  }
}

function mergeCheckoutItems(rawItems: Record<string, unknown>[]): CheckoutItem[] {
  const dbKeys = new Set<string>();
  const merged = new Map<string, CheckoutItem>();

  rawItems.forEach((raw, index) => {
    const rawMenuId = isValidUuid(raw.menu_id)
      ? String(raw.menu_id)
      : isValidUuid(raw.product_id)
      ? String(raw.product_id)
      : isValidUuid(raw.id)
      ? String(raw.id)
      : null;

    const id = String(
      raw.id || raw.product_id || raw.menu_id || `item-${index}`
    );
    const variant = String(
      raw.variant || raw.shade_name || raw.shade || "BURGUNDY ELEGAN"
    );
    const mergeKey = cartMergeKey(rawMenuId, id, variant);
    const fromDb = raw.__db === true;
    const qty = Math.max(1, Number(raw.quantity || raw.qty || 1));
    const price = Number(raw.price ?? 119000);
    const name = String(raw.name || "Mini Pashmina — Burgundy Elegan");
    const specText = String(raw.spec || "Dimensi 155 × 60 cm");
    const imageUrl = String(
      raw.imageUrl || raw.image_url || "/images/product-burgundy.png"
    );
    const tagLabel = raw.tagLabel ? String(raw.tagLabel) : undefined;

    const existing = merged.get(mergeKey);
    if (existing) {
      // the database row is the source of truth; localStorage is only a mirror
      if (fromDb) {
        existing.quantity = dbKeys.has(mergeKey) ? existing.quantity + qty : qty;
        dbKeys.add(mergeKey);
      } else if (!dbKeys.has(mergeKey)) {
        existing.quantity += qty;
      }
      if (!existing.menuId && rawMenuId) {
        existing.menuId = rawMenuId;
      }
      if (typeof raw.stock === "number") existing.stock = Math.max(0, raw.stock);
    } else {
      if (fromDb) dbKeys.add(mergeKey);
      merged.set(mergeKey, {
        id,
        menuId: rawMenuId,
        name,
        variant,
        specText,
        price,
        quantity: qty,
        imageUrl,
        tagLabel,
        stock: typeof raw.stock === "number" ? Math.max(0, raw.stock) : undefined,
      });
    }
  });

  return Array.from(merged.values());
}

async function resolveOrCreateCustomerId(params: {
  authUserId: string;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  orderTotal: number;
}): Promise<{ customerId: string | null; errorText: string | null }> {
  const { authUserId, fullName, email, phone, address, city, orderTotal } =
    params;

  const { data: byId } = await supabase
    .from("customers")
    .select("id, total_spent, success_orders_count")
    .eq("id", authUserId)
    .maybeSingle();

  if (byId?.id && isValidUuid(byId.id)) {
    await supabase
      .from("customers")
      .update({
        full_name: fullName.trim(),
        email: email.trim() || null,
        phone: phone.trim() || "-",
        address: address.trim(),
        city: city.trim(),
        total_spent: Number(byId.total_spent || 0) + Number(orderTotal),
        success_orders_count: Number(byId.success_orders_count || 0) + 1,
      })
      .eq("id", byId.id);

    return { customerId: String(byId.id), errorText: null };
  }

  if (email.trim()) {
    const { data: byEmail } = await supabase
      .from("customers")
      .select("id, total_spent, success_orders_count")
      .eq("email", email.trim())
      .maybeSingle();

    if (byEmail?.id && isValidUuid(byEmail.id)) {
      await supabase
        .from("customers")
        .update({
          full_name: fullName.trim(),
          phone: phone.trim() || "-",
          address: address.trim(),
          city: city.trim(),
          total_spent: Number(byEmail.total_spent || 0) + Number(orderTotal),
          success_orders_count: Number(byEmail.success_orders_count || 0) + 1,
        })
        .eq("id", byEmail.id);

      return { customerId: String(byEmail.id), errorText: null };
    }
  }

  const customerCode = `CUST-${Date.now().toString().slice(-6)}-${Math.floor(
    10 + Math.random() * 89
  )}`;

  const statusCandidates = ["Aktif", "Active", "aktif", "active"];
  let lastErrorText = "Tidak dapat membuat data pada tabel customers.";

  for (const candidateStatus of statusCandidates) {
    const { data: insertedCustomer, error: insertErr } = await supabase
      .from("customers")
      .insert({
        id: authUserId,
        customer_code: customerCode,
        full_name: fullName.trim(),
        email: email.trim() || null,
        phone: phone.trim() || "-",
        city: city.trim(),
        address: address.trim(),
        total_spent: Number(orderTotal),
        success_orders_count: 1,
        status: candidateStatus,
        is_verified: true,
      })
      .select("id")
      .maybeSingle();

    if (insertedCustomer?.id && isValidUuid(insertedCustomer.id)) {
      return { customerId: String(insertedCustomer.id), errorText: null };
    }

    if (insertErr?.message) {
      lastErrorText = insertErr.message;
      if (!insertErr.message.includes("customers_status_check")) {
        break;
      }
    }
  }

  return { customerId: null, errorText: lastErrorText };
}

function CheckoutPageInner(): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryProductId = searchParams?.get("product") || "";
  const queryShade = searchParams?.get("shade") || "BURGUNDY ELEGAN";
  const queryQty = Math.max(1, Number(searchParams?.get("qty") || 1));

  const [loading, setLoading] = useState<boolean>(true);
  const [userId, setUserId] = useState<string>("");
  const [fullName, setFullName] = useState<string>("Member Levana");
  const [email, setEmail] = useState<string>("");
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const [contactEmail, setContactEmail] = useState<string>("");

  const [recipientName, setRecipientName] = useState<string>("");
  const [recipientPhone, setRecipientPhone] = useState<string>("");
  const [shippingAddress, setShippingAddress] = useState<string>("");
  // Filled automatically from the RajaOngkir destination chosen in "Alamat pengiriman"
  const [destination, setDestination] = useState<DestinationOption | null>(null);
  const [cityProvince, setCityProvince] = useState<string>("");
  const [postalCode, setPostalCode] = useState<string>("");
  const [fieldErrors, setFieldErrors] = useState<{ phone?: string; address?: string; destination?: string }>({});
  const [courierNote, setCourierNote] = useState<string>("");
  // saved addresses from "Alamat Saya" (customer dashboard)
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("new");
  const [saveNewAddress, setSaveNewAddress] = useState<boolean>(true);

  const [selectedShipping, setSelectedShipping] =
    useState<ShippingRateOption | null>(null);
  const [paymentMethodId, setPaymentMethodId] = useState<string>("qris");
  const [vaBank, setVaBank] = useState<string>("BCA");

  const [items, setItems] = useState<CheckoutItem[]>([]);
  const [voucherCode, setVoucherCode] = useState<string>("");
  const [voucherActive, setVoucherActive] = useState<boolean>(false);
  // a voucher the shopper applied in the cart (never applied automatically)
  useEffect(() => {
    try {
      const fromCart = (window.localStorage.getItem("levana_active_voucher") || "").trim().toUpperCase();
      if (fromCart === "HELLOMINI" || fromCart === "LEVANA10") {
        setVoucherCode(fromCart);
        setVoucherActive(true);
      }
    } catch {
      /* ignore */
    }
  }, []);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSelectDestination = (d: DestinationOption | null) => {
    setDestination(d);
    setCityProvince(d ? destinationArea(d) : "");
    setPostalCode(d ? destinationZip(d) : "");
    setFieldErrors((f) => ({ ...f, destination: undefined }));
  };

  /** Fill the form with a saved address ("new" = empty form for another address). */
  const applySavedAddress = (addr: SavedAddress | null) => {
    setSelectedAddressId(addr ? addr.id : "new");
    setFieldErrors({});
    if (!addr) {
      setShippingAddress("");
      setDestination(null);
      setCityProvince("");
      setPostalCode("");
      setCourierNote("");
      return;
    }
    if (addr.recipient) setRecipientName(addr.recipient);
    if (addr.phone) setRecipientPhone(addr.phone);
    setShippingAddress(addr.fullAddress);
    setCourierNote(addr.courierNote);
    setDestination(addr.destination);
    setCityProvince(addr.destination ? destinationArea(addr.destination) : "");
    setPostalCode(addr.postalCode || (addr.destination ? destinationZip(addr.destination) : ""));
  };


  const handleSelectShipping = useCallback((rate: ShippingRateOption | null) => {
    setSelectedShipping(rate);
  }, []);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadCheckoutData() {
      const { data: sessionData } = await supabase.auth.getSession();
      const authUser = sessionData?.session?.user;

      if (!authUser) {
        router.replace(`/auth?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }

      if (!active) return;
      setUserId(authUser.id);

      const { data: profileRow } = await supabase
        .from("profiles")
        .select("name, email, phone, avatar_url, role")
        .eq("id", authUser.id)
        .maybeSingle();

      if (profileRow?.role === "owner" || profileRow?.role === "staff") {
        router.replace("/admin");
        return;
      }

      const meta = authUser.user_metadata || {};
      const resolvedName = String(
        profileRow?.name ||
          meta.name ||
          authUser.email?.split("@")[0] ||
          "Member Levana"
      );
      const resolvedEmail = String(profileRow?.email || authUser.email || "");

      if (active) {
        setFullName(resolvedName);
        setEmail(resolvedEmail);
        setContactEmail(resolvedEmail);
        setRecipientName(resolvedName);
        setRecipientPhone(String(profileRow?.phone || meta.phone || ""));
        setShippingAddress(String(meta.address || ""));
        if (profileRow?.avatar_url || meta.avatar_url) {
          setAvatarUrl(String(profileRow?.avatar_url || meta.avatar_url));
        }
      }

      // saved addresses: pre-fill the primary one (it already holds the RajaOngkir destination)
      const saved = await loadAddresses(authUser).catch(() => [] as SavedAddress[]);
      if (active && saved.length) {
        setSavedAddresses(saved);
        setSaveNewAddress(false);
        const primary = saved.find((a) => a.isPrimary && a.destination) || saved.find((a) => a.destination);
        if (primary) applySavedAddress(primary);
      }

      const collectedRaw: Record<string, unknown>[] = [];

      if (queryProductId) {
        const { data: menuRow } = await supabase
          .from("menus")
          .select("*")
          .eq("id", queryProductId)
          .maybeSingle();

        const resolvedImg =
          Array.isArray(menuRow?.images) && menuRow.images.length > 0
            ? String(menuRow.images[0])
            : menuRow?.image_url
            ? String(menuRow.image_url)
            : "/images/product-burgundy.png";

        collectedRaw.push({
          id: String(menuRow?.id || queryProductId),
          menu_id: isValidUuid(menuRow?.id)
            ? String(menuRow?.id)
            : isValidUuid(queryProductId)
            ? queryProductId
            : null,
          name: String(menuRow?.name || "Mini Pashmina — Burgundy Elegan"),
          variant: queryShade,
          price: Number(menuRow?.price ?? 119000),
          quantity: queryQty,
          imageUrl: resolvedImg,
          tagLabel: "Dipilih langsung",
        });
      }

      if (typeof window !== "undefined") {
        const fallbackRaw = window.localStorage.getItem("levana_fallback_cart");
        if (fallbackRaw) {
          try {
            const parsed = JSON.parse(fallbackRaw);
            if (Array.isArray(parsed)) {
              for (const row of parsed) {
                collectedRaw.push(row as Record<string, unknown>);
              }
            }
          } catch {
            // abaikan format tidak valid
          }
        }
      }

      const { data: cartRow } = await supabase
        .from("carts")
        .select("id")
        .eq("user_id", authUser.id)
        .maybeSingle();

      if (cartRow?.id) {
        const { data: dbItems } = await supabase
          .from("cart_items")
          .select("id, menu_id, quantity")
          .eq("cart_id", cartRow.id);

        if (Array.isArray(dbItems) && dbItems.length > 0) {
          for (const dbRow of dbItems) {
            collectedRaw.push({
              id: String(dbRow.menu_id || dbRow.id),
              menu_id: dbRow.menu_id ? String(dbRow.menu_id) : null,
              __db: true,
              quantity: Number(dbRow.quantity || 1),
            });
          }
        }
      }

      const merged = mergeCheckoutItems(await enrichDbCartRows(collectedRaw));

      if (active) {
        // Never show sample products: an empty cart goes back to the cart page
        if (merged.length === 0) {
          router.replace("/customer/cart");
          return;
        }
        setItems(merged);
        setLoading(false);
      }
    }

    loadCheckoutData();
    return () => {
      active = false;
    };
  }, [queryProductId, queryQty, queryShade, router]);

  const activeCourierName = selectedShipping
    ? `${selectedShipping.code.toUpperCase()} — ${selectedShipping.service}`
    : "Belum dipilih";
  const activeCourierService = selectedShipping?.service || "REG";
  const activeCourierEta = selectedShipping?.etd
    ? `Estimasi ${selectedShipping.etd} hari kerja • Dari Studio Jakarta Selatan`
    : "Pilih kurir untuk melihat estimasi pengiriman";
  const shippingCost = selectedShipping?.cost ?? 0;

  // WhatsApp number: digits only, 62… → 0…, must look like an Indonesian mobile number
  const normalizedPhone = (() => {
    let d = recipientPhone.replace(/[^\d]/g, "");
    if (d.startsWith("62")) d = `0${d.slice(2)}`;
    return /^08\d{8,12}$/.test(d) ? d : "";
  })();

  const paymentLabelMap: Record<string, string> = {
    qris: "QRIS Dinamis",
    va: "Transfer Virtual Account",
    card: "Kartu Debit / Kredit Online",
  };

  const paymentChannelMap: Record<string, string> = {
    qris: "QRIS • GoPay / OVO / ShopeePay / DANA / BCA / Mandiri",
    va: "Virtual Account • BCA / Mandiri / BNI / BRI / Permata",
    card: "Kartu Debit / Kredit • Visa / Mastercard / JCB (3D Secure)",
  };

  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const discountAmount = voucherActive ? Math.round(subtotal * 0.1) : 0;
  const serviceFee = 1000;
  const totalPayment = Math.max(
    0,
    subtotal - discountAmount + shippingCost + serviceFee
  );

  const handleApplyVoucher = () => {
    const clean = voucherCode.trim().toUpperCase();
    if (clean === "HELLOMINI" || clean === "LEVANA10") {
      setVoucherCode(clean);
      setVoucherActive(true);
      setErrorMsg(null);
    } else {
      setVoucherActive(false);
      setErrorMsg(
        "Kode voucher tidak berlaku. Periksa lagi penulisannya ya."
      );
    }
  };

  const handlePayNow = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const { data: sessionData } = await supabase.auth.getSession();
    const activeAuthId = sessionData?.session?.user?.id || userId;

    if (!activeAuthId || !isValidUuid(activeAuthId)) {
      setErrorMsg(
        "Sesi login belum valid. Silakan login ulang terlebih dahulu."
      );
      return;
    }

    if (!contactEmail.trim()) {
      setErrorMsg(
        "Isi alamat email yang aktif supaya kami bisa menghubungimu soal pesanan ini."
      );
      return;
    }

    const errs: { phone?: string; address?: string; destination?: string } = {};
    if (!normalizedPhone) errs.phone = "Isi nomor WhatsApp aktif, contoh 0812 3456 7890.";
    if (!shippingAddress.trim()) errs.address = "Isi alamat lengkap (jalan, nomor rumah/kosan, RT/RW).";
    if (!destination) errs.destination = "Pilih kelurahan / kecamatan tujuan.";
    setFieldErrors(errs);
    if (!recipientName.trim() || Object.keys(errs).length) {
      setErrorMsg(
        !recipientName.trim()
          ? "Mohon isi nama penerima."
          : "Mohon lengkapi data alamat pengiriman yang ditandai merah."
      );
      document.getElementById("checkout-address")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (!selectedShipping) {
      setErrorMsg(
        "Mohon pilih kurir pengiriman terlebih dahulu."
      );
      return;
    }

    // quick check here; the server checks again and takes the stock when the order is saved
    const shortItem = items.find((it) => it.stock !== undefined && it.quantity > it.stock);
    if (shortItem) {
      setErrorMsg(
        shortItem.stock === 0
          ? `Stok ${shortItem.name} sudah habis. Hapus dari keranjang lalu coba lagi.`
          : `Stok ${shortItem.name} tinggal ${shortItem.stock}. Kurangi jumlahnya di keranjang lalu coba lagi.`
      );
      return;
    }

    setSubmitting(true);

    const fullAddress = `${shippingAddress.trim()}, ${cityProvince.trim()} ${postalCode.trim()}`.trim();

    // customer row: prepared on the server (not blocked by database policies);
    // the browser only does it itself when the server key is not configured
    let customerId: string | null = null;
    let customerErr: string | null = null;
    let customerViaServer = false;
    try {
      const { data: custSession } = await supabase.auth.getSession();
      const custRes = await fetch("/api/orders/customer", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${custSession?.session?.access_token || ""}` },
        body: JSON.stringify({
          fullName: recipientName.trim(),
          phone: normalizedPhone,
          address: fullAddress,
          city: cityProvince.trim().slice(0, 200),
        }),
      });
      const custJson = await custRes.json().catch(() => ({}));
      if (custRes.ok && custJson.customerId) {
        customerId = String(custJson.customerId);
        customerViaServer = true;
      } else if (custRes.status !== 503) {
        customerErr = custJson.error || "Gagal menyiapkan data customer.";
        customerViaServer = true; // real error from the server — don't retry in the browser
      }
    } catch {
      // network problem → browser fallback below
    }
    if (!customerViaServer) {
      const fallback = await resolveOrCreateCustomerId({
        authUserId: activeAuthId,
        fullName: recipientName.trim(),
        email: contactEmail.trim(),
        phone: normalizedPhone,
        address: fullAddress,
        city: cityProvince.trim().slice(0, 200),
        orderTotal: totalPayment,
      });
      customerId = fallback.customerId;
      customerErr = fallback.errorText;
    }

    if (!customerId) {
      setErrorMsg(
        customerErr?.startsWith("Gagal")
          ? customerErr
          : `Gagal menyiapkan data customer: ${customerErr || "customer_id tidak ditemukan"}`
      );
      setSubmitting(false);
      return;
    }

    // hard-to-guess order number (crypto random), e.g. LS-2026-K7Q2XM
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const rnd = crypto.getRandomValues(new Uint8Array(6));
    const randomNum = [...rnd].map((b) => alphabet[b % alphabet.length]).join("");
    const orderNumber = `LS-${new Date().getFullYear()}-${randomNum}`;
    const orderCode = `#${orderNumber}`;
    const trxCode = `TRX-${randomNum}-${Date.now().toString().slice(-4)}`;
    // the bank is kept in the label ("Transfer Virtual Account BCA") so the payment
    // page can reuse the customer's choice instead of asking again
    const paymentMethodText =
      paymentMethodId === "va"
        ? `${paymentLabelMap.va} ${vaBank}`
        : paymentLabelMap[paymentMethodId] || paymentLabelMap.qris;
    const channelDetailText =
      paymentMethodId === "va"
        ? `Virtual Account • ${vaBank}`
        : paymentChannelMap[paymentMethodId] || paymentChannelMap.qris;
    const cleanItemsForStorage = sanitizeOrderRecord({
      items,
    }).items as CheckoutItem[];

    const primaryItem = cleanItemsForStorage[0];
    const itemTitleSummary =
      cleanItemsForStorage.length > 1
        ? `${primaryItem?.name || "Mini Pashmina"} +${
            cleanItemsForStorage.length - 1
          } item`
        : primaryItem?.name || "Mini Pashmina";

    const itemMetaSummary =
      cleanItemsForStorage
        .map((it) => `${it.variant} (${it.quantity} pcs)`)
        .join(" • ") || `${totalQty} pcs • Modal Viscose`;

    const cleanPrimaryImage = sanitizeImageForStorage(
      primaryItem?.imageUrl || ""
    );

    const { data: insertedOrder, error: orderInsertError } = await supabase
      .from("orders")
      .insert({
        order_code: orderCode,
        customer_id: customerId,
        user_id: activeAuthId,
        customer_name: recipientName.trim().slice(0, 100),
        customer_phone: normalizedPhone,
        customer_email: contactEmail.trim().slice(0, 254),
        customer_note: courierNote.trim().slice(0, 300),
        city: cityProvince.trim(),
        shipping_address: fullAddress.slice(0, 600),
        item_title: itemTitleSummary,
        item_meta: itemMetaSummary,
        item_image: cleanPrimaryImage || null,
        service_type: activeCourierService,
        courier_name: activeCourierName,
        courier: activeCourierName,
        courier_eta: activeCourierEta,
        shipping_eta: activeCourierEta,
        subtotal: Number(subtotal),
        shipping_cost: Number(shippingCost),
        total_amount: Number(totalPayment),
        payment_method: paymentMethodText,
        payment_status: "Menunggu Pembayaran",
        status: "pending",
        status_subtext: "Menunggu penyelesaian pembayaran di payment gateway",
        refund_status: "none",
      })
      .select("id, created_at")
      .maybeSingle();

    if (orderInsertError || !insertedOrder?.id) {
      setErrorMsg(
        `Gagal menyimpan ke tabel orders: ${
          orderInsertError?.message || "ID pesanan tidak dikembalikan database"
        }`
      );
      setSubmitting(false);
      return;
    }

    const resolvedOrderId = String(insertedOrder.id);

    // Save the order lines. Schemas differ between projects (menu_id vs product_id,
    // optional columns), so try a few shapes and STOP if none can be saved — the
    // server needs these lines to verify the price before creating a payment code.
    // 1st choice: save lines + payment + shipping rows on the server (prices from the
    // catalogue, not blocked by database policies). Fallback: the browser saves them.
    let serverSaved = false;
    try {
      const { data: itemsSession } = await supabase.auth.getSession();
      const itemsRes = await fetch("/api/orders/items", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${itemsSession?.session?.access_token || ""}` },
        body: JSON.stringify({
          orderId: resolvedOrderId,
          items: cleanItemsForStorage.map((it) => ({ menuId: it.menuId, quantity: it.quantity, name: it.name, variant: it.variant })),
          channelDetail: channelDetailText,
          note: voucherActive
            ? `Voucher ${voucherCode.trim().toUpperCase()} (-${formatRupiah(discountAmount)}) • Biaya layanan ${formatRupiah(serviceFee)}`
            : `Biaya layanan ${formatRupiah(serviceFee)}`,
        }),
      });
      if (itemsRes.ok) {
        serverSaved = true;
      } else if (itemsRes.status !== 503) {
        const j = await itemsRes.json().catch(() => ({}));
        setErrorMsg(j.stock ? String(j.error) : `${j.error || "Isi pesanan gagal disimpan."} Pesanan belum dibuat lengkap — coba lagi atau hubungi admin.`);
        setSubmitting(false);
        return;
      }
    } catch {
      // network problem → try the browser path below
    }

    if (!serverSaved && cleanItemsForStorage.length > 0) {
      const base = (it: (typeof cleanItemsForStorage)[number]) => ({
        order_id: insertedOrder.id,
        price: Number(it.price),
        quantity: Number(it.quantity),
      });
      const idOf = (it: (typeof cleanItemsForStorage)[number]) => (isValidUuid(it.menuId) ? it.menuId : null);
      const shapes: Array<(it: (typeof cleanItemsForStorage)[number]) => Record<string, unknown>> = [
        (it: (typeof cleanItemsForStorage)[number]) => ({ ...base(it), menu_id: idOf(it), product_name: it.name, variant_name: it.variant, sku: it.id.slice(0, 24), subtotal: Number(it.price * it.quantity) }),
        (it: (typeof cleanItemsForStorage)[number]) => ({ ...base(it), product_id: idOf(it), product_name: it.name, variant_name: it.variant, subtotal: Number(it.price * it.quantity) }),
        (it: (typeof cleanItemsForStorage)[number]) => ({ ...base(it), menu_id: idOf(it) }),
        (it: (typeof cleanItemsForStorage)[number]) => ({ ...base(it), product_id: idOf(it) }),
      ];
      let itemsError: string | null = "unknown";
      for (const shape of shapes) {
        const { error } = await supabase.from("order_items").insert(cleanItemsForStorage.map(shape));
        if (!error) { itemsError = null; break; }
        itemsError = error.message;
        console.error("[Levana] order_items insert:", error.message);
        if (!/column|schema cache/i.test(error.message)) break; // not a column mismatch → no point retrying
      }
      if (itemsError) {
        setErrorMsg(`Isi pesanan gagal disimpan (${itemsError}). Pesanan belum dibuat lengkap — coba lagi atau hubungi admin.`);
        setSubmitting(false);
        return;
      }
    }

    if (!serverSaved) await supabase.from("payments").insert({
      trx_code: trxCode,
      order_id: insertedOrder.id,
      order_code: orderCode,
      customer_name: recipientName.trim(),
      customer_meta: `${contactEmail.trim()} • ${
        normalizedPhone
      }`,
      payment_method: paymentMethodText,
      channel_detail: channelDetailText,
      amount: Number(totalPayment),
      admin_fee: 0,
      net_amount: Number(totalPayment),
      payment_status: "Menunggu Pembayaran",
      note: voucherActive
        ? `Voucher ${voucherCode.trim().toUpperCase()} (-${formatRupiah(
            discountAmount
          )}) • Biaya layanan ${formatRupiah(serviceFee)}`
        : `Biaya layanan ${formatRupiah(serviceFee)}`,
    });

    if (!serverSaved) await supabase.from("shippings").insert({
      order_id: insertedOrder.id,
      courier: activeCourierName,
      service: activeCourierService,
      shipping_status: "Menunggu Pembayaran",
    });

    // remember a new address in "Alamat Saya" (only after the order was saved)
    if (selectedAddressId === "new" && saveNewAddress && destination && savedAddresses.length < MAX_ADDRESSES) {
      const newAddr: SavedAddress = {
        id: `addr-${Date.now()}`,
        label: savedAddresses.length === 0 ? "Utama" : "Alamat Tambahan",
        recipient: recipientName.trim(),
        phone: normalizedPhone,
        fullAddress: shippingAddress.trim(),
        destination,
        village: String(destination.subdistrict_name || ""),
        district: String(destination.district_name || ""),
        city: String(destination.city_name || ""),
        province: String(destination.province_name || ""),
        postalCode: postalCode.trim(),
        courierNote: courierNote.trim(),
        isPrimary: savedAddresses.length === 0,
      };
      await saveAddresses(activeAuthId, [...savedAddresses, newAddr]).catch(() => null);
    }

    const newOrderRecord = {
      id: resolvedOrderId,
      user_id: activeAuthId,
      customer_id: customerId,
      customer_email: contactEmail.trim(),
      order_number: orderNumber,
      order_code: orderCode,
      invoice_number: `INV-${orderNumber}`,
      created_at: insertedOrder.created_at || new Date().toISOString(),
      status: "pending",
      status_badge: "MENUNGGU PEMBAYARAN",
      status_subtext: "Menunggu penyelesaian pembayaran di payment gateway",
      payment_status: "Menunggu Pembayaran",
      payment_method: paymentMethodText,
      courier: activeCourierName,
      courier_name: activeCourierName,
      service_type: activeCourierService,
      courier_eta: activeCourierEta,
      shipping_eta: activeCourierEta,
      contact_email: contactEmail.trim(),
      customer_name: recipientName.trim(),
      recipient_name: recipientName.trim(),
      customer_phone: normalizedPhone,
      recipient_phone: normalizedPhone,
      city: cityProvince.trim(),
      customer_note: courierNote.trim(),
      shipping_address: fullAddress,
      courier_note: courierNote.trim(),
      item_title: itemTitleSummary,
      item_meta: itemMetaSummary,
      item_image: cleanPrimaryImage || "/images/product-burgundy.png",
      subtotal,
      shipping_cost: shippingCost,
      discount_amount: discountAmount,
      voucher_code: voucherActive ? voucherCode.trim().toUpperCase() : "",
      service_fee: serviceFee,
      total_amount: totalPayment,
      items: cleanItemsForStorage,
      db_synced: true,
    };

    if (typeof window !== "undefined") {
      const ordersKey = `levana_orders_${activeAuthId}`;
      const existingRaw = window.localStorage.getItem(ordersKey);
      let existingList: unknown[] = [];
      if (existingRaw) {
        try {
          const parsed = JSON.parse(existingRaw);
          if (Array.isArray(parsed)) existingList = parsed;
        } catch {
          existingList = [];
        }
      }

      saveOrdersSafelyToStorage(ordersKey, newOrderRecord, existingList);
      try {
        window.localStorage.removeItem("levana_fallback_cart");
      } catch {
        // abaikan jika gagal
      }
    }

    try {
      const { data: paySession } = await supabase.auth.getSession();
      const payRes = await fetch("/api/payment/create", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${paySession?.session?.access_token || ""}` },
        body: JSON.stringify({
          orderId: orderNumber,
          // lets the server re-quote the exact shipping service (prices are verified server-side)
          destinationId: destination ? String(destination.id) : undefined,
          courierCode: selectedShipping?.code,
          service: selectedShipping?.service,
          grossAmount: totalPayment,
          customerName: recipientName.trim(),
          customerEmail: contactEmail.trim(),
          customerPhone: normalizedPhone,
          paymentMethod: paymentMethodId,
          bankCode: vaBank,
        }),
      });

      const payJson = await payRes.json();
      setSubmitting(false);

      // Always continue to the payment page: it shows the QRIS / VA instructions,
      // or explains why the gateway could not create them (never skip payment).
      try {
        if (payJson?.mode) {
          window.sessionStorage.setItem(`levana_pay_${orderNumber}`, JSON.stringify(payJson));
        }
      } catch {
        // abaikan jika penyimpanan sesi gagal
      }
      router.push(`/customer/pay/${encodeURIComponent(orderNumber)}`);
    } catch {
      setSubmitting(false);
      router.push(`/customer/pay/${encodeURIComponent(orderNumber)}`);
    }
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

  return (
    <PublicLayout>
      <div className="text-ink">

      <div className="container-page pt-6 pb-20">
        <Breadcrumb items={[{ label: "Beranda", href: "/" }, { label: "Keranjang", href: "/customer/cart" }, { label: "Checkout" }]} />

        <div className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-3 sm:items-center">
          <div className="flex items-center gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
              <Check className="h-3.5 w-3.5" />
            </span>
            <div className="leading-tight">
              <p className="text-2xs font-semibold tracking-caps text-success uppercase">
                TAHAP 1
              </p>
              <p className="text-xs font-semibold text-ink">
                Keranjang Belanja
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white">
              2
            </span>
            <div className="leading-tight">
              <p className="text-2xs font-semibold tracking-caps text-brand uppercase">
                SEDANG AKTIF
              </p>
              <p className="text-xs font-semibold text-brand">
                Pengiriman &amp; Pembayaran
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 opacity-55">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-strong bg-subtle text-xs font-semibold text-ink-2">
              3
            </span>
            <div className="leading-tight">
              <p className="text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                TAHAP 3
              </p>
              <p className="text-xs font-semibold text-ink-2">
                Pesanan Saya &amp; Detail
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6">
          <p className="text-2xs font-semibold tracking-caps text-brand uppercase">
            PRESISI &amp; KEANGGUNAN HARIAN
          </p>
          <h1 className="mt-1 font-serif text-3xl text-ink font-medium">
            Checkout Pembayaran
          </h1>
          <p className="mt-1 text-xs text-ink-2">
            Lengkapi alamat pengiriman dan pilih metode pembayaran untuk
            menyelesaikan pesanan Mini Pashmina-mu.
          </p>
        </div>

        {loading ? (
          <div className="mt-6 rounded-2xl border border-line bg-surface p-10 text-center text-xs text-ink-2">
            Memuat data checkout...
          </div>
        ) : (
          <form
            noValidate
            onSubmit={handlePayNow}
            className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12"
          >
            <div className="space-y-5 lg:col-span-7">
              <section className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-soft text-xs font-semibold text-brand">
                      A
                    </span>
                    <h2 className="text-base font-medium text-ink">
                      Informasi Kontak
                    </h2>
                  </div>
                  <span className="rounded bg-subtle px-2.5 py-1 text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                    AKUN TERVERIFIKASI
                  </span>
                </div>

                <div className="mt-4">
                  <label className="label">
                    Alamat email kampus / pribadi
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      required
                      placeholder="nama@mahasiswa.upnvj.ac.id"
                      className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full pr-9 pl-3.5 text-ink"
                    />
                    <Mail className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
                  </div>
                </div>

              </section>

              <section id="checkout-address" className="scroll-mt-24 rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-soft text-xs font-semibold text-brand">
                      B
                    </span>
                    <h2 className="text-base font-medium text-ink">
                      Alamat pengiriman
                    </h2>
                  </div>
                  <Link href="/customer/profile" className="text-xs font-medium text-brand hover:underline">
                    Kelola alamat
                  </Link>
                </div>

                {savedAddresses.length > 0 && (
                  <fieldset className="mt-4">
                    <legend className="label">Pilih alamat tersimpan</legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {savedAddresses.map((addr) => {
                        const on = selectedAddressId === addr.id;
                        return (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => applySavedAddress(addr)}
                            aria-pressed={on}
                            className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                              on ? "border-brand bg-brand-soft" : "border-line bg-subtle hover:border-ink-3"
                            }`}
                          >
                            <MapPin className={`mt-0.5 h-4 w-4 shrink-0 ${on ? "text-brand" : "text-ink-3"}`} />
                            <span className="min-w-0">
                              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                                {addr.label}
                                {addr.isPrimary && (
                                  <span className="rounded bg-brand px-1.5 py-px text-2xs font-semibold tracking-caps text-white uppercase">Utama</span>
                                )}
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-ink-2">
                                {addr.recipient}
                                {addr.phone ? ` · ${addr.phone}` : ""}
                              </span>
                              <span className="mt-0.5 line-clamp-2 block text-2xs text-ink-2">
                                {addr.fullAddress}
                                {areaLine(addr) ? `, ${areaLine(addr)}` : ""}
                              </span>
                              {!addr.destination && (
                                <span className="mt-1 block text-2xs font-medium text-warning">Pilih kelurahan / kecamatan di bawah</span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => applySavedAddress(null)}
                        aria-pressed={selectedAddressId === "new"}
                        className={`flex items-center gap-2.5 rounded-xl border border-dashed p-3 text-left text-xs font-medium transition ${
                          selectedAddressId === "new" ? "border-brand bg-brand-soft text-ink" : "border-line-strong text-ink-2 hover:border-ink-3"
                        }`}
                      >
                        <Plus className="h-4 w-4" /> Kirim ke alamat lain
                      </button>
                    </div>
                  </fieldset>
                )}

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="co-name">Nama penerima</label>
                    <input
                      id="co-name"
                      type="text"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      required
                      autoComplete="name"
                      className="input"
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="co-phone">
                      No. WhatsApp aktif
                    </label>
                    <input
                      id="co-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={recipientPhone}
                      onChange={(e) => {
                        setRecipientPhone(e.target.value);
                        setFieldErrors((f) => ({ ...f, phone: undefined }));
                      }}
                      required
                      placeholder="0812 3456 7890"
                      aria-invalid={fieldErrors.phone ? true : undefined}
                      className={`input ${fieldErrors.phone ? "input-error" : ""}`}
                    />
                    {fieldErrors.phone ? (
                      <p className="field-error">{fieldErrors.phone}</p>
                    ) : (
                      <p className="field-help">Dipakai kurir untuk menghubungimu.</p>
                    )}
                  </div>
                </div>

                <div className="mt-4">
                  <label className="label" htmlFor="co-address">
                    Alamat lengkap
                  </label>
                  <textarea
                    id="co-address"
                    rows={2}
                    value={shippingAddress}
                    onChange={(e) => {
                      setShippingAddress(e.target.value);
                      setFieldErrors((f) => ({ ...f, address: undefined }));
                    }}
                    required
                    autoComplete="street-address"
                    placeholder="Nama jalan, nomor rumah / kosan / kamar, RT/RW, patokan"
                    aria-invalid={fieldErrors.address ? true : undefined}
                    className={`input h-auto py-2.5 ${fieldErrors.address ? "input-error" : ""}`}
                  />
                  {fieldErrors.address && <p className="field-error">{fieldErrors.address}</p>}
                </div>

                <div className="mt-4">
                  <label className="label">Kelurahan / kecamatan</label>
                  <DestinationPicker
                    value={destination}
                    onChange={handleSelectDestination}
                    invalid={Boolean(fieldErrors.destination)}
                  />
                  {fieldErrors.destination ? (
                    <p className="field-error">{fieldErrors.destination}</p>
                  ) : (
                    !destination && <p className="field-help">Ketik minimal 3 huruf. Ongkir dihitung dari pilihan ini.</p>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="co-city">Kota / kabupaten &amp; provinsi</label>
                    <input
                      id="co-city"
                      type="text"
                      value={destination ? [destination.city_name, destination.province_name].filter(Boolean).map((x) => String(x).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())).join(", ") || cityProvince : ""}
                      readOnly
                      tabIndex={-1}
                      placeholder="Terisi otomatis"
                      className="input bg-subtle text-ink-2"
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="co-zip">Kode pos</label>
                    <input
                      id="co-zip"
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, "").slice(0, 5))}
                      readOnly={Boolean(destination && destinationZip(destination))}
                      placeholder="Terisi otomatis"
                      className={`input num ${destination && destinationZip(destination) ? "bg-subtle text-ink-2" : ""}`}
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <label className="label" htmlFor="co-note">
                    Catatan untuk kurir <span className="font-normal text-ink-3">(opsional)</span>
                  </label>
                  <input
                    id="co-note"
                    type="text"
                    value={courierNote}
                    onChange={(e) => setCourierNote(e.target.value)}
                    placeholder="Titip di pos sekuriti / meja paket lobi jika sedang kelas"
                    className="input"
                  />
                </div>

                {selectedAddressId === "new" && savedAddresses.length < MAX_ADDRESSES && (
                  <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-ink-2">
                    <input
                      type="checkbox"
                      checked={saveNewAddress}
                      onChange={(e) => setSaveNewAddress(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-line-strong accent-brand"
                    />
                    Simpan alamat ini ke Alamat Saya untuk checkout berikutnya
                  </label>
                )}
              </section>

              <section className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-soft text-xs font-semibold text-brand">
                      C
                    </span>
                    <h2 className="text-base font-medium text-ink">
                      Opsi pengiriman
                    </h2>
                  </div>
                  <span className="text-xs text-ink-3">via RajaOngkir</span>
                </div>
                <div className="mt-4">
                  <ShippingRates
                    destination={destination}
                    totalItems={totalQty}
                    selectShippingAction={handleSelectShipping}
                  />
                </div>
              </section>

              <section className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-soft text-xs font-semibold text-brand">
                      D
                    </span>
                    <h2 className="text-base font-medium text-ink">
                      Metode Pembayaran
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1 text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                    <Lock className="h-3 w-3 text-brand" />
                    <span>TERENKRIPSI AMAN</span>
                  </span>
                </div>

                <div className="mt-4 space-y-2.5">
                  <div
                    onClick={() => setPaymentMethodId("qris")}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        setPaymentMethodId("qris");
                      }
                    }}
                    className={`cursor-pointer rounded-xl border p-3.5 transition ${
                      paymentMethodId === "qris"
                        ? "border-brand bg-brand-soft"
                        : "border-line bg-subtle"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            paymentMethodId === "qris"
                              ? "border-brand"
                              : "border-line-strong"
                          }`}
                        >
                          {paymentMethodId === "qris" && (
                            <span className="h-2 w-2 rounded-full bg-brand" />
                          )}
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-ink">
                            QRIS (Semua E-Wallet &amp; Mobile Banking)
                          </p>
                          <p className="mt-0.5 text-xs text-ink-2">
                            GoPay, OVO, ShopeePay, DANA, BCA Mobile, Livin
                            Mandiri
                          </p>
                        </div>
                      </div>
                      <span className="rounded bg-success-soft px-2 py-0.5 text-2xs font-semibold tracking-caps text-success uppercase">
                        BEBAS BIAYA ADMIN
                      </span>
                    </div>

                    {paymentMethodId === "qris" && (
                      <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-brand/20 bg-surface p-3 text-xs leading-relaxed text-ink-2">
                        <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                        <div>
                          <p className="text-2xs font-semibold tracking-caps text-brand uppercase">
                            INSTRUKSI PEMBAYARAN OTOMATIS
                          </p>
                          <p className="mt-0.5">
                            Transaksi akan diproses melalui payment gateway
                            setelah kamu menekan tombol{" "}
                            <strong>&lsquo;Bayar Sekarang&rsquo;</strong>.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setPaymentMethodId("va")}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border p-3.5 text-left transition ${
                      paymentMethodId === "va"
                        ? "border-brand bg-brand-soft"
                        : "border-line bg-subtle"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          paymentMethodId === "va"
                            ? "border-brand"
                            : "border-line-strong"
                        }`}
                      >
                        {paymentMethodId === "va" && (
                          <span className="h-2 w-2 rounded-full bg-brand" />
                        )}
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-ink">
                          Transfer Virtual Account (Verifikasi Instan)
                        </p>
                        <p className="mt-0.5 text-xs text-ink-2">
                          BCA, Mandiri, BNI, BRI, Permata Bank
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="rounded border border-line-strong bg-surface px-1.5 py-0.5 text-2xs font-semibold text-ink-2">
                        BCA
                      </span>
                      <span className="rounded border border-line-strong bg-surface px-1.5 py-0.5 text-2xs font-semibold text-ink-2">
                        Mandiri
                      </span>
                    </div>
                  </button>

                  {paymentMethodId === "va" && (
                    <div className="flex flex-wrap gap-2 rounded-xl border border-line bg-surface p-3">
                      <p className="w-full text-xs font-semibold text-ink-2">
                        Pilih bank
                      </p>
                      {["BCA", "MANDIRI", "BNI", "BRI", "PERMATA"].map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setVaBank(b)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                            vaBank === b
                              ? "border-brand bg-brand-soft text-brand"
                              : "border-line bg-subtle text-ink-2"
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                  )}

                </div>
              </section>
            </div>

            <div className="lg:col-span-5">
              <section className="sticky top-20 rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between border-b border-line pb-3.5">
                  <h2 className="text-base font-medium text-ink">
                    Ringkasan Pesanan
                  </h2>
                  <span className="rounded bg-subtle px-2.5 py-1 text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                    {totalQty} ITEM
                  </span>
                </div>

                <div className="mt-4 space-y-3.5">
                  {items.map((item, idx) => (
                    <div
                      key={`${item.id}-${item.variant}-${idx}`}
                      className="flex items-start justify-between gap-3 border-b border-line pb-3.5 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-start gap-3">
                        <div className="relative h-14 w-12 shrink-0 overflow-hidden rounded-lg border border-line bg-subtle">
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute right-1 bottom-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-ink px-1 text-2xs font-semibold text-white">
                            {item.quantity}
                          </span>
                        </div>
                        <div>
                          <p className="text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                            MODAL VISCOSE
                          </p>
                          <p className="text-xs font-medium text-ink">
                            {item.name}
                          </p>
                          <p className="text-2xs text-ink-2">
                            {item.variant} • {item.specText}
                          </p>
                          <p className="mt-1 text-xs font-semibold text-ink">
                            {formatRupiah(item.price * item.quantity)}
                          </p>
                        </div>
                      </div>

                      {item.tagLabel && (
                        <span className="shrink-0 text-2xs font-medium text-ink-2">
                          {item.tagLabel}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-4 rounded-xl border border-line bg-subtle p-3">
                  <label htmlFor="voucher-code" className="text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                    Punya kode voucher?
                  </label>
                  {voucherActive ? (
                    <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-brand/20 bg-brand-soft px-3 py-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-brand">
                        <Tag className="h-3.5 w-3.5" /> {voucherCode} · diskon 10%
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setVoucherActive(false);
                          setVoucherCode("");
                          try { window.localStorage.removeItem("levana_active_voucher"); } catch { /* ignore */ }
                        }}
                        className="text-2xs font-semibold text-brand underline-offset-2 hover:underline"
                      >
                        Hapus
                      </button>
                    </div>
                  ) : (
                    <div className="mt-1.5 flex gap-1.5">
                      <input
                        id="voucher-code"
                        type="text"
                        value={voucherCode}
                        onChange={(e) => setVoucherCode(e.target.value)}
                        placeholder="Masukkan kode"
                        className="h-8 rounded-sm border border-line-strong bg-surface text-sm text-ink uppercase outline-none transition-colors placeholder:normal-case placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 flex-1 px-2.5 text-ink"
                      />
                      <button
                        type="button"
                        onClick={handleApplyVoucher}
                        disabled={!voucherCode.trim()}
                        className="btn-secondary btn-sm"
                      >
                        Terapkan
                      </button>
                    </div>
                  )}
                </div>

                {errorMsg && (
                  <p className="mt-3 rounded-lg bg-brand-soft px-3 py-2 text-xs font-medium text-brand">
                    {errorMsg}
                  </p>
                )}

                <div className="mt-4 space-y-2 border-t border-line pt-3.5 text-xs">
                  <div className="flex justify-between text-ink-2">
                    <span>Subtotal Produk ({totalQty} Item)</span>
                    <span className="font-semibold text-ink">
                      {formatRupiah(subtotal)}
                    </span>
                  </div>

                  {voucherActive && (
                    <div className="flex justify-between text-brand">
                      <span>
                        Diskon voucher (<strong className="uppercase">{voucherCode}</strong>)
                      </span>
                      <span className="font-semibold">
                        - {formatRupiah(discountAmount)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-start justify-between text-ink-2">
                    <div>
                      <span className="block">
                        Ongkos Kirim ({activeCourierName})
                      </span>
                      <span className="block text-2xs text-ink-2">
                        Studio Jaksel → {cityProvince || "Jabodetabek"}
                      </span>
                    </div>
                    <span className="font-semibold text-ink">
                      {formatRupiah(shippingCost)}
                    </span>
                  </div>

                  <div className="flex justify-between text-ink-2">
                    <span>Biaya layanan</span>
                    <span className="font-semibold text-ink">
                      {formatRupiah(serviceFee)}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between border-t border-line pt-3">
                    <div>
                      <span className="block text-2xs font-semibold tracking-caps text-ink uppercase">
                        TOTAL PEMBAYARAN
                      </span>
                      <span className="block text-2xs text-ink-2">
                        Sudah termasuk ongkir &amp; biaya layanan
                      </span>
                    </div>
                    <span className="text-xl font-medium text-brand">
                      {formatRupiah(totalPayment)}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary btn-lg mt-4 flex w-full"
                >
                  <span>
                    {submitting
                      ? "Memproses pesanan…"
                      : `Bayar sekarang · ${formatRupiah(totalPayment)}`}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <p className="mt-2.5 text-center text-2xs leading-relaxed text-ink-2">
                  Dengan menekan tombol, kamu menyetujui{" "}
                  <Link href="/syarat-ketentuan" target="_blank" className="font-medium text-brand-hover underline-offset-2 hover:underline">
                    Syarat &amp; Ketentuan
                  </Link>{" "}
                  Levana Studio.
                </p>
              </section>
            </div>
          </form>
        )}
      </div>

      </div>
    </PublicLayout>
  );
}

export default function CustomerCheckoutPage(): React.JSX.Element {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-subtle text-xs text-ink-2">
          Memuat halaman checkout...
        </div>
      }
    >
      <CheckoutPageInner />
    </Suspense>
  );
}