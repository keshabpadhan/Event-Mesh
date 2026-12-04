import React, { useState } from 'react';
import { CheckCircle2, Maximize2, X, XCircle } from 'lucide-react';
import { getSessionToken } from '../lib/api';
import { formatISTTimeOnly, humanizeEnum } from '../lib/format';
import { SeverityBadge } from './motion/MotionPrimitives';
import styles from './VerificationQueue.module.css';

export interface VerifiableTaskItem {
  id: string;
  title: string;
  phase: string;
  zoneName: string | null;
  status: string;
  overdue?: boolean;
  proofUrl?: string | null;
  proofSubmittedAt?: string | null;
  proofSubmittedByName?: string | null;
  proofNote?: string | null;
  assigneeName?: string | null;
  assignedRole?: string | null;
}

const REJECT_PRESETS = ['Photo unclear', 'Incomplete work', 'Wrong zone'];

export function withProofAuthToken(proofUrl: string | null | undefined): string | null {
  if (!proofUrl) return null;
  const token = getSessionToken();
  if (!token) return proofUrl;
  const sep = proofUrl.includes('?') ? '&' : '?';
  return `${proofUrl}${sep}token=${encodeURIComponent(token)}`;
}

interface VerificationQueueProps {
  tasks: VerifiableTaskItem[];
  onVerify: (taskId: string, decision: 'approve' | 'reject', reason?: string) => Promise<void>;
}

export function VerificationQueue({ tasks, onVerify }: VerificationQueueProps) {
  const [rejectOpenId, setRejectOpenId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const handleAction = async (
    taskId: string,
    decision: 'approve' | 'reject',
    reason?: string
  ) => {
    setBusyId(taskId);
    try {
      await onVerify(taskId, decision, reason);
      if (decision === 'reject') {
        setRejectOpenId(null);
        setRejectReason('');
      }
    } finally {
      setBusyId(null);
    }
  };

  if (tasks.length === 0) {
    return (
      <p className={styles.metaText} style={{ padding: '8px 0' }}>
        No task completion proofs currently awaiting verification.
      </p>
    );
  }

  return (
    <>
      <div className={styles.queueList}>
        {tasks.map((task) => {
          const imgSrc = withProofAuthToken(task.proofUrl);
          const isRejectOpen = rejectOpenId === task.id;
          const isBusy = busyId === task.id;

          return (
            <div key={task.id} className={styles.reviewCard}>
              <div className={styles.cardTop}>
                <div>
                  <h3 className={styles.taskTitle}>{task.title}</h3>
                  <div className={styles.metaText}>
                    {task.zoneName ?? 'Venue-wide'} · {humanizeEnum(task.phase)}
                  </div>
                </div>
                <SeverityBadge
                  level={task.overdue ? 'BREACH' : 'WARN'}
                  label="Pending Review"
                />
              </div>

              <div className={`${styles.monoTime} tabular-nums`}>
                By {task.proofSubmittedByName ?? task.assigneeName ?? 'Responder'}
                {task.assignedRole ? ` (${humanizeEnum(task.assignedRole)})` : ''}
                {task.proofSubmittedAt ? ` · ${formatISTTimeOnly(task.proofSubmittedAt)} IST` : ''}
              </div>

              {task.proofNote && <div className={styles.noteQuote}>“{task.proofNote}”</div>}

              {imgSrc && (
                <button
                  type="button"
                  onClick={() => setLightboxUrl(imgSrc)}
                  className={styles.proofBtn}
                  aria-label={`Inspect proof photo for ${task.title}`}
                >
                  <img
                    src={imgSrc}
                    alt={`Uploaded proof for ${task.title}`}
                    className={styles.proofImg}
                  />
                  <span className={styles.proofHint}>
                    <Maximize2 size={11} aria-hidden="true" />
                    <span>Inspect</span>
                  </span>
                </button>
              )}

              <div className={styles.actions}>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleAction(task.id, 'approve')}
                  className={styles.approveBtn}
                >
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>{isBusy ? 'Processing...' : 'Approve & Mark Done'}</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setRejectOpenId(isRejectOpen ? null : task.id);
                    setRejectReason('');
                  }}
                  className={styles.rejectToggleBtn}
                >
                  <XCircle size={14} aria-hidden="true" />
                  <span>Reject</span>
                </button>
              </div>

              {isRejectOpen && (
                <div className={styles.rejectBox}>
                  <div className={styles.presetRow}>
                    {REJECT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRejectReason(preset)}
                        className={styles.presetChip}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Reason for rejection (required)..."
                    className={styles.reasonInput}
                    aria-label="Rejection reason"
                  />
                  <button
                    type="button"
                    disabled={isBusy || rejectReason.trim().length < 2}
                    onClick={() => void handleAction(task.id, 'reject', rejectReason.trim())}
                    className={styles.rejectToggleBtn}
                  >
                    Confirm Rejection
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {lightboxUrl && (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen proof preview"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close proof preview"
            className={styles.lightboxClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full-screen task proof"
            className={styles.lightboxImg}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
