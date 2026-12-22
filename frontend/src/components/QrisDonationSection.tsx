import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api/client';
import type { PublicQris, QrisDonationReceipt } from '../api/types';
import { digitsOnly, formatDateTimeWib, formatRupiah, groupDigits } from '../lib/format';
import { Icon } from './Icon';

type Purpose = 'Sedekah' | 'Infak';

const QUICK_AMOUNTS = [20_000, 50_000, 100_000, 200_000];

/**
 * Bagian QRIS sedekah/infak di portal publik. Jamaah memindai QRIS lalu mengonfirmasi
 * pembayaran; konfirmasi masuk sebagai donasi pending untuk diverifikasi Bendahara DKM,
 * lalu transaksi pemasukannya disetujui & dipublikasikan oleh Ketua DKM.
 */
export function QrisDonationSection({
  slug,
  mosqueName,
  qris,
}: {
  slug: string;
  mosqueName: string;
  qris: PublicQris;
}) {
  const [purpose, setPurpose] = useState<Purpose>('Sedekah');
  const [amountDigits, setAmountDigits] = useState('');
  const [donorName, setDonorName] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<QrisDonationReceipt | null>(null);

  const resetForm = () => {
    setReceipt(null);
    setError(null);
    setAmountDigits('');
    setDonorName('');
    setNote('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const amount = Number(amountDigits);
    if (!amountDigits || Number.isNaN(amount) || amount < 1_000) {
      setError('Nominal donasi minimal Rp1.000.');
      return;
    }
    if (amount > 100_000_000) {
      setError('Nominal donasi maksimal Rp100.000.000.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post<QrisDonationReceipt>(`/mosques/${slug}/qris-donations`, {
        amount,
        purpose,
        donorName: donorName.trim() || null,
        note: note.trim() || null,
      });
      setReceipt(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="qris-donation-title"
      className="no-print bg-primary text-on-primary rounded-lg p-gutter-md lg:p-gutter-lg"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md lg:gap-gutter-lg items-start">
        <div className="lg:col-span-5 flex flex-col gap-3">
          <span className="pill bg-tertiary text-on-tertiary w-fit">
            <Icon name="qr_code_2" className="text-[14px]" />
            QRIS Resmi
          </span>
          <div>
            <h2 id="qris-donation-title" className="font-headline text-title-lg lg:text-headline-sm text-on-primary">
              Sedekah &amp; Infak via QRIS
            </h2>
            <p className="font-body text-body-sm lg:text-body-md text-on-primary/85 mt-1">
              Pindai kode QRIS {mosqueName} dengan aplikasi e-wallet atau m-banking yang mendukung QRIS,
              lalu konfirmasi pembayaran Anda agar tercatat oleh pengurus.
            </p>
          </div>
          <div className="bg-white rounded-md p-3 w-full max-w-[236px] mx-auto lg:mx-0">
            <img
              src={qris.imageUrl}
              alt={`Kode QRIS ${qris.merchantName}`}
              className="w-full aspect-square object-contain rounded"
            />
          </div>
          <p className="font-label text-label-md text-on-primary/85 text-center lg:text-left">
            {qris.merchantName}
          </p>
        </div>

        <div className="lg:col-span-7 bg-surface-container-lowest text-on-surface rounded-md p-gutter-md lg:p-gutter-lg">
          {qris.isDemo && !receipt ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-tertiary-container text-on-tertiary-container shrink-0">
                  <Icon name="info" className="text-[22px]" />
                </span>
                <div>
                  <h3 className="font-title text-title-md text-on-surface">Contoh tampilan QRIS</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Portal demo hanya memperlihatkan tata letak QRIS sedekah/infak.
                  </p>
                </div>
              </div>
              <p className="font-body text-body-md text-on-surface-variant">
                Pada portal masjid sesungguhnya, jamaah dapat memindai QRIS lalu mengisi konfirmasi
                pembayaran. Konfirmasi tersebut diverifikasi oleh Bendahara DKM, lalu transaksi
                pemasukannya disetujui dan dipublikasikan oleh Ketua DKM sebelum tampil di laporan
                publik. Portal demo tidak menerima donasi.
              </p>
            </div>
          ) : receipt ? (
            <div className="flex flex-col gap-4" role="status" aria-live="polite">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-success-container text-on-success-container shrink-0">
                  <Icon name="check_circle" className="text-[24px]" />
                </span>
                <div>
                  <h3 className="font-title text-title-md text-on-surface">Konfirmasi Donasi Diterima</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Tercatat pada {formatDateTimeWib(receipt.createdAt)}
                  </p>
                </div>
              </div>
              <p className="font-body text-body-md text-on-surface-variant">{receipt.message}</p>
              <dl className="grid grid-cols-2 gap-3 rounded-md bg-surface-container-low border border-outline-variant p-3.5">
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Referensi Konfirmasi</dt>
                  <dd className="font-metric text-title-sm text-on-surface break-all">{receipt.reference}</dd>
                </div>
                {receipt.transactionReference ? (
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-variant">Referensi Transaksi</dt>
                    <dd className="font-metric text-title-sm text-on-surface break-all">{receipt.transactionReference}</dd>
                  </div>
                ) : (
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-variant">Referensi Transaksi</dt>
                    <dd className="font-body text-body-sm text-on-surface-variant mt-0.5">
                      Dibuat setelah verifikasi Bendahara DKM
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Tujuan</dt>
                  <dd className="font-title text-title-sm text-on-surface">{receipt.purpose}</dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Nominal</dt>
                  <dd className="font-metric text-title-sm text-on-surface">{formatRupiah(receipt.amount)}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-label text-label-sm text-on-surface-variant">Status</dt>
                  <dd className="mt-1">
                    <span className="pill bg-tertiary-container text-on-tertiary-container">
                      <Icon name="hourglass_top" className="text-[13px]" />
                      Menunggu verifikasi Bendahara DKM
                    </span>
                  </dd>
                </div>
              </dl>
              <button type="button" className="btn-secondary w-full" onClick={resetForm}>
                <Icon name="add" className="text-[18px]" />
                Catat Donasi Lain
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5" noValidate>
              <div>
                <h3 className="font-title text-title-md text-on-surface">Konfirmasi Pembayaran QRIS</h3>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  Sudah membayar? Isi formulir ini agar donasi tercatat dan menunggu verifikasi Bendahara DKM.
                </p>
              </div>

              <div>
                <span className="field-label">Tujuan Donasi</span>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tujuan donasi">
                  {(['Sedekah', 'Infak'] as Purpose[]).map((p) => {
                    const active = purpose === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPurpose(p)}
                        className={`min-h-[44px] px-3 py-2 rounded-input border font-label text-label-lg inline-flex items-center justify-center gap-1.5 transition-colors ${
                          active
                            ? 'bg-primary-container border-secondary text-on-primary-container'
                            : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-surface-container'
                        }`}
                      >
                        <Icon name={p === 'Sedekah' ? 'favorite' : 'volunteer_activism'} className="text-[18px]" />
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="qris-amount" className="field-label">
                  Nominal Dibayar
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-label text-label-lg text-on-surface-variant">
                    Rp
                  </span>
                  <input
                    id="qris-amount"
                    name="amount"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="0"
                    value={groupDigits(amountDigits)}
                    onChange={(e) => setAmountDigits(digitsOnly(e.target.value).slice(0, 11))}
                    className="field-input !pl-10 font-metric tabular-nums"
                  />
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                  {QUICK_AMOUNTS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmountDigits(String(val))}
                      className={`min-h-[36px] px-3 py-1 rounded-full border font-label text-label-md transition-colors ${
                        amountDigits === String(val)
                          ? 'bg-primary-container border-secondary text-on-primary-container'
                          : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-surface-container'
                      }`}
                    >
                      {formatRupiah(val)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="qris-donor" className="field-label">
                    Nama Donatur <span className="font-normal text-on-surface-variant/80">(opsional)</span>
                  </label>
                  <input
                    id="qris-donor"
                    name="donorName"
                    type="text"
                    maxLength={120}
                    placeholder="Hamba Allah"
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                    className="field-input"
                  />
                </div>
                <div>
                  <label htmlFor="qris-note" className="field-label">
                    Catatan <span className="font-normal text-on-surface-variant/80">(opsional)</span>
                  </label>
                  <input
                    id="qris-note"
                    name="note"
                    type="text"
                    maxLength={500}
                    placeholder="Mis. untuk santunan Jumat"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="field-input"
                  />
                </div>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant -mt-1.5">
                Nama dan catatan donatur hanya terlihat oleh pengurus untuk verifikasi, tidak pernah ditampilkan di
                portal publik.
              </p>

              {error && (
                <p role="alert" className="font-body text-body-sm text-on-danger-container bg-danger-container rounded px-3 py-2">
                  {error}
                </p>
              )}

              <button type="submit" className="btn-primary w-full" disabled={submitting}>
                {submitting ? (
                  <>
                    <span className="inline-block w-4 h-4 rounded-full border-2 border-on-primary/30 border-t-on-primary animate-spin" aria-hidden="true" />
                    Mengirim konfirmasi…
                  </>
                ) : (
                  <>
                    <Icon name="check_circle" className="text-[18px]" />
                    Saya Sudah Membayar
                  </>
                )}
              </button>

              <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-body text-body-sm text-on-surface-variant">
                <li className="flex items-start gap-1.5">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-surface-container text-on-surface font-label text-label-sm shrink-0">1</span>
                  Pindai QRIS &amp; bayar sesuai nominal
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-surface-container text-on-surface font-label text-label-sm shrink-0">2</span>
                  Kirim konfirmasi di formulir ini
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-surface-container text-on-surface font-label text-label-sm shrink-0">3</span>
                  Bendahara verifikasi, Ketua DKM setujui &amp; publikasikan
                </li>
              </ol>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
