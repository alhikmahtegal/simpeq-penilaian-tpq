import React, { useEffect } from 'react';
import type { SantriRecord } from '../types/simpeq';
import { isPerhatianKhusus } from '../utils/format';
import { IconClose } from './Icons';

export const PageSkeleton: React.FC = () => (
  <>
    <div className="page-head">
      <div>
        <div className="skel-line" style={{ height: 24, width: 240, marginBottom: 8 }} />
        <div className="skel-line" style={{ height: 14, width: 320 }} />
      </div>
    </div>
    <div className="stats-grid">
      {[0, 1, 2].map((i) => (
        <div className="stat-card" key={i}>
          <div className="skel-line" style={{ height: 14, width: '55%' }} />
          <div className="skel-line" style={{ height: 30, width: '40%', marginTop: 14 }} />
          <div className="skel-line" style={{ height: 12, width: '70%', marginTop: 10 }} />
        </div>
      ))}
    </div>
    <div className="panel">
      <div className="panel-header">
        <div className="skel-line" style={{ height: 18, width: 220 }} />
      </div>
      <div className="panel-body">
        <div className="skel-line" style={{ height: 160, width: '100%' }} />
      </div>
    </div>
  </>
);

export const SantriBadges: React.FC<{ santri: SantriRecord }> = ({ santri }) => {
  const perhatianNilai = isPerhatianKhusus(santri);
  return (
    <>
      {santri.MELEBIHI_TARGET || santri.STATUS_TARGET === 'Melebihi Target' ? (
        <span className="badge badge-danger">Melebihi Target</span>
      ) : santri.PERHATIAN_TARGET || santri.STATUS_TARGET === 'Perhatian' ? (
        <span className="badge badge-warning">Mendekati Target</span>
      ) : (
        <span className="badge badge-success">Normal</span>
      )}
      {perhatianNilai && <span className="badge badge-danger">Perhatian Khusus</span>}
    </>
  );
};

export const TindakanKSBadge: React.FC<{ santri: SantriRecord }> = ({ santri }) => {
  if (santri.STATUS_KENAIKAN === 'Siap Dipindahkan') {
    return <span className="badge badge-info">Siap Dipindahkan</span>;
  }
  if (santri.STATUS_REVIEW === 'Menunggu Review KS') {
    return <span className="badge badge-warning">Menunggu Review KS</span>;
  }
  if (santri.STATUS_REVIEW === 'Sudah Direview KS') {
    return <span className="badge badge-success">Sudah Direview KS</span>;
  }
  return <span className="badge badge-muted">Belum ada tindakan</span>;
};

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export const AppModal: React.FC<ModalProps> = ({ open, title, onClose, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="modal-backdrop"
      style={{ display: 'flex' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="simpeqModalTitle">
        <div className="modal-header">
          <h3 id="simpeqModalTitle">{title}</h3>
          <button type="button" className="close-btn" onClick={onClose} aria-label="Tutup Modal">
            <IconClose />
          </button>
        </div>
        <div className="modal-body-pad">{children}</div>
      </div>
    </div>
  );
};

export interface DialogState {
  open: boolean;
  title: string;
  message: string;
  isConfirm: boolean;
  resolve?: (val: boolean) => void;
}

export const SystemDialog: React.FC<{
  state: DialogState;
  onClose: (result: boolean) => void;
}> = ({ state, onClose }) => {
  useEffect(() => {
    if (!state.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose(false);
      else if (e.key === 'Enter') onClose(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [state.open, onClose]);

  if (!state.open) return null;
  return (
    <div
      className="dialog-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget && !state.isConfirm) onClose(false);
      }}
    >
      <div className="dialog-box" role="alertdialog" aria-modal="true" aria-labelledby="simpeqDlgTitle">
        <div className="dialog-title" id="simpeqDlgTitle">
          {state.title}
        </div>
        <div className="dialog-msg">{state.message}</div>
        <div className="dialog-actions">
          {state.isConfirm && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onClose(false)}>
              Batal
            </button>
          )}
          <button type="button" className="btn btn-primary btn-sm" autoFocus onClick={() => onClose(true)}>
            {state.isConfirm ? 'Lanjutkan' : 'Tutup'}
          </button>
        </div>
      </div>
    </div>
  );
};
