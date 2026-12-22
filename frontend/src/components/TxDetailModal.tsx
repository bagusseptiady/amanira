import { Link } from 'react-router-dom';
import type { PublicTransaction } from '../api/types';
import { formatDateLong, formatSigned } from '../lib/format';
import { Icon } from './Icon';
import { Modal } from './Modal';

interface TxDetailModalProps {
  tx: PublicTransaction | null;
  onClose: () => void;
}

export function TxDetailModal({ tx, onClose }: TxDetailModalProps) {
  if (!tx) return null;
  const isIncome = tx.type === 'Pemasukan';

  return (
    <Modal open={!!tx} onClose={onClose} labelledBy="tx-modal-title" panelClassName="sm:max-w-lg">
      <div className="p-gutter-md sm:p-gutter-lg flex flex-col gap-4">
        <header className="flex items-start justify-between gap-4 border-b border-outline-variant pb-3">
          <div>
            <h2 id="tx-modal-title" className="font-headline text-title-lg text-on-surface">
              Detail Transaksi Publik
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Ref: {tx.reference}
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup detail transaksi"
            onClick={onClose}
            className="p-1.5 -m-1.5 rounded text-on-surface-variant hover:bg-surface-container transition-colors"
          >
            <Icon name="close" className="text-[22px]" />
          </button>
        </header>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-title text-title-md text-on-surface">{tx.description}</p>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              {formatDateLong(tx.txDate)} · {tx.category}
            </p>
          </div>
          <span
            className={`font-metric text-title-lg tabular-nums whitespace-nowrap ${
              isIncome ? 'text-on-success-container' : 'text-on-danger-container'
            }`}
          >
            {formatSigned(tx.amount)}
          </span>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="rounded-md bg-surface-container-low border border-outline-variant px-3.5 py-2.5">
            <dt className="font-label text-label-sm text-on-surface-variant">Tanggal Transaksi</dt>
            <dd className="font-body text-body-md text-on-surface mt-1">{formatDateLong(tx.txDate)}</dd>
          </div>
          <div className="rounded-md bg-surface-container-low border border-outline-variant px-3.5 py-2.5">
            <dt className="font-label text-label-sm text-on-surface-variant">Kategori</dt>
            <dd className="font-body text-body-md text-on-surface mt-1">{tx.category}</dd>
          </div>
          <div className="rounded-md bg-surface-container-low border border-outline-variant px-3.5 py-2.5">
            <dt className="font-label text-label-sm text-on-surface-variant">Jenis Transaksi</dt>
            <dd className="mt-1">
              <span
                className={`pill ${
                  isIncome
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-danger-container text-on-danger-container'
                }`}
              >
                <Icon name={isIncome ? 'arrow_downward' : 'arrow_upward'} className="text-[14px]" />
                {tx.type}
              </span>
            </dd>
          </div>
          <div className="rounded-md bg-surface-container-low border border-outline-variant px-3.5 py-2.5">
            <dt className="font-label text-label-sm text-on-surface-variant">Nomor Referensi</dt>
            <dd className="font-body text-body-md text-on-surface mt-1 break-all">{tx.reference}</dd>
          </div>
        </dl>

        {tx.publicNote && (
          <div className="rounded-md bg-primary-container/60 border border-secondary/10 px-4 py-3">
            <p className="font-label text-label-md text-on-secondary-container">Catatan Publik</p>
            <p className="font-body text-body-md text-on-surface mt-1">{tx.publicNote}</p>
          </div>
        )}

        <p className="flex items-start gap-1.5 font-body text-body-sm text-on-surface-variant">
          <Icon name="lock" className="text-[16px] mt-px shrink-0" />
          Data pribadi donatur, nomor rekening, dan catatan internal tidak dipublikasikan.
        </p>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button type="button" className="btn-secondary w-full sm:w-auto" onClick={onClose}>
            Tutup
          </button>
          <Link
            to={`/transaksi/${tx.reference}`}
            className="btn-primary w-full sm:w-auto"
            onClick={onClose}
          >
            Buka Halaman Detail
            <Icon name="arrow_forward" className="text-[18px]" />
          </Link>
        </div>
      </div>
    </Modal>
  );
}
