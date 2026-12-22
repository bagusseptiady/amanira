import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import {
  SYSTEM_ADMIN_ROLE,
  type BillingCycle,
  type CreateSubscriptionOrderPayload,
  type SubscriptionOrderPublic,
  type SubscriptionPublic,
} from '../api/types';
import { Icon } from '../components/Icon';
import { Brand, LogoMark } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { useMosque } from '../context/MosqueContext';
import { useToast } from '../context/ToastContext';
import { formatRupiah } from '../lib/format';
import { demoLoginUrl, demoSiteUrl, detectTenant, tenantSiteUrl } from '../lib/tenant';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

interface OrderFormState {
  mosqueName: string;
  area: string;
  address: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  notes: string;
}

const EMPTY_FORM: OrderFormState = {
  mosqueName: '',
  area: '',
  address: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  notes: '',
};

const FEATURES: { icon: string; title: string; body: string }[] = [
  {
    icon: 'public',
    title: 'Portal publik per masjid',
    body: 'Setiap masjid tampil di subdomain resminya sendiri, sehingga jamaah langsung melihat laporan masjid yang dituju.',
  },
  {
    icon: 'approval',
    title: 'Alur persetujuan berjenjang',
    body: 'Bendahara DKM mencatat dan mengajukan transaksi; Ketua DKM memeriksa, menyetujui, lalu mempublikasikannya.',
  },
  {
    icon: 'receipt_long',
    title: 'Laporan bulanan & tahunan',
    body: 'Ringkasan saldo, pemasukan, pengeluaran, dan arus kas per kategori siap dibaca jamaah dan diunduh sebagai PDF.',
  },
  {
    icon: 'shield',
    title: 'Privasi jamaah terjaga',
    body: 'Identitas donatur, nomor rekening, catatan internal, dan dokumen bukti tidak pernah tampil di portal publik.',
  },
  {
    icon: 'lock',
    title: 'Data masjid terisolasi',
    body: 'Satu masjid, satu ruang data. Akun pengurus hanya dapat mengakses data masjidnya sendiri.',
  },
  {
    icon: 'support_agent',
    title: 'Pendampingan Admin AMANIRA',
    body: 'Aktivasi, penyiapan akun pengurus, dan perpanjangan langganan dibantu langsung oleh Admin AMANIRA.',
  },
];

const STEPS: { icon: string; title: string; body: string }[] = [
  {
    icon: 'edit_note',
    title: 'Isi formulir langganan',
    body: 'Lengkapi data masjid, narahubung, dan pilih paket bulanan atau tahunan.',
  },
  {
    icon: 'payments',
    title: 'Transfer & konfirmasi',
    body: 'Transfer sesuai nominal ke rekening resmi, lalu konfirmasi dengan menyebutkan nomor order.',
  },
  {
    icon: 'fact_check',
    title: 'Verifikasi Admin',
    body: 'Admin AMANIRA memeriksa pembayaran dan menyiapkan subdomain serta akun pengurus masjid.',
  },
  {
    icon: 'rocket_launch',
    title: 'Portal aktif',
    body: 'Pengurus dapat mulai mencatat transaksi. Masjid baru memperoleh uji coba gratis 14 hari.',
  },
];

function DirectorySkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-gutter-lg" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="h-56 rounded-md bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-4 animate-pulse"
        >
          <div className="w-11 h-11 rounded-md bg-surface-container-high" />
          <div className="h-5 w-2/3 rounded bg-surface-container-high" />
          <div className="h-4 w-1/2 rounded bg-surface-container" />
          <div className="h-11 w-full rounded bg-surface-container-high mt-auto" />
        </div>
      ))}
    </div>
  );
}

function PricingSkeleton() {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-4 animate-pulse" aria-hidden="true">
      <div className="h-4 w-32 rounded bg-surface-container" />
      <div className="h-7 w-2/3 rounded bg-surface-container-high" />
      <div className="h-12 w-1/2 rounded bg-surface-container-high" />
      <div className="h-4 w-3/4 rounded bg-surface-container" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-3.5 w-full rounded bg-surface-container" />
      ))}
      <div className="h-11 w-full rounded bg-surface-container-high mt-2" />
    </div>
  );
}

