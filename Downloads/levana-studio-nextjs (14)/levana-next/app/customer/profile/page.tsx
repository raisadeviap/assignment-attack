"use client";

import React, { useEffect, useRef, useState } from "react";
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
  Heart,
  IdCard,
  Mail,
  Smartphone,
  RotateCcw,
  Camera,
  Save,
  Plus,
  MapPin,
  MessageCircle,
  CheckCircle2,
  X,
} from "lucide-react";

import PublicLayout from "@/components/public/PublicLayout";
import { Breadcrumb } from "@/components/public/ui";
import AccountSidebar from "@/components/public/AccountSidebar";
import { DestinationPicker, destinationZip, type DestinationOption } from "@/components/ShippingEstimator";
import { areaLine, loadAddresses, MAX_ADDRESSES, saveAddresses, type SavedAddress } from "@/lib/public/addresses";

type AddressItem = SavedAddress;

export default function CustomerProfilePage(): React.JSX.Element {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [userId, setUserId] = useState<string | null>(null);
  const [memberCode, setMemberCode] = useState<string>("ID: LVN-NEW");
  const [fullName, setFullName] = useState<string>("Member Levana");
  const [email, setEmail] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [avatarUrl, setAvatarUrl] = useState<string>("");

  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [showAddressForm, setShowAddressForm] = useState<boolean>(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addrRecipient, setAddrRecipient] = useState<string>("");
  const [addrLabel, setAddrLabel] = useState<string>("Alamat Utama");
  const [addrPhone, setAddrPhone] = useState<string>("");
  const [addrFull, setAddrFull] = useState<string>("");
  const [addrNote, setAddrNote] = useState<string>("");
  const [addrDest, setAddrDest] = useState<DestinationOption | null>(null);
  const [addrZip, setAddrZip] = useState<string>("");
  const [addrError, setAddrError] = useState<string>("");

  const [showPasswordModal, setShowPasswordModal] = useState<boolean>(false);
  const [newPassword, setNewPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");

  const [cartCount, setCartCount] = useState<number>(0);
  const [activeOrdersCount, setActiveOrdersCount] = useState<number>(0);
  const [wishlistCount, setWishlistCount] = useState<number>(0);

  const [saving, setSaving] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;

    async function loadUserData() {
      const { data: sessionData } = await supabase.auth.getSession();
      const authUser = sessionData?.session?.user;

      if (!authUser) {
        router.replace(`/auth?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }

      if (!active) return;
      setUserId(authUser.id);
      setMemberCode(`ID: LVN-${authUser.id.slice(0, 6).toUpperCase()}`);

      const { data: profileRow } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authUser.id)
        .maybeSingle();

      if (profileRow?.role === "owner" || profileRow?.role === "staff") {
        router.replace("/admin");
        return;
      }

      const meta = authUser.user_metadata || {};
      const resolvedName =
        profileRow?.name ||
        meta.name ||
        authUser.email?.split("@")[0] ||
        "Member Levana";
      const resolvedEmail = profileRow?.email || authUser.email || "";
      const resolvedPhone = profileRow?.phone || meta.phone || "";

      if (active) {
        setFullName(String(resolvedName));
        setEmail(String(resolvedEmail));
        setPhone(String(resolvedPhone));
        if (profileRow?.avatar_url || meta.avatar_url) {
          setAvatarUrl(String(profileRow?.avatar_url || meta.avatar_url));
        }
      }

      const savedList = await loadAddresses(authUser);
      if (active) setAddresses(savedList);

      const { data: cartRow } = await supabase
        .from("carts")
        .select("id")
        .eq("user_id", authUser.id)
        .maybeSingle();

      if (cartRow?.id && active) {
        const { data: items } = await supabase
          .from("cart_items")
          .select("quantity")
          .eq("cart_id", cartRow.id);

        if (items && active) {
          setCartCount(
            items.reduce((sum, r) => sum + Number(r.quantity || 0), 0)
          );
        }
      }

      const { data: wishRows } = await supabase
        .from("wishlists")
        .select("id")
        .eq("user_id", authUser.id);

      if (wishRows && active) {
        setWishlistCount(wishRows.length);
      }

      const { data: orderRows } = await supabase
        .from("orders")
        .select("id, status")
        .eq("user_id", authUser.id);

      if (orderRows && active) {
        const activeCount = orderRows.filter(
          (o) =>
            !["completed", "cancelled", "selesai", "batal"].includes(
              String(o.status || "").toLowerCase()
            )
        ).length;
        setActiveOrdersCount(activeCount);
      }
    }

    loadUserData();
    return () => {
      active = false;
    };
  }, [router]);

  const persistAddresses = async (nextList: AddressItem[]) => {
    setAddresses(nextList);
    if (!userId) return;
    const err = await saveAddresses(userId, nextList);
    if (err) setFeedbackMsg({ type: "error", text: `Alamat belum tersimpan ke akun: ${err}` });
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFeedbackMsg(null);
    const validTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type)) {
      setFeedbackMsg({
        type: "error",
        text: "Format yang didukung: JPEG, PNG.",
      });
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setFeedbackMsg({
        type: "error",
        text: "Ukuran foto maksimal 2.0 MB.",
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackMsg(null);

    if (!fullName.trim()) {
      setFeedbackMsg({ type: "error", text: "Nama lengkap wajib diisi." });
      return;
    }

    setSaving(true);
    const primaryAddr = addresses.find((a) => a.isPrimary) || addresses[0];

    if (userId) {
      await supabase.from("profiles").upsert({
        id: userId,
        name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        address: primaryAddr ? `${primaryAddr.fullAddress}, ${areaLine(primaryAddr)}`.slice(0, 600) : null,
        avatar_url: avatarUrl.startsWith("data:") ? null : avatarUrl || null,
        role: "customer",
        status: "active",
      });

      await supabase.auth.updateUser({
        data: {
          name: fullName.trim(),
          phone: phone.trim(),
        },
      });
    }

    setSaving(false);
    setFeedbackMsg({
      type: "success",
      text: "Perubahan profil berhasil disimpan.",
    });
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackMsg(null);

    if (newPassword.length < 8) {
      setFeedbackMsg({
        type: "error",
        text: "Kata sandi baru minimal 8 karakter.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setFeedbackMsg({
        type: "error",
        text: "Konfirmasi kata sandi tidak sama.",
      });
      return;
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setFeedbackMsg({ type: "error", text: error.message });
    } else {
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordModal(false);
      setFeedbackMsg({
        type: "success",
        text: "Kata sandi berhasil diperbarui.",
      });
    }
  };

  const openAddAddress = () => {
    if (addresses.length >= MAX_ADDRESSES) {
      setFeedbackMsg({
        type: "error",
        text: "Maksimal 5 alamat tersimpan.",
      });
      return;
    }
    setEditingAddressId(null);
    setAddrRecipient(fullName || "");
    setAddrLabel(addresses.length === 0 ? "Utama" : "Alamat Tambahan");
    setAddrPhone(phone || "");
    setAddrFull("");
    setAddrNote("");
    setAddrDest(null);
    setAddrZip("");
    setAddrError("");
    setShowAddressForm(true);
  };

  const openEditAddress = (addr: AddressItem) => {
    setEditingAddressId(addr.id);
    setAddrRecipient(addr.recipient);
    setAddrLabel(addr.isPrimary ? "Utama" : addr.label);
    setAddrPhone(addr.phone);
    setAddrFull(addr.fullAddress);
    setAddrNote(addr.courierNote);
    setAddrDest(addr.destination);
    setAddrZip(addr.postalCode);
    setAddrError("");
    setShowAddressForm(true);
  };

  const handleSaveAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addrFull.trim() || !addrRecipient.trim()) return;
    if (!addrDest) {
      setAddrError("Pilih kelurahan / kecamatan supaya kab/kota, provinsi, dan kode pos terisi.");
      return;
    }
    if (!/^\d{5}$/.test(addrZip)) {
      setAddrError("Kode pos harus 5 angka.");
      return;
    }
    setAddrError("");
    const area = {
      destination: addrDest,
      village: String(addrDest.subdistrict_name || ""),
      district: String(addrDest.district_name || ""),
      city: String(addrDest.city_name || ""),
      province: String(addrDest.province_name || ""),
      postalCode: addrZip,
    };

    if (editingAddressId) {
      const updated = addresses.map((a) =>
        a.id === editingAddressId
          ? {
              ...a,
              ...area,
              recipient: addrRecipient.trim(),
              label: a.isPrimary ? "Utama" : addrLabel.trim() || "Alamat",
              phone: addrPhone.trim(),
              fullAddress: addrFull.trim(),
              courierNote: addrNote.trim(),
            }
          : a
      );
      void persistAddresses(updated);
    } else {
      const created: AddressItem = {
        id: `addr-${Date.now()}`,
        ...area,
        recipient: addrRecipient.trim(),
        label: addrLabel.trim() || "Alamat Tambahan",
        phone: addrPhone.trim(),
        fullAddress: addrFull.trim(),
        courierNote: addrNote.trim(),
        isPrimary: addresses.length === 0,
      };
      void persistAddresses([...addresses, created]);
    }

    setShowAddressForm(false);
    setEditingAddressId(null);
    setFeedbackMsg({
      type: "success",
      text: "Daftar alamat pengiriman diperbarui.",
    });
  };

  const handleSetPrimary = (id: string) => {
    const next = addresses.map((a) => ({
      ...a,
      isPrimary: a.id === id,
      label: a.id === id ? "Utama" : a.label === "Utama" ? "Alamat" : a.label,
    }));
    void persistAddresses(next);
  };

  const handleDeleteAddress = (id: string) => {
    const filtered = addresses.filter((a) => a.id !== id);
    if (filtered.length > 0 && !filtered.some((a) => a.isPrimary)) {
      filtered[0].isPrimary = true;
      filtered[0].label = "Utama";
    }
    void persistAddresses(filtered);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/auth");
    router.refresh();
  };

  const initials =
    fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "M";

  return (
    <PublicLayout>
      <div className="text-ink">

      {/* Main Content */}
      <div className="container-page pt-6 pb-20">
        {/* Breadcrumb */}
        <Breadcrumb items={[{ label: "Beranda", href: "/" }, { label: "Akun saya", href: "/customer/profile" }, { label: "Profil & alamat" }]} />

        {feedbackMsg && (
          <div
            className={`mt-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs ${
              feedbackMsg.type === "success"
                ? "border-success/25 bg-success-soft text-success"
                : "border-danger/25 bg-danger-soft text-danger"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{feedbackMsg.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setFeedbackMsg(null)}
              className="text-current opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <AccountSidebar className="lg:col-span-3" />

          {/* Kolom Kanan: Profil Pengguna + Alamat Saya */}
          <div className="space-y-6 lg:col-span-9">
            {/* Card Profil Pengguna */}
            <form
              onSubmit={handleSaveProfile}
              className="rounded-xl border border-line bg-surface p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3.5">
                <div>
                  <h1 className="text-xl font-medium text-ink">
                    Profil Pengguna
                  </h1>
                  <p className="mt-0.5 text-xs text-ink-2">
                    Atur data diri dan keamanan akunmu
                  </p>
                </div>
                <span className="text-2xs font-semibold tracking-caps text-ink-3 uppercase">
                  {memberCode}
                </span>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12">
                {/* Input Form Kiri */}
                <div className="space-y-4 text-xs md:col-span-8">
                  <div>
                    <label className="block text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                      NAMA LENGKAP
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nama lengkapmu"
                        className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full pr-9 pl-3 text-ink"
                      />
                      <IdCard className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                        ALAMAT EMAIL
                      </label>
                    </div>
                    <div className="relative mt-1.5">
                      <input
                        type="email"
                        readOnly
                        value={email}
                        placeholder="Email akun terdaftar"
                        className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full pr-9 pl-3 text-ink-2"
                      />
                      <Mail className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
                    </div>
                    <p className="mt-1 text-2xs text-ink-2">
                      Dipakai untuk masuk ke akun dan mengatur ulang kata sandi.
                    </p>
                  </div>

                  <div>
                    <label className="block text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                      NOMOR HANDPHONE
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Contoh: 0812xxxxxxxx"
                        className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full pr-9 pl-3 text-ink"
                      />
                      <Smartphone className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
                    </div>
                  </div>

                  {/* Baris Kata Sandi */}
                  <div className="flex items-center justify-between border-t border-line pt-3.5">
                    <div className="flex items-center gap-2.5">
                      <RotateCcw className="h-3.5 w-3.5 text-ink-2" />
                      <div>
                        <p className="text-xs font-semibold text-ink">
                          Kata Sandi
                        </p>
                        <p className="text-2xs text-ink-2">
                          Ganti kata sandi secara berkala supaya akunmu tetap aman
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowPasswordModal((prev) => !prev)}
                      className="text-2xs font-semibold tracking-caps text-brand uppercase hover:underline"
                    >
                      Ubah kata sandi
                    </button>
                  </div>

                  {showPasswordModal && (
                    <div className="space-y-3 rounded-xl border border-line bg-subtle p-3.5">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <input
                          type="password"
                          minLength={8}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Kata sandi baru (min. 8)"
                          className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 px-3"
                        />
                        <input
                          type="password"
                          minLength={8}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Konfirmasi kata sandi"
                          className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 px-3"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowPasswordModal(false)}
                          className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-2xs font-semibold text-ink-2"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={handleUpdatePassword}
                          className="btn-primary btn-sm"
                        >
                          Update Sandi
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={saving}
                      className="btn-primary btn-sm"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>
                        {saving ? "MENYIMPAN..." : "SIMPAN PERUBAHAN"}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Kolom Foto Profil Kanan */}
                <div className="flex flex-col items-center justify-start pt-1 text-center md:col-span-4">
                  <p className="text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                    FOTO PROFIL
                  </p>

                  <div className="mt-3 flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-line bg-subtle">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={fullName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-xl font-medium text-brand">
                        {initials}
                      </span>
                    )}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoChange}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-4 py-1.5 text-2xs font-semibold tracking-caps text-brand uppercase hover:border-brand"
                  >
                    <Camera className="h-3 w-3" />
                    <span>Pilih foto</span>
                  </button>

                  <p className="mt-2 max-w-[175px] text-2xs leading-relaxed text-ink-2">
                    Ukuran maks: 2.0 MB. Format yang didukung: JPEG, PNG.
                    Direkomendasikan rasio 1:1.
                  </p>
                </div>
              </div>
            </form>

            {/* Card Alamat Saya */}
            <section className="rounded-xl border border-line bg-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5">
                <div>
                  <h2 className="text-xl font-medium text-ink">
                    Alamat Saya
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-2">
                    Simpan alamat pengiriman supaya checkout lebih cepat.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={openAddAddress}
                  className="btn-secondary btn-sm"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah alamat</span>
                </button>
              </div>

              {showAddressForm && (
                <form
                  onSubmit={handleSaveAddress}
                  className="mt-4 space-y-3 rounded-xl border border-line bg-subtle p-4 text-xs"
                >
                  <p className="text-xs font-semibold text-ink">
                    {editingAddressId ? "Ubah Alamat" : "Tambah Alamat Baru"}
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      value={addrRecipient}
                      onChange={(e) => setAddrRecipient(e.target.value)}
                      placeholder="Nama penerima"
                      className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 px-3"
                    />
                    <input
                      type="text"
                      value={addrPhone}
                      onChange={(e) => setAddrPhone(e.target.value)}
                      placeholder="No. HP penerima"
                      className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 px-3"
                    />
                    <input
                      type="text"
                      value={addrLabel}
                      onChange={(e) => setAddrLabel(e.target.value)}
                      placeholder="Label (mis. Kos / Rumah)"
                      className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 px-3"
                    />
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={addrFull}
                    onChange={(e) => setAddrFull(e.target.value)}
                    placeholder="Nama jalan, nomor rumah / kos / kamar, RT/RW, patokan"
                    className="py-2.5 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full px-3"
                  />
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-ink">Kelurahan / kecamatan</p>
                    <DestinationPicker
                      value={addrDest}
                      onChange={(d) => {
                        setAddrDest(d);
                        setAddrZip(d ? destinationZip(d) : "");
                        setAddrError("");
                      }}
                      invalid={Boolean(addrError) && !addrDest}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {([
                      ["Kecamatan", addrDest?.district_name],
                      ["Kab. / kota", addrDest?.city_name],
                      ["Provinsi", addrDest?.province_name],
                    ] as const).map(([lbl, val]) => (
                      <label key={lbl} className="block">
                        <span className="mb-1 block text-2xs font-semibold tracking-caps text-ink-2 uppercase">{lbl}</span>
                        <input
                          type="text"
                          readOnly
                          tabIndex={-1}
                          value={val ? String(val).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : ""}
                          placeholder="Terisi otomatis"
                          className="h-10 w-full rounded-sm border border-line bg-subtle px-3 text-sm text-ink-2 outline-none placeholder:text-ink-3"
                        />
                      </label>
                    ))}
                    <label className="block">
                      <span className="mb-1 block text-2xs font-semibold tracking-caps text-ink-2 uppercase">Kode pos</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        value={addrZip}
                        onChange={(e) => setAddrZip(e.target.value.replace(/\D/g, "").slice(0, 5))}
                        readOnly={Boolean(addrDest && destinationZip(addrDest))}
                        placeholder="Terisi otomatis"
                        className="num h-10 w-full rounded-sm border border-line-strong bg-surface px-3 text-sm text-ink outline-none read-only:border-line read-only:bg-subtle read-only:text-ink-2 placeholder:text-ink-3 focus:border-brand"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={addrNote}
                    onChange={(e) => setAddrNote(e.target.value)}
                    placeholder="Catatan kurir (opsional)"
                    className="h-10 rounded-sm border border-line-strong bg-surface text-sm text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/12 w-full px-3"
                  />
                  {addrError && <p className="text-xs text-danger">{addrError}</p>}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddressForm(false)}
                      className="rounded-lg border border-line-strong bg-surface px-3.5 py-1.5 text-2xs font-semibold text-ink-2"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="btn-primary btn-sm"
                    >
                      Simpan Alamat
                    </button>
                  </div>
                </form>
              )}

              {addresses.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-subtle px-4 py-8 text-center">
                  <p className="text-xs font-semibold text-ink">
                    Belum Ada Alamat Tersimpan
                  </p>
                  <p className="mt-1 text-xs text-ink-2">
                    Tambahkan alamat tujuan pengiriman agar proses checkout lebih
                    cepat.
                  </p>
                  <button
                    type="button"
                    onClick={openAddAddress}
                    className="btn-primary btn-sm mt-4"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah alamat pertama</span>
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className={`rounded-xl border p-4 ${
                        addr.isPrimary
                          ? "border-brand/30 bg-brand-soft"
                          : "border-line bg-surface"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-ink">
                              {addr.recipient}
                            </span>
                            {addr.phone && (
                              <>
                                <span className="text-ink-3">|</span>
                                <span className="text-xs text-ink-2">
                                  {addr.phone}
                                </span>
                              </>
                            )}
                            {addr.isPrimary && (
                              <span className="rounded bg-brand px-2 py-0.5 text-2xs font-semibold tracking-caps text-white uppercase">
                                UTAMA
                              </span>
                            )}
                          </div>

                          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-ink-2">
                            {addr.fullAddress}
                          </p>
                          {areaLine(addr) ? (
                            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-ink-2">{areaLine(addr)}</p>
                          ) : (
                            <p className="mt-1 text-2xs font-medium text-warning">
                              Lengkapi kecamatan, kab/kota, provinsi & kode pos — klik Ubah.
                            </p>
                          )}

                          {addr.courierNote && (
                            <p className="mt-1.5 inline-flex items-center gap-1.5 text-2xs text-brand">
                              <MapPin className="h-3 w-3" />
                              <span>Catatan Kurir: {addr.courierNote}</span>
                            </p>
                          )}


                        </div>

                        <div className="flex flex-col items-end gap-2">
                          <div className="flex items-center gap-2 text-2xs font-semibold">
                            <button
                              type="button"
                              onClick={() => openEditAddress(addr)}
                              className="text-brand hover:underline"
                            >
                              Ubah
                            </button>
                            <span className="text-ink-3">|</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteAddress(addr.id)}
                              className="text-ink-2 hover:text-danger"
                            >
                              Hapus
                            </button>
                          </div>

                          {addr.isPrimary ? (
                            <span className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2.5 py-1 text-2xs font-semibold tracking-caps text-ink-2 uppercase">
                              <CheckCircle2 className="h-3 w-3 text-success" />
                              <span>ALAMAT UTAMA</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSetPrimary(addr.id)}
                              className="rounded border border-line-strong bg-surface px-2.5 py-1 text-2xs font-semibold tracking-caps text-ink-2 uppercase hover:border-brand hover:text-brand"
                            >
                              Atur sebagai utama
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5 text-2xs text-ink-2">
                <span>Kamu bisa menyimpan hingga 5 alamat.</span>
              </div>
            </section>
          </div>
        </div>
      </div>

      </div>
    </PublicLayout>
  );
}