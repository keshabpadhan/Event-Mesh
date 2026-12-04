import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, RefreshCw, X } from 'lucide-react';
import styles from './ProofUploadModal.module.css';

export interface CompressedProofPayload {
  imageData: string;
  mimeType: string;
  sizeBytes: number;
  note: string;
}

interface ProofUploadModalProps {
  task: {
    id: string;
    title: string;
    zoneName?: string | null;
    rejectionReason?: string | null;
  } | null;
  submitting: boolean;
  errorMsg: string | null;
  onClose: () => void;
  onSubmit: (payload: CompressedProofPayload) => Promise<void>;
}

async function compressImageFile(file: File): Promise<{
  dataUrl: string;
  sizeBytes: number;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to decode selected image.'));
      el.src = objectUrl;
    });

    const maxWidth = 1280;
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    const base64Part = dataUrl.split(',')[1] ?? '';
    const sizeBytes = Math.ceil((base64Part.length * 3) / 4);
    return { dataUrl, sizeBytes };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ProofUploadModal({
  task,
  submitting,
  errorMsg,
  onClose,
  onSubmit,
}: ProofUploadModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sizeBytes, setSizeBytes] = useState<number>(0);
  const [note, setNote] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);

  useEffect(() => {
    setPreviewUrl(null);
    setSizeBytes(0);
    setNote('');
    setLocalError(null);
  }, [task?.id]);

  if (!task) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setLocalError(null);
    setCompressing(true);
    try {
      const compressed = await compressImageFile(file);
      if (compressed.sizeBytes > 500 * 1024) {
        setLocalError('Compressed image exceeds 500 KB limit. Please capture a closer photo.');
        return;
      }
      setPreviewUrl(compressed.dataUrl);
      setSizeBytes(compressed.sizeBytes);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to process photo.');
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!previewUrl || submitting) return;
    await onSubmit({
      imageData: previewUrl,
      mimeType: 'image/jpeg',
      sizeBytes,
      note: note.trim(),
    });
  };

  const displayError = localError || errorMsg;

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Upload completion proof"
      onClick={onClose}
    >
      <form
        className={styles.sheet}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className={styles.header}>
          <div>
            <h2 className={styles.title}>Upload Proof to Complete</h2>
            <p className={styles.sub}>
              {task.title}
              {task.zoneName ? ` · ${task.zoneName}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close proof upload modal"
            className={styles.closeBtn}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {task.rejectionReason && (
          <div className={styles.errorBox} role="status">
            Rejected by Zone Lead: {task.rejectionReason}
          </div>
        )}

        {previewUrl ? (
          <div className={styles.previewWrap}>
            <img src={previewUrl} alt="Compressed proof preview" className={styles.previewImg} />
            <div className={styles.previewMeta}>
              <span className="tabular-nums">
                JPEG · {Math.max(1, Math.round(sizeBytes / 1024))} KB
              </span>
              <label style={{ cursor: 'pointer', color: 'var(--accent-primary)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <RefreshCw size={12} aria-hidden="true" />
                <span>Retake</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handleFileChange(e)}
                  style={{ display: 'none' }}
                />
              </label>
            </div>
          </div>
        ) : (
          <label className={styles.dropzone}>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleFileChange(e)}
              className={styles.hiddenInput}
              aria-label="Capture or select proof photo"
            />
            <Camera size={24} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
            <strong style={{ fontSize: 13 }}>
              {compressing ? 'Compressing photo...' : 'Tap to Take Photo or Choose Image'}
            </strong>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              Auto-resized to max 1280px JPEG (&lt; 250 KB target)
            </span>
          </label>
        )}

        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional 1-line completion note..."
          maxLength={300}
          className={styles.noteInput}
          aria-label="Completion note"
        />

        {displayError && (
          <div className={styles.errorBox} role="alert">
            {displayError}
          </div>
        )}

        <div className={styles.actions}>
          <button type="button" onClick={onClose} className={styles.cancelBtn}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={!previewUrl || compressing || submitting}
            className={styles.submitBtn}
          >
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{submitting ? 'Submitting Proof...' : 'Submit for Verification'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