export function CentralLandingPage() {
  const { mosques, loading, error, reload } = useMosque();
  const { isAuthenticated, user } = useAuth();
  const toast = useToast();
  const tenant = detectTenant();
  const isSystemAdmin = isAuthenticated && user?.role === SYSTEM_ADMIN_ROLE;

  const [info, setInfo] = useState<SubscriptionPublic | null>(null);
  const [infoLoading, setInfoLoading] = useState(true);
  const [infoError, setInfoError] = useState<string | null>(null);

  const [billing, setBilling] = useState<BillingCycle>('monthly');
  const [form, setForm] = useState<OrderFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubscriptionOrderPublic | null>(null);

  const orderRef = useRef<HTMLElement | null>(null);

  const loadInfo = useCallback(async (silent = false) => {
    if (!silent) {
      setInfoLoading(true);
      setInfoError(null);
    }
    try {
      const res = await api.get<SubscriptionPublic>('/subscription/plans');
      setInfo(res);
      setInfoError(null);
    } catch (err) {
      if (!silent) setInfoError(errorMessage(err));
    } finally {
      if (!silent) setInfoLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

  const plan = info?.plans[0] ?? null;
  const payment = info?.payment ?? null;
  const demo = info?.demo ?? null;
  const monthlyPrice = plan?.monthlyPrice ?? 50_000;
  const yearlyPrice = plan?.yearlyPrice ?? 500_000;
  const trialDays = plan?.trialDays ?? 14;
  const yearlySavings = Math.max(0, monthlyPrice * 12 - yearlyPrice);
  const activePrice = billing === 'yearly' ? yearlyPrice : monthlyPrice;
  const directory = useMemo(() => mosques.filter((m) => !m.isDemo), [mosques]);
  const showDirectorySkeleton = loading && mosques.length === 0;

  const scrollTo = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const choosePlan = (cycle: BillingCycle) => {
    setBilling(cycle);
    setFormError(null);
    scrollTo('pesan');
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label} disalin ke papan klip.`, 'success');
    } catch {
      toast(`Tidak dapat menyalin otomatis. Salin manual: ${text}`, 'info');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    const mosqueName = form.mosqueName.trim();
    const area = form.area.trim();
    const address = form.address.trim();
    const contactName = form.contactName.trim();
    const email = form.contactEmail.trim().toLowerCase();
    const phone = form.contactPhone.trim();
    const notes = form.notes.trim();

    if (mosqueName.length < 3 || mosqueName.length > 160) {
      setFormError('Nama masjid harus 3–160 karakter.');
      return;
    }
    if (area.length < 2 || area.length > 160) {
      setFormError('Area atau kecamatan wajib diisi (2–160 karakter).');
      return;
    }
    if (address.length < 5 || address.length > 300) {
      setFormError('Alamat lengkap wajib diisi (5–300 karakter).');
      return;
    }
    if (contactName.length < 2 || contactName.length > 120) {
      setFormError('Nama narahubung harus 2–120 karakter.');
      return;
    }
    if (!EMAIL_PATTERN.test(email) || email.length > 160) {
      setFormError('Format email narahubung tidak valid.');
      return;
    }
    if (phone.length < 8 || phone.length > 60 || phone.replace(/\D/g, '').length < 8) {
      setFormError('Nomor WhatsApp/telepon minimal 8 digit dan maksimal 60 karakter.');
      return;
    }
    if (notes.length > 1000) {
      setFormError('Catatan maksimal 1000 karakter.');
      return;
    }

    const payload: CreateSubscriptionOrderPayload = {
      mosqueName,
      area,
      address,
      contactName,
      contactEmail: email,
      contactPhone: phone,
      billingCycle: billing,
      notes: notes || null,
      planCode: plan?.code ?? null,
    };

    setSubmitting(true);
    try {
      const created = await api.post<SubscriptionOrderPublic>('/subscription/orders', payload);
      setResult(created);
      setForm(EMPTY_FORM);
      toast(`Permintaan langganan ${created.orderNumber} berhasil dikirim.`, 'success');
      window.setTimeout(() => orderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const startNewOrder = () => {
    setResult(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    window.setTimeout(() => orderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const resultPayment = result?.payment ?? payment;
  const waMessage = result
    ? `Assalamu'alaikum Admin AMANIRA, saya sudah melakukan pembayaran langganan dengan nomor order ${result.orderNumber} untuk ${result.mosqueName}. Mohon dibantu verifikasinya.`
    : '';
  const waConfirmUrl = resultPayment?.contactWhatsAppUrl
    ? `${resultPayment.contactWhatsAppUrl}?text=${encodeURIComponent(waMessage)}`
    : '';
  const mailConfirmUrl =
    result && resultPayment?.contactEmail
      ? `mailto:${resultPayment.contactEmail}?subject=${encodeURIComponent(
          `Konfirmasi Pembayaran ${result.orderNumber}`,
        )}&body=${encodeURIComponent(waMessage)}`
      : '';

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <header className="sticky top-0 z-40 bg-surface-container-lowest/95 backdrop-blur border-b border-outline-variant no-print">
        <div className="max-w-page mx-auto px-gutter-md lg:px-gutter-xl h-[60px] lg:h-[72px] flex items-center justify-between gap-3">
          <Brand />
          <nav aria-label="Navigasi halaman" className="hidden lg:flex items-center gap-1">
            {[
              ['fitur', 'Fitur'],
              ['alur', 'Cara Kerja'],
              ['harga', 'Harga'],
              ['demo', 'Demo'],
              ['direktori', 'Direktori'],
            ].map(([id, label]) => (
              <a
                key={id}
                href={`#${id}`}
                className="px-3.5 py-2 rounded font-label text-label-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={() => scrollTo('pesan')} className="btn-primary !min-h-[40px] !px-4 !py-1.5">
              <Icon name="shopping_cart_checkout" className="text-[18px]" />
              <span className="hidden sm:inline">Pesan Langganan</span>
              <span className="sm:hidden">Pesan</span>
            </button>
            <Link
              to={isSystemAdmin ? '/pengurus' : '/pengurus/login'}
              className="btn-secondary !min-h-[40px] !px-3 !py-1.5"
              aria-label={isSystemAdmin ? 'Buka Panel Admin Sistem' : 'Masuk Admin Sistem'}
              title={isSystemAdmin ? 'Buka Panel Admin Sistem' : 'Masuk Admin Sistem'}
            >
              <Icon name={isSystemAdmin ? 'dashboard' : 'lock'} className="text-[18px]" />
              <span className="hidden xl:inline">{isSystemAdmin ? 'Panel Admin' : 'Admin Sistem'}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-xl flex flex-col gap-gutter-lg lg:gap-gutter-xl">
        {/* ============================================================ Hero */}
        <section
          aria-labelledby="central-hero-title"
          className="bg-primary text-on-primary rounded-lg p-gutter-lg lg:p-gutter-xl border border-primary overflow-hidden"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg lg:gap-gutter-xl items-center">
            <div className="lg:col-span-7 flex flex-col gap-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-on-secondary border border-tertiary/30 w-fit">
                <span className="w-2 h-2 rounded-full bg-tertiary" aria-hidden="true" />
                <span className="font-label text-label-sm">Platform Langganan Portal Transparansi Masjid</span>
              </span>
              <h1 id="central-hero-title" className="font-display text-display-lg-mobile lg:text-display-lg text-on-primary">
                Keuangan masjid yang terbuka, kepercayaan jamaah yang tumbuh.
              </h1>
              <p className="font-body text-body-md lg:text-body-lg text-on-primary/85 max-w-prose">
                AMANIRA menghadirkan portal transparansi resmi untuk masjid Anda. Pengurus mencatat dan menyetujui
                transaksi, jamaah memantau laporan yang telah dipublikasikan — di subdomain masjid Anda sendiri.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => scrollTo('pesan')}
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded bg-tertiary text-on-tertiary font-label text-label-lg transition-colors hover:bg-tertiary/90"
                >
                  <Icon name="shopping_cart_checkout" className="text-[19px]" />
                  Mulai Langganan
                </button>
                <button
                  type="button"
                  onClick={() => scrollTo('demo')}
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded border border-on-primary/30 text-on-primary font-label text-label-lg transition-colors hover:bg-secondary/70"
                >
                  <Icon name="play_circle" className="text-[19px]" />
                  Coba Demo
                </button>
              </div>
              <dl className="grid grid-cols-3 gap-3 pt-2 border-t border-on-primary/15 max-w-lg">
                {[
                  ['Rp50.000', 'per bulan'],
                  ['Rp500.000', 'per tahun'],
                  [`${trialDays} hari`, 'uji coba gratis'],
                ].map(([value, label]) => (
                  <div key={label}>
                    <dt className="font-body text-[11px] text-on-primary/70">{label}</dt>
                    <dd className="font-metric text-title-md text-on-primary mt-0.5">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="lg:col-span-5">
              <div className="relative">
                <div className="rounded-lg bg-surface-container-lowest text-on-surface p-gutter-md lg:p-gutter-lg shadow-lift border border-outline-variant">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-primary-container text-primary shrink-0">
                        <Icon name="mosque" className="text-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-title text-title-sm truncate">Masjid Anda</p>
                        <p className="font-body text-[11px] text-on-surface-variant truncate">
                          nama-masjid.{tenant.rootDomain}
                        </p>
                      </div>
                    </div>
                    <span className="pill bg-success-container text-on-success-container">
                      <Icon name="verified" className="text-[12px]" />
                      Terpublikasi
                    </span>
                  </div>
                  <div className="pt-3">
                    <p className="font-label text-label-sm text-on-surface-variant">Saldo kas · Desember 2026</p>
                    <p className="font-metric text-metric-lg text-on-surface mt-0.5">Rp48.500.000</p>
                    <div className="grid grid-cols-2 gap-2.5 mt-3">
                      <div className="rounded bg-success-container/60 border border-success/15 px-3 py-2">
                        <p className="font-body text-[11px] text-on-success-container/80">Pemasukan</p>
                        <p className="font-metric text-title-sm text-on-success-container mt-0.5">Rp12.800.000</p>
                      </div>
                      <div className="rounded bg-danger-container/70 border border-danger/15 px-3 py-2">
                        <p className="font-body text-[11px] text-on-danger-container/80">Pengeluaran</p>
                        <p className="font-metric text-title-sm text-on-danger-container mt-0.5">Rp5.200.000</p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-col gap-2">
                      {[
                        ['Infak Jumat', 'Rp6.400.000', 'bg-secondary'],
                        ['Infak Harian', 'Rp2.950.000', 'bg-tertiary'],
                        ['Operasional', 'Rp1.850.000', 'bg-outline'],
                      ].map(([label, amount, color]) => (
                        <div key={label} className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${color}`} aria-hidden="true" />
                          <span className="font-body text-body-sm text-on-surface-variant flex-1 truncate">{label}</span>
                          <span className="font-metric text-[12px] text-on-surface">{amount}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="absolute -bottom-4 -left-2 sm:left-4 rounded-md bg-secondary text-on-secondary px-3 py-2 shadow-card border border-tertiary/30 flex items-center gap-2">
                  <Icon name="approval" className="text-[18px] text-tertiary" />
                  <span className="font-label text-label-sm">Bendahara → Ketua DKM</span>
                </div>
                <p className="text-center font-body text-[11px] text-on-primary/60 mt-6">Ilustrasi tampilan portal</p>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================ Features */}
        <section id="fitur" aria-labelledby="features-heading" className="flex flex-col gap-gutter-md scroll-mt-20">
          <div className="max-w-2xl">
            <p className="font-label text-label-md tracking-[0.14em] text-secondary uppercase">Fitur</p>
            <h2 id="features-heading" className="font-headline text-headline-sm lg:text-headline-md text-on-surface mt-0.5">
              Semua yang dibutuhkan pengurus dan jamaah
            </h2>
            <p className="font-body text-body-md text-on-surface-variant mt-1">
              Satu langganan mencakup portal publik, panel pengurus, laporan PDF, dan pendampingan Admin AMANIRA.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-gutter-lg">
            {FEATURES.map((f) => (
              <article
                key={f.title}
                className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-3"
              >
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-primary-container text-primary shrink-0">
                  <Icon name={f.icon} className="text-[23px]" />
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">{f.title}</h3>
                <p className="font-body text-body-sm lg:text-body-md text-on-surface-variant">{f.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ============================================================ How it works */}
        <section id="alur" aria-labelledby="steps-heading" className="scroll-mt-20">
          <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl">
            <div className="max-w-2xl">
              <p className="font-label text-label-md tracking-[0.14em] text-secondary uppercase">Cara Kerja</p>
              <h2 id="steps-heading" className="font-headline text-headline-sm lg:text-headline-md text-on-surface mt-0.5">
                Mulai dalam empat langkah
              </h2>
              <p className="font-body text-body-md text-on-surface-variant mt-1">
                Pembayaran dilakukan melalui transfer bank dan diverifikasi langsung oleh Admin AMANIRA.
              </p>
            </div>
            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-gutter-lg mt-gutter-lg">
              {STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary text-on-primary">
                      <Icon name={step.icon} className="text-[20px]" />
                    </span>
                    <span className="font-metric text-metric-md text-on-surface-variant/50" aria-hidden="true">
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className="font-title text-title-md text-on-surface">{step.title}</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ============================================================ Pricing */}
        <section id="harga" aria-labelledby="pricing-heading" className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start scroll-mt-20">
          <div className="lg:col-span-6 flex flex-col gap-4">
            <div>
              <p className="font-label text-label-md tracking-[0.14em] text-secondary uppercase">Harga</p>
              <h2 id="pricing-heading" className="font-headline text-headline-sm lg:text-headline-md text-on-surface mt-0.5">
                Satu paket sederhana, tanpa biaya tersembunyi
              </h2>
              <p className="font-body text-body-md text-on-surface-variant mt-1 max-w-prose">
                Pilih siklus bulanan atau tahunan. Semua fitur portal publik, panel pengurus, dan laporan PDF sudah
                termasuk dalam paket.
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-md bg-surface-container border border-outline-variant w-fit">
              <button
                type="button"
                onClick={() => setBilling('monthly')}
                aria-pressed={billing === 'monthly'}
                className={`min-h-[38px] px-4 rounded font-label text-label-md transition-colors ${
                  billing === 'monthly' ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Bulanan
              </button>
              <button
                type="button"
                onClick={() => setBilling('yearly')}
                aria-pressed={billing === 'yearly'}
                className={`min-h-[38px] px-4 rounded font-label text-label-md inline-flex items-center gap-1.5 transition-colors ${
                  billing === 'yearly' ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Tahunan
                <span className="pill bg-tertiary-container text-on-tertiary-container">Hemat 2 bulan</span>
              </button>
            </div>

            <div className="rounded-md bg-surface-container-lowest border border-outline-variant p-gutter-md flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <Icon name="account_balance" className="text-[20px] text-secondary" />
                <h3 className="font-title text-title-md text-on-surface">Pembayaran manual yang aman</h3>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                Setelah mengirim formulir, Anda akan menerima nomor order dan instruksi transfer ke rekening resmi
                AMANIRA. Admin AMANIRA memverifikasi pembayaran sebelum mengaktifkan portal masjid.
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Masa tenggang {payment?.graceDays ?? 7} hari diberikan setelah masa langganan berakhir sebelum panel
                pengurus dikunci. Portal publik masjid tetap online.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6">
            {infoLoading && <PricingSkeleton />}
            {!infoLoading && infoError && (
              <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-lg flex flex-col items-center text-center gap-3">
                <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
                  <Icon name="cloud_off" className="text-[26px]" />
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">Gagal memuat paket langganan</h3>
                <p className="font-body text-body-md text-on-surface-variant">{infoError}</p>
                <button type="button" className="btn-secondary" onClick={() => void loadInfo()}>
                  <Icon name="refresh" className="text-[18px]" />
                  Coba Lagi
                </button>
              </div>
            )}
            {!infoLoading && !infoError && (
              <div className="bg-surface-container-lowest border border-secondary/30 rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-4 shadow-card relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-tertiary text-on-tertiary font-label text-label-sm px-3 py-1 rounded-bl-md">
                  {trialDays} hari gratis
                </div>
                <div>
                  <p className="font-label text-label-md tracking-[0.12em] text-secondary uppercase">Paket</p>
                  <h3 className="font-headline text-headline-sm text-on-surface mt-0.5">
                    {plan?.name ?? 'Paket Masjid AMANIRA'}
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant mt-1">
                    {plan?.tagline ?? 'Satu paket lengkap untuk menghadirkan transparansi keuangan masjid.'}
                  </p>
                </div>
                <div className="flex items-end gap-2 flex-wrap">
                  <span className="font-metric text-[2.5rem] leading-none font-bold text-on-surface tabular-nums">
                    {formatRupiah(activePrice)}
                  </span>
                  <span className="font-body text-body-md text-on-surface-variant pb-1">
                    /{billing === 'yearly' ? 'tahun' : 'bulan'}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {billing === 'yearly'
                    ? `Setara ${formatRupiah(Math.round(yearlyPrice / 12))}/bulan${
                        yearlySavings > 0 ? ` · hemat ${formatRupiah(yearlySavings)} per tahun` : ''
                      }.`
                    : 'Berlangganan fleksibel, dapat diperpanjang setiap bulan.'}
                </p>
                <ul className="flex flex-col gap-2 border-t border-outline-variant pt-4">
                  {(plan?.features ?? [
                    'Portal publik transparansi di subdomain resmi masjid',
                    'Panel Bendahara DKM & Ketua DKM dengan alur persetujuan berjenjang',
                    'Laporan bulanan & tahunan siap unduh PDF',
                    'Data setiap masjid terisolasi di subdomainnya sendiri',
                  ]).map((feature) => (
                    <li key={feature} className="flex items-start gap-2 font-body text-body-sm text-on-surface">
                      <Icon name="check_circle" className="text-[17px] text-success shrink-0 mt-0.5" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={() => choosePlan(billing)} className="btn-primary w-full px-5 mt-1">
                  <Icon name="shopping_cart_checkout" className="text-[18px]" />
                  Pesan Paket {billing === 'yearly' ? 'Tahunan' : 'Bulanan'}
                </button>
                <button type="button" onClick={() => scrollTo('demo')} className="btn-secondary w-full">
                  <Icon name="play_circle" className="text-[18px]" />
                  Coba Demo Gratis
                </button>
                <p className="font-body text-[11px] text-on-surface-variant text-center">
                  Aktivasi manual setelah verifikasi pembayaran oleh Admin AMANIRA.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* ============================================================ Demo */}
        <section
          id="demo"
          aria-labelledby="demo-heading"
          className="bg-secondary text-on-secondary rounded-lg p-gutter-lg lg:p-gutter-xl scroll-mt-20"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-center">
            <div className="lg:col-span-7 flex flex-col gap-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary text-on-primary border border-tertiary/30 w-fit">
                <Icon name="visibility" className="text-[14px] text-tertiary" />
                <span className="font-label text-label-sm">Demo Interaktif</span>
              </span>
              <h2 id="demo-heading" className="font-headline text-headline-sm lg:text-headline-md text-on-secondary">
                Lihat sendiri portal dan panel pengurusnya
              </h2>
              <p className="font-body text-body-md text-on-secondary/85 max-w-prose">
                Masuk ke tenant demo <strong>{demo?.mosqueName ?? 'Masjid Al-Amanah'}</strong> berisi data contoh.
                Jelajahi portal publik jamaah, lalu buka panel demo sebagai Bendahara DKM atau Ketua DKM.
              </p>
              <p className="font-body text-body-sm text-on-secondary/70">
                Mode demo bersifat baca-saja — tidak ada data yang dapat diubah.
              </p>
            </div>
            <div className="lg:col-span-5 flex flex-col gap-2.5">
              <a
                href={demoSiteUrl(tenant)}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded bg-surface-container-lowest text-on-surface font-label text-label-lg transition-colors hover:bg-surface-container"
              >
                <Icon name="public" className="text-[19px]" />
                Buka Portal Demo
              </a>
              <a
                href={demoLoginUrl(tenant, 'bendahara')}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded bg-tertiary text-on-tertiary font-label text-label-lg transition-colors hover:bg-tertiary/90"
              >
                <Icon name="payments" className="text-[19px]" />
                Masuk Demo sebagai Bendahara DKM
              </a>
              <a
                href={demoLoginUrl(tenant, 'ketua')}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded border border-on-secondary/30 text-on-secondary font-label text-label-lg transition-colors hover:bg-primary/60"
              >
                <Icon name="verified" className="text-[19px]" />
                Masuk Demo sebagai Ketua DKM
              </a>
            </div>
          </div>
        </section>

        {/* ============================================================ Order form */}
        <section
          id="pesan"
          ref={orderRef}
          aria-labelledby="order-heading"
          className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start scroll-mt-20"
        >
          <div className="lg:col-span-7">
            {result ? (
              <div className="bg-surface-container-lowest border border-success/30 rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-4 animate-fade-in">
                <div className="flex items-start gap-3">
                  <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-success-container text-on-success-container shrink-0">
                    <Icon name="check_circle" className="text-[26px]" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-label text-label-md tracking-[0.12em] text-success uppercase">Permintaan Diterima</p>
                    <h2 className="font-headline text-headline-sm text-on-surface mt-0.5">
                      Terima kasih, permintaan langganan Anda sudah kami catat
                    </h2>
                    <p className="font-body text-body-sm text-on-surface-variant mt-1">
                      Admin AMANIRA akan memverifikasi pembayaran dan menghubungi narahubung melalui WhatsApp atau email.
                    </p>
                  </div>
                </div>

                <dl className="rounded-md bg-surface-container-low border border-outline-variant divide-y divide-outline-variant">
                  {[
                    ['Nomor order', result.orderNumber],
                    ['Masjid', result.mosqueName],
                    ['Paket', `${result.planName} · ${result.billingCycleLabel}`],
                    ['Nominal transfer', formatRupiah(result.amount)],
                    ['Status', 'Baru — menunggu verifikasi'],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                      <dt className="font-label text-label-sm text-on-surface-variant">{label}</dt>
                      <dd
                        className={`font-body text-body-sm text-on-surface text-right ${
                          label === 'Nominal transfer' ? 'font-metric text-title-sm tabular-nums' : ''
                        }`}
                      >
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>

                {resultPayment && (
                  <div className="rounded-md bg-primary-container text-on-primary-container border border-outline-variant p-3.5 flex flex-col gap-2">
                    <p className="font-label text-label-lg">Instruksi pembayaran</p>
                    <p className="font-body text-body-sm">
                      1. Transfer <strong>{formatRupiah(result.amount)}</strong> ke rekening berikut.
                      <br />
                      2. Cantumkan nomor order <strong>{result.orderNumber}</strong> pada berita transfer.
                      <br />
                      3. Konfirmasi pembayaran melalui WhatsApp atau email Admin AMANIRA.
                    </p>
                    <div className="rounded bg-surface-container-lowest border border-outline-variant px-3 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-label text-label-sm text-on-surface-variant">{resultPayment.bankName || 'Bank'}</p>
                        <p className="font-metric text-title-lg text-on-surface tabular-nums break-all">
                          {resultPayment.bankAccountNumber || 'Dikonfirmasi Admin'}
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          a.n. {resultPayment.bankAccountHolder || 'AMANIRA'}
                        </p>
                      </div>
                      {resultPayment.bankAccountNumber && (
                        <button
                          type="button"
                          onClick={() => void copyText(resultPayment.bankAccountNumber, 'Nomor rekening')}
                          className="btn-secondary !min-h-[38px] !px-3 shrink-0"
                        >
                          <Icon name="content_copy" className="text-[16px]" />
                          Salin
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  {waConfirmUrl && (
                    <a href={waConfirmUrl} className="btn-primary flex-1 px-4">
                      <Icon name="chat" className="text-[18px]" />
                      Konfirmasi via WhatsApp
                    </a>
                  )}
                  {mailConfirmUrl && (
                    <a href={mailConfirmUrl} className="btn-secondary flex-1 px-4">
                      <Icon name="mail" className="text-[18px]" />
                      Konfirmasi via Email
                    </a>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Simpan nomor order <strong>{result.orderNumber}</strong> sampai langganan aktif.
                  </p>
                  <button type="button" onClick={startNewOrder} className="font-label text-label-md text-secondary hover:underline w-fit">
                    Buat permintaan baru
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-4">
                <div>
                  <p className="font-label text-label-md tracking-[0.14em] text-secondary uppercase">Formulir Langganan</p>
                  <h2 id="order-heading" className="font-headline text-headline-sm lg:text-headline-md text-on-surface mt-0.5">
                    Daftarkan masjid Anda
                  </h2>
                  <p className="font-body text-body-md text-on-surface-variant mt-1">
                    Isi data berikut. Admin AMANIRA akan menghubungi narahubung untuk verifikasi pembayaran dan
                    aktivasi portal masjid.
                  </p>
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="bg-danger-container text-on-danger-container border border-danger/20 rounded p-3 text-body-sm flex items-start gap-2 animate-fade-in"
                  >
                    <Icon name="error" className="text-[18px] text-danger mt-0.5 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <form className="flex flex-col gap-3.5" onSubmit={handleSubmit} noValidate>
                  <div>
                    <label htmlFor="order-mosque" className="field-label">
                      Nama Masjid
                    </label>
                    <input
                      id="order-mosque"
                      type="text"
                      required
                      maxLength={160}
                      placeholder="Contoh: Masjid Al-Ikhlas"
                      value={form.mosqueName}
                      onChange={(e) => setForm((prev) => ({ ...prev, mosqueName: e.target.value }))}
                      disabled={submitting}
                      className="field-input"
                    />
                  </div>

                  <div>
                    <label htmlFor="order-area" className="field-label">
                      Area / Kecamatan
                    </label>
                    <input
                      id="order-area"
                      type="text"
                      required
                      maxLength={160}
                      placeholder="Contoh: Tebet, Jakarta Selatan"
                      value={form.area}
                      onChange={(e) => setForm((prev) => ({ ...prev, area: e.target.value }))}
                      disabled={submitting}
                      className="field-input"
                    />
                  </div>

                  <div>
                    <label htmlFor="order-address" className="field-label">
                      Alamat Lengkap
                    </label>
                    <textarea
                      id="order-address"
                      required
                      rows={2}
                      maxLength={300}
                      placeholder="Nama jalan, nomor, kelurahan, kota"
                      value={form.address}
                      onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                      disabled={submitting}
                      className="field-input resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="order-contact" className="field-label">
                        Nama Narahubung
                      </label>
                      <input
                        id="order-contact"
                        type="text"
                        required
                        maxLength={120}
                        placeholder="Nama pengurus / sekretariat"
                        value={form.contactName}
                        onChange={(e) => setForm((prev) => ({ ...prev, contactName: e.target.value }))}
                        disabled={submitting}
                        className="field-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="order-phone" className="field-label">
                        Nomor WhatsApp
                      </label>
                      <input
                        id="order-phone"
                        type="tel"
                        inputMode="tel"
                        required
                        maxLength={60}
                        placeholder="08xxxxxxxxxx"
                        value={form.contactPhone}
                        onChange={(e) => setForm((prev) => ({ ...prev, contactPhone: e.target.value }))}
                        disabled={submitting}
                        className="field-input"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="order-email" className="field-label">
                      Email Narahubung
                    </label>
                    <input
                      id="order-email"
                      type="email"
                      inputMode="email"
                      required
                      maxLength={160}
                      placeholder="nama@email.id"
                      value={form.contactEmail}
                      onChange={(e) => setForm((prev) => ({ ...prev, contactEmail: e.target.value }))}
                      disabled={submitting}
                      className="field-input"
                    />
                  </div>

                  <fieldset>
                    <legend className="field-label">Pilih Paket Langganan</legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label="Pilih paket langganan">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={billing === 'monthly'}
                        onClick={() => setBilling('monthly')}
                        disabled={submitting}
                        className={`text-left rounded-md border p-3.5 transition-colors ${
                          billing === 'monthly'
                            ? 'border-secondary bg-primary-container'
                            : 'border-outline-variant bg-surface-container-low hover:border-secondary/50'
                        }`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-label text-label-lg text-on-surface">Bulanan</span>
                          <Icon
                            name={billing === 'monthly' ? 'radio_button_checked' : 'radio_button_unchecked'}
                            className="text-[18px] text-secondary"
                          />
                        </span>
                        <span className="font-metric text-title-lg text-on-surface block mt-1 tabular-nums">
                          {formatRupiah(monthlyPrice)}
                          <span className="font-body text-body-sm text-on-surface-variant"> /bulan</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={billing === 'yearly'}
                        onClick={() => setBilling('yearly')}
                        disabled={submitting}
                        className={`text-left rounded-md border p-3.5 transition-colors ${
                          billing === 'yearly'
                            ? 'border-secondary bg-primary-container'
                            : 'border-outline-variant bg-surface-container-low hover:border-secondary/50'
                        }`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-label text-label-lg text-on-surface">Tahunan</span>
                          <Icon
                            name={billing === 'yearly' ? 'radio_button_checked' : 'radio_button_unchecked'}
                            className="text-[18px] text-secondary"
                          />
                        </span>
                        <span className="font-metric text-title-lg text-on-surface block mt-1 tabular-nums">
                          {formatRupiah(yearlyPrice)}
                          <span className="font-body text-body-sm text-on-surface-variant"> /tahun</span>
                        </span>
                        {yearlySavings > 0 && (
                          <span className="font-body text-[11px] text-on-tertiary-container block mt-0.5">
                            Hemat {formatRupiah(yearlySavings)} per tahun
                          </span>
                        )}
                      </button>
                    </div>
                  </fieldset>

                  <div>
                    <label htmlFor="order-notes" className="field-label">
                      Catatan <span className="font-normal">(opsional)</span>
                    </label>
                    <textarea
                      id="order-notes"
                      rows={2}
                      maxLength={1000}
                      placeholder="Contoh: mohon dihubungi pada sore hari"
                      value={form.notes}
                      onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                      disabled={submitting}
                      className="field-input resize-none"
                    />
                  </div>

                  <button type="submit" className="btn-primary w-full px-5 mt-1" disabled={submitting || !plan}>
                    {submitting ? (
                      <>
                        <span
                          className="inline-block w-4 h-4 rounded-full border-2 border-on-primary/30 border-t-on-primary animate-spin"
                          aria-hidden="true"
                        />
                        Mengirim permintaan…
                      </>
                    ) : (
                      <>
                        <Icon name="send" className="text-[18px]" />
                        Kirim Permintaan Langganan
                      </>
                    )}
                  </button>
                  {!plan && !infoLoading && (
                    <p className="font-body text-body-sm text-on-surface-variant text-center">
                      Paket langganan belum dapat dimuat. Muat ulang halaman atau hubungi Admin AMANIRA.
                    </p>
                  )}
                  <p className="font-body text-[11px] text-on-surface-variant">
                    Dengan mengirim formulir, Anda setuju dihubungi Admin AMANIRA melalui WhatsApp atau email untuk
                    proses verifikasi dan aktivasi.
                  </p>
                </form>
              </div>
            )}
          </div>

          <aside className="lg:col-span-5 flex flex-col gap-3 lg:sticky lg:top-24">
            <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-primary-container text-primary shrink-0">
                  <Icon name="account_balance" className="text-[21px]" />
                </span>
                <div>
                  <h3 className="font-title text-title-md text-on-surface">Rekening Pembayaran</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">Transfer manual, verifikasi Admin</p>
                </div>
              </div>
              {payment && (payment.bankName || payment.bankAccountNumber) ? (
                <>
                  <div className="rounded-md bg-surface-container-low border border-outline-variant px-3.5 py-3">
                    <p className="font-label text-label-sm text-on-surface-variant">{payment.bankName || 'Bank'}</p>
                    <p className="font-metric text-title-lg text-on-surface tabular-nums break-all mt-0.5">
                      {payment.bankAccountNumber || 'Dikonfirmasi Admin'}
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                      a.n. {payment.bankAccountHolder || 'AMANIRA'}
                    </p>
                  </div>
                  {payment.bankAccountNumber && (
                    <button
                      type="button"
                      onClick={() => void copyText(payment.bankAccountNumber, 'Nomor rekening')}
                      className="btn-secondary w-full !min-h-[40px]"
                    >
                      <Icon name="content_copy" className="text-[17px]" />
                      Salin Nomor Rekening
                    </button>
                  )}
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Nominal transfer mengikuti paket yang dipilih: <strong>{formatRupiah(activePrice)}</strong>.
                    Cantumkan nomor order pada berita transfer.
                  </p>
                  <div className="flex flex-col gap-2 pt-1">
                    {payment.contactWhatsAppUrl && (
                      <a
                        href={payment.contactWhatsAppUrl}
                        className="inline-flex items-center gap-2 font-label text-label-md text-secondary hover:underline w-fit"
                      >
                        <Icon name="chat" className="text-[17px]" />
                        WhatsApp Admin AMANIRA
                      </a>
                    )}
                    {payment.contactEmail && (
                      <a
                        href={`mailto:${payment.contactEmail}`}
                        className="inline-flex items-center gap-2 font-label text-label-md text-secondary hover:underline w-fit break-all"
                      >
                        <Icon name="mail" className="text-[17px]" />
                        {payment.contactEmail}
                      </a>
                    )}
                  </div>
                </>
              ) : (
                <p className="font-body text-body-sm text-on-surface-variant">
                  Informasi rekening akan dikonfirmasi Admin AMANIRA setelah formulir dikirim.
                </p>
              )}
            </div>

            <div className="bg-primary-container text-on-primary-container border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Icon name="info" className="text-[20px] text-primary shrink-0" />
                <h3 className="font-title text-title-md">Yang perlu disiapkan</h3>
              </div>
              <ul className="flex flex-col gap-1.5 font-body text-body-sm">
                {[
                  'Nama dan alamat lengkap masjid',
                  'Nama Bendahara DKM dan Ketua DKM yang akan menjadi pengurus portal',
                  'Kontak narahubung yang aktif (WhatsApp/email)',
                  'Bukti transfer setelah pembayaran',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <Icon name="check" className="text-[15px] text-primary shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </section>

        {/* ============================================================ Directory */}
        <section id="direktori" aria-labelledby="directory-heading" className="flex flex-col gap-gutter-md scroll-mt-20">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
            <div>
              <p className="font-label text-label-md tracking-[0.14em] text-secondary uppercase">Portal Masjid</p>
              <h2 id="directory-heading" className="font-headline text-headline-sm lg:text-headline-md text-on-surface mt-0.5">
                Direktori Portal Masjid
              </h2>
              <p className="font-body text-body-md text-on-surface-variant mt-1 max-w-prose">
                Masjid yang telah bergabung dengan AMANIRA. Pilih masjid untuk membuka ringkasan keuangan, riwayat
                transaksi, dan laporan yang telah dipublikasikan pengurus.
              </p>
            </div>
            {!loading && !error && (
              <span className="pill bg-primary-container text-on-primary-container w-fit shrink-0">
                <Icon name="mosque" className="text-[15px]" />
                {directory.length} masjid terdaftar
              </span>
            )}
          </div>

          {showDirectorySkeleton && <DirectorySkeleton />}

          {!showDirectorySkeleton && error && mosques.length === 0 && (
            <div className="card p-gutter-lg text-center flex flex-col items-center gap-3">
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-danger-container text-on-danger-container">
                <Icon name="cloud_off" className="text-[26px]" />
              </span>
              <h3 className="font-headline text-title-lg text-on-surface">Gagal memuat direktori masjid</h3>
              <p className="font-body text-body-md text-on-surface-variant">{error}</p>
              <button type="button" className="btn-primary" onClick={reload}>
                <Icon name="refresh" className="text-[18px]" />
                Coba Lagi
              </button>
            </div>
          )}

          {!showDirectorySkeleton && !error && directory.length === 0 && (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-10 text-center flex flex-col items-center gap-3">
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-container text-on-surface-variant">
                <Icon name="mosque" className="text-[24px]" />
              </span>
              <h3 className="font-headline text-title-lg text-on-surface">Belum ada masjid terdaftar</h3>
              <p className="font-body text-body-md text-on-surface-variant max-w-md">
                Jadilah masjid pertama yang menghadirkan transparansi keuangan melalui AMANIRA.
              </p>
              <button type="button" className="btn-primary mt-1" onClick={() => scrollTo('pesan')}>
                <Icon name="shopping_cart_checkout" className="text-[18px]" />
                Daftarkan Masjid
              </button>
            </div>
          )}

          {!showDirectorySkeleton && directory.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-gutter-lg items-stretch">
              {directory.map((m) => {
                const url = tenantSiteUrl(tenant, m.slug);
                const host = `${m.slug}.${tenant.rootDomain}`;
                return (
                  <article
                    key={m.slug}
                    className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-4 hover:border-secondary/40 hover:shadow-card transition-all"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-primary-container text-primary shrink-0">
                        <Icon name="mosque" className="text-[24px]" />
                      </span>
                      <span className="pill bg-surface-container text-on-surface-variant">Portal Masjid</span>
                    </div>
                    <div>
                      <h3 className="font-headline text-title-lg text-on-surface">{m.name}</h3>
                      <p className="flex items-start gap-1.5 font-body text-body-sm text-on-surface-variant mt-1">
                        <Icon name="location_on" className="text-[16px] text-secondary mt-0.5 shrink-0" />
                        <span>{m.area}</span>
                      </p>
                    </div>
                    <div className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 flex items-center gap-2 min-w-0">
                      <Icon name="language" className="text-[16px] text-on-surface-variant shrink-0" />
                      <code className="font-body text-body-sm text-on-surface-variant truncate">{host}</code>
                    </div>
                    <a href={url} className="btn-primary w-full mt-auto">
                      Buka Portal Masjid
                      <Icon name="open_in_new" className="text-[18px]" />
                    </a>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* ============================================================ Admin hint */}
        <section
          aria-label="Informasi Akses Pengurus"
          className="bg-primary-container border border-outline-variant rounded-md px-4 py-3.5 lg:px-5 flex items-start gap-3 text-on-primary-container"
        >
          <Icon name="info" className="text-[20px] text-primary shrink-0 mt-0.5" />
          <p className="font-body text-body-sm lg:text-body-md">
            <strong>Pengurus masjid</strong> (Bendahara DKM &amp; Ketua DKM) masuk melalui alamat{' '}
            <code className="font-metric text-[13px] break-all">
              &lt;nama-masjid&gt;.{tenant.rootDomain}/pengurus/login
            </code>{' '}
            sesuai masjidnya. <strong>Admin Sistem</strong> mengelola direktori masjid, akun pengurus, dan order
            langganan melalui panel di portal utama ini.
          </p>
        </section>
      </main>

      <footer className="bg-surface-container-lowest border-t border-outline-variant no-print">
        <div className="max-w-page mx-auto px-gutter-md lg:px-gutter-xl py-gutter-md lg:py-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <LogoMark size="sm" />
              <div>
                <p className="font-headline text-title-sm font-bold tracking-[0.06em] text-on-surface">AMANIRA</p>
                <p className="font-body text-body-sm text-on-surface-variant">Mengelola Amanah, Menjaga Kepercayaan.</p>
              </div>
            </div>
            <nav aria-label="Navigasi footer" className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <a href="#fitur" className="font-label text-label-md text-on-surface-variant hover:text-on-surface">
                Fitur
              </a>
              <a href="#harga" className="font-label text-label-md text-on-surface-variant hover:text-on-surface">
                Harga
              </a>
              <a href="#demo" className="font-label text-label-md text-on-surface-variant hover:text-on-surface">
                Demo
              </a>
              <a href="#pesan" className="font-label text-label-md text-on-surface-variant hover:text-on-surface">
                Pesan
              </a>
              <Link
                to="/pengurus/login"
                className="font-label text-label-md text-on-surface-variant hover:text-on-surface"
              >
                Masuk Admin
              </Link>
            </nav>
          </div>
          <div className="border-t border-outline-variant pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
            <p className="font-body text-body-sm text-on-surface-variant">
              © {new Date().getFullYear()} AMANIRA · Platform Langganan Portal Transparansi Masjid
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">
              {payment?.contactEmail ? (
                <a href={`mailto:${payment.contactEmail}`} className="hover:underline">
                  {payment.contactEmail}
                </a>
              ) : (
                'Dikelola oleh Admin AMANIRA'
              )}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
