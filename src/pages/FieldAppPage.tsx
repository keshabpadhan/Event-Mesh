import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  AlertOctagon,
  Ambulance,
  Camera,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Flame,
  HeartPulse,
  HelpCircle,
  MapPin,
  Monitor,
  Moon,
  PhoneCall,
  RefreshCw,
  Shield,
  ShieldAlert,
  Siren,
  Square,
  Store,
  Sun,
  Trash2,
  UserSearch,
  Users,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest } from '../lib/api';
import { IncidentType, OccupancyBand, QrsServiceType, Severity, normalizeRole, toLowerRole } from '../lib/enums';
import { formatISTTimeOnly, humanizeEnum } from '../lib/format';
import { useEventStream, RealtimeMessage } from '../hooks/useEventStream';
import {
  QRS_SERVICE_META,
  QRS_STATUS_META,
  QuickAlertDto,
  VenueEmergencySettingsDto,
  findEntryGateForZone,
  formatTelHref,
  getEmergencyDialNumber,
} from '../lib/qrs';
import en from '../lib/i18n/en.json';
import { KINETIC_SPRING, SHAKE_ANIMATION, SMOOTH_EASE, SeverityBadge } from '../components/motion/MotionPrimitives';
import { CompressedProofPayload, ProofUploadModal } from '../components/ProofUploadModal';
import { VerificationQueue, withProofAuthToken } from '../components/VerificationQueue';
import { ThemeMode, useTheme } from '../lib/theme';
import uiStyles from '../styles/ui.module.css';
import styles from './FieldApp.module.css';

const OFFLINE_QUEUE_KEY = 'ieoir_offline_incident_queue';
const OFFLINE_TASK_QUEUE_KEY = 'ieoir_offline_task_queue';
const OFFLINE_QRS_QUEUE_KEY = 'ieoir_offline_qrs_queue';
const OFFLINE_PROOF_QUEUE_KEY = 'ieoir_offline_proof_queue';
const PHOTO_DRAFT_KEY = 'ieoir_field_photo_draft';

interface QueuedTaskProof {
  localId: string;
  taskId: string;
  taskTitle: string;
  imageData: string;
  mimeType: string;
  note: string;
  createdAt: string;
}

interface QueuedQrsDispatch {
  localId: string;
  idempotencyKey: string;
  eventId: string;
  serviceType: QrsServiceType;
  zoneId: string;
  zone: string;
  lat: number | null;
  lng: number | null;
  contextTags: string[];
  photoUrl: string | null;
  note: string;
  clientCreatedAt: string;
  createdAt: string;
}

interface QueuedIncident {
  localId: string;
  idempotencyKey: string;
  eventId: string;
  type: IncidentType;
  severity: Severity;
  zoneId: string;
  title: string;
  description: string;
  clientCreatedAt: string;
  createdAt: string;
}

interface QueuedTaskUpdate {
  localId: string;
  taskId: string;
  status: 'TODO' | 'DONE';
  title: string;
  createdAt: string;
}

interface PhotoDraft {
  name: string;
  sizeBytes: number;
  dataUrl: string;
}

interface ZoneStatus {
  zoneId: string;
  zoneName: string;
  capacity: number;
  count: number;
  occupancyPct: number;
  band: OccupancyBand;
  lat: number | null;
  lng: number | null;
  lastReadingAt: string | null;
}

interface FieldTask {
  id: string;
  title: string;
  phase: string;
  zoneName: string | null;
  status: string;
  assigneeId: string | null;
  assigneeName?: string | null;
  assignedRole?: string | null;
  verificationStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  proofSubmittedAt?: string | null;
  proofSubmittedByName?: string | null;
  proofNote?: string | null;
  rejectionReason?: string | null;
  hasProof?: boolean;
  proofUrl?: string | null;
  overdue: boolean;
}

interface FieldIncident {
  id: string;
  title: string;
  type: string;
  severity: Severity;
  status: string;
  zoneName: string;
  assigneeId: string | null;
}

const INCIDENT_TYPE_OPTIONS: Array<{
  type: IncidentType;
  label: string;
  Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
}> = [
  { type: 'MEDICAL', label: 'Medical', Icon: HeartPulse },
  { type: 'CROWD_SURGE', label: 'Crowd Surge', Icon: Users },
  { type: 'STAMPEDE_RISK', label: 'Stampede Risk', Icon: AlertOctagon },
  { type: 'FIGHT_OR_SECURITY', label: 'Security', Icon: Shield },
  { type: 'FIRE_OR_SMOKE', label: 'Fire / Smoke', Icon: Flame },
  { type: 'LOST_PERSON', label: 'Lost Person', Icon: UserSearch },
  { type: 'VENDOR_ISSUE', label: 'Vendor Issue', Icon: Store },
  { type: 'INFRASTRUCTURE', label: 'Infrastructure', Icon: Wrench },
  { type: 'OTHER', label: 'Other', Icon: HelpCircle },
];

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function isNetworkOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (err instanceof ApiError) {
    // Never silently trap HTTP 400/401/403/404/500 responses in the offline queue
    return false;
  }
  return err instanceof TypeError;
}

function upsertById<T extends { id: string }>(prev: T[], incoming: T): T[] {
  const idx = prev.findIndex((item) => item.id === incoming.id);
  if (idx === -1) return [incoming, ...prev];
  const next = [...prev];
  next[idx] = { ...next[idx], ...incoming };
  return next;
}

function makeIdempotencyKey(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function FieldAppPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, logout, getEventRole } = useAuth();
  const { mode, setMode } = useTheme();
  const navigate = useNavigate();
  const role = eventId ? getEventRole(eventId) : null;
  const shouldReduceMotion = useReducedMotion();
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [crowdErrorShake, setCrowdErrorShake] = useState(false);

  const cycleThemeMode = () => {
    const order: ThemeMode[] = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(mode) + 1) % order.length];
    setMode(next);
  };

  const canSubmitCrowd =
    role === 'EVENT_DIRECTOR' ||
    role === 'COMMAND_OPERATOR' ||
    role === 'ZONE_LEAD' ||
    role === 'SECURITY';

  const canOpenCommand =
    role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR' || role === 'ZONE_LEAD';

  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'board' | 'report' | 'crowd'>(
    initialTab === 'report' || (initialTab === 'crowd' && canSubmitCrowd) ? initialTab : 'board'
  );

  const [zones, setZones] = useState<ZoneStatus[]>([]);
  const [tasks, setTasks] = useState<FieldTask[]>([]);
  const [incidents, setIncidents] = useState<FieldIncident[]>([]);
  const [loading, setLoading] = useState(true);

  const [incType, setIncType] = useState<IncidentType>('MEDICAL');
  const [incSeverity, setIncSeverity] = useState<Severity>('SEV2');
  const [incZoneId, setIncZoneId] = useState<string>('');
  const [incTitle, setIncTitle] = useState('');
  const [incDesc, setIncDesc] = useState('');
  const [photoDraft, setPhotoDraft] = useState<PhotoDraft | null>(() =>
    readJsonStorage<PhotoDraft | null>(PHOTO_DRAFT_KEY, null)
  );
  const [reportBanner, setReportBanner] = useState<{
    kind: 'ok' | 'offline' | 'err';
    text: string;
  } | null>(null);
  const [boardNotice, setBoardNotice] = useState<string | null>(null);
  const [queuedIncidentCount, setQueuedIncidentCount] = useState<number>(
    () => readJsonStorage<QueuedIncident[]>(OFFLINE_QUEUE_KEY, []).length
  );
  const [queuedTaskCount, setQueuedTaskCount] = useState<number>(
    () => readJsonStorage<QueuedTaskUpdate[]>(OFFLINE_TASK_QUEUE_KEY, []).length
  );
  const [queuedQrsCount, setQueuedQrsCount] = useState<number>(
    () => readJsonStorage<QueuedQrsDispatch[]>(OFFLINE_QRS_QUEUE_KEY, []).length
  );
  const [queuedProofCount, setQueuedProofCount] = useState<number>(
    () => readJsonStorage<QueuedTaskProof[]>(OFFLINE_PROOF_QUEUE_KEY, []).length
  );

  const [proofModalTask, setProofModalTask] = useState<FieldTask | null>(null);
  const [proofSubmitting, setProofSubmitting] = useState(false);
  const [proofErrorMsg, setProofErrorMsg] = useState<string | null>(null);

  const [qrsAlerts, setQrsAlerts] = useState<QuickAlertDto[]>([]);
  const [emergencySettings, setEmergencySettings] = useState<VenueEmergencySettingsDto | null>(null);
  const [activeQrsService, setActiveQrsService] = useState<QrsServiceType | null>(null);
  const [qrsZoneId, setQrsZoneId] = useState<string>('');
  const [qrsTags, setQrsTags] = useState<string[]>([]);
  const [qrsNote, setQrsNote] = useState('');
  const [qrsGps, setQrsGps] = useState<{ lat: number | null; lng: number | null }>({
    lat: null,
    lng: null,
  });
  const [qrsSending, setQrsSending] = useState(false);
  const [qrsHoldPct, setQrsHoldPct] = useState(0);
  const holdTimerRef = useRef<number | null>(null);

  const [crowdZoneId, setCrowdZoneId] = useState<string>('');
  const [crowdCount, setCrowdCount] = useState<number>(0);
  const [crowdSavedAt, setCrowdSavedAt] = useState<string | null>(null);
  const [crowdStatusMsg, setCrowdStatusMsg] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const totalQueued = queuedIncidentCount + queuedTaskCount + queuedQrsCount + queuedProofCount;

  const selectTab = useCallback(
    (next: 'board' | 'report' | 'crowd') => {
      setActiveTab(next);
      const params = new URLSearchParams(searchParams);
      if (next === 'board') {
        params.delete('tab');
      } else {
        params.set('tab', next);
      }
      setSearchParams(params, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const userZoneId = useMemo(() => {
    if (!user || !eventId) return null;
    return user.assignments.find((a) => a.eventId === eventId && a.zoneId)?.zoneId ?? null;
  }, [user, eventId]);

  const fetchFieldData = useCallback(async () => {
    if (!eventId) return;
    try {
      const [crowdRes, taskRes, incRes, qrsRes] = await Promise.all([
        apiRequest<{ zones: ZoneStatus[] }>(`/api/events/${eventId}/crowd/current`),
        apiRequest<{ tasks: FieldTask[] }>(`/api/events/${eventId}/tasks`),
        apiRequest<{ incidents: FieldIncident[] }>(`/api/events/${eventId}/incidents`),
        apiRequest<{ alerts: QuickAlertDto[]; settings: VenueEmergencySettingsDto | null }>(
          `/api/events/${eventId}/qrs`
        ).catch(() => ({ alerts: [] as QuickAlertDto[], settings: null })),
      ]);
      setZones(crowdRes.zones);
      setTasks(taskRes.tasks);
      setIncidents(incRes.incidents);
      setQrsAlerts(qrsRes.alerts);
      if (qrsRes.settings) {
        setEmergencySettings(qrsRes.settings);
      }

      const rolePreferredZone =
        role === 'MEDICAL'
          ? crowdRes.zones.find((z) => /medical|first[- ]?aid/i.test(z.zoneName))
          : undefined;
      const defaultZ =
        crowdRes.zones.find((z) => z.zoneId === userZoneId) ??
        rolePreferredZone ??
        crowdRes.zones[0];
      if (defaultZ) {
        setIncZoneId((prev) => prev || defaultZ.zoneId);
        setQrsZoneId((prev) => prev || defaultZ.zoneId);
        setCrowdZoneId((prev) => {
          if (prev) return prev;
          setCrowdCount(defaultZ.count);
          setCrowdSavedAt(defaultZ.lastReadingAt);
          return defaultZ.zoneId;
        });
      }
    } finally {
      setLoading(false);
    }
  }, [eventId, role, userZoneId]);

  useEffect(() => {
    setTasks([]);
    setIncidents([]);
    setQrsAlerts([]);
    setLoading(true);
    void fetchFieldData();
  }, [eventId, user?.id, role, fetchFieldData]);

  const handleFieldStreamEvent = useCallback(
    (msg: RealtimeMessage) => {
      if (
        msg.type === 'qrs.created' ||
        msg.type === 'qrs.updated' ||
        msg.type === 'quick_alert_created' ||
        msg.type === 'quick_alert_updated' ||
        msg.type === 'quick_alert_escalated'
      ) {
        const incomingAlert = (msg.data?.alert ?? (msg.data?.id && msg.data?.serviceType ? msg.data : null)) as QuickAlertDto | null;
        if (incomingAlert) {
          setQrsAlerts((prev) => upsertById(prev, incomingAlert));
        }
        if (msg.data?.settings) {
          setEmergencySettings(msg.data.settings as VenueEmergencySettingsDto);
        }
      } else if (
        msg.type === 'incident.created' ||
        msg.type === 'incident.updated' ||
        msg.type === 'incident_created' ||
        msg.type === 'incident_updated'
      ) {
        const inc = msg.data as FieldIncident | undefined;
        if (inc?.id && inc?.title) {
          setIncidents((prev) => upsertById(prev, inc));
        } else {
          void fetchFieldData();
        }
      } else if (
        msg.type === 'task.updated' ||
        msg.type === 'task_created' ||
        msg.type === 'task_updated' ||
        msg.type === 'task_proof_submitted' ||
        msg.type === 'task_verified' ||
        msg.type === 'task_rejected'
      ) {
        const incomingTask = msg.data as FieldTask | undefined;
        if (incomingTask?.id && incomingTask?.title) {
          setTasks((prev) => upsertById(prev, incomingTask));
        } else {
          void fetchFieldData();
        }
      }
    },
    [fetchFieldData]
  );

  useEventStream(eventId, {
    onEvent: handleFieldStreamEvent,
    onReconnect: fetchFieldData,
  });

  const flushOfflineQueue = useCallback(async () => {
    const incQueue = readJsonStorage<QueuedIncident[]>(OFFLINE_QUEUE_KEY, []);
    const taskQueue = readJsonStorage<QueuedTaskUpdate[]>(OFFLINE_TASK_QUEUE_KEY, []);
    const qrsQueue = readJsonStorage<QueuedQrsDispatch[]>(OFFLINE_QRS_QUEUE_KEY, []);
    const proofQueue = readJsonStorage<QueuedTaskProof[]>(OFFLINE_PROOF_QUEUE_KEY, []);
    if (
      incQueue.length === 0 &&
      taskQueue.length === 0 &&
      qrsQueue.length === 0 &&
      proofQueue.length === 0
    ) {
      return;
    }

    setSyncingQueue(true);
    try {
      const remainingIncidents: QueuedIncident[] = [];
      let syncedAny = false;

      for (const item of incQueue) {
        try {
          await apiRequest(`/api/events/${item.eventId}/incidents`, {
            method: 'POST',
            body: {
              type: item.type,
              severity: item.severity,
              zoneId: item.zoneId,
              title: item.title,
              description: item.description,
              idempotency_key: item.idempotencyKey,
              client_created_at: item.clientCreatedAt ?? item.createdAt,
            },
          });
          syncedAny = true;
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            remainingIncidents.push(item);
          } else if (err instanceof ApiError) {
            setReportBanner({ kind: 'err', text: `Sync failed for "${item.title}": ${err.message}` });
          }
        }
      }

      const remainingTasks: QueuedTaskUpdate[] = [];
      for (const tItem of taskQueue) {
        try {
          await apiRequest(`/api/tasks/${tItem.taskId}`, {
            method: 'PATCH',
            body: { status: tItem.status },
          });
          syncedAny = true;
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            remainingTasks.push(tItem);
          } else if (err instanceof ApiError) {
            setBoardNotice(`Task sync error: ${err.message}`);
          }
        }
      }

      const remainingQrs: QueuedQrsDispatch[] = [];
      for (const qItem of qrsQueue) {
        try {
          await apiRequest(`/api/events/${qItem.eventId}/qrs`, {
            method: 'POST',
            body: {
              serviceType: qItem.serviceType,
              zoneId: qItem.zoneId,
              zone: qItem.zone,
              lat: qItem.lat,
              lng: qItem.lng,
              contextTags: qItem.contextTags,
              photoUrl: qItem.photoUrl || undefined,
              note: qItem.note?.trim() || undefined,
              idempotency_key: qItem.idempotencyKey,
              client_created_at: qItem.clientCreatedAt ?? qItem.createdAt,
            },
          });
          syncedAny = true;
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            remainingQrs.push(qItem);
          } else if (err instanceof ApiError) {
            setReportBanner({ kind: 'err', text: `QRS sync error: ${err.message}` });
          }
        }
      }

      const remainingProofs: QueuedTaskProof[] = [];
      for (const pItem of proofQueue) {
        try {
          const res = await apiRequest<{ task: FieldTask }>(`/api/tasks/${pItem.taskId}/submit-proof`, {
            method: 'POST',
            body: {
              imageData: pItem.imageData,
              mimeType: pItem.mimeType,
              note: pItem.note || undefined,
            },
          });
          if (res.task) {
            setTasks((prev) => upsertById(prev, res.task));
          }
          syncedAny = true;
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            remainingProofs.push(pItem);
          } else if (err instanceof ApiError) {
            setReportBanner({ kind: 'err', text: `Proof sync error: ${err.message}` });
          }
        }
      }

      writeJsonStorage(OFFLINE_QUEUE_KEY, remainingIncidents);
      writeJsonStorage(OFFLINE_TASK_QUEUE_KEY, remainingTasks);
      writeJsonStorage(OFFLINE_QRS_QUEUE_KEY, remainingQrs);
      writeJsonStorage(OFFLINE_PROOF_QUEUE_KEY, remainingProofs);
      setQueuedIncidentCount(remainingIncidents.length);
      setQueuedTaskCount(remainingTasks.length);
      setQueuedQrsCount(remainingQrs.length);
      setQueuedProofCount(remainingProofs.length);

      if (syncedAny) {
        setReportBanner({ kind: 'ok', text: 'Queued offline field updates synced.' });
        void fetchFieldData();
      }
    } finally {
      setSyncingQueue(false);
    }
  }, [fetchFieldData]);

  useEffect(() => {
    void flushOfflineQueue();
    const id = setInterval(() => void flushOfflineQueue(), 10_000);
    const onOnline = () => void flushOfflineQueue();
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(id);
      window.removeEventListener('online', onOnline);
    };
  }, [flushOfflineQueue]);

  const handleDetectZone = () => {
    if (!navigator.geolocation || zones.length === 0) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        let bestId = incZoneId;
        let bestDist = Infinity;
        for (const z of zones) {
          if (z.lat === null || z.lng === null) continue;
          const d = Math.hypot(z.lat - pos.coords.latitude, z.lng - pos.coords.longitude);
          if (d < bestDist) {
            bestDist = d;
            bestId = z.zoneId;
          }
        }
        if (bestId) setIncZoneId(bestId);
      },
      () => undefined,
      { timeout: 4000 }
    );
  };

  const handlePhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const nextDraft: PhotoDraft = {
        name: file.name,
        sizeBytes: file.size,
        dataUrl: typeof reader.result === 'string' ? reader.result : '',
      };
      setPhotoDraft(nextDraft);
      writeJsonStorage(PHOTO_DRAFT_KEY, nextDraft);
      selectTab('report');
      setBoardNotice(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleClearPhoto = () => {
    setPhotoDraft(null);
    try {
      localStorage.removeItem(PHOTO_DRAFT_KEY);
    } catch {
      // Ignore storage failures
    }
  };

  const handleSubmitIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId || !incZoneId || !incTitle.trim()) return;

    const photoNote = photoDraft
      ? `\n[Field Photo Attached: ${photoDraft.name} (${Math.max(1, Math.round(photoDraft.sizeBytes / 1024))} KB)]`
      : '';

    const payload = {
      type: incType,
      severity: incSeverity,
      zoneId: incZoneId,
      title: incTitle.trim(),
      description: `${incDesc.trim()}${photoNote}`.trim(),
    };

    const clientNow = new Date().toISOString();
    const idempKey = makeIdempotencyKey('inc');
    try {
      const res = await apiRequest<{ incident: FieldIncident }>(`/api/events/${eventId}/incidents`, {
        method: 'POST',
        body: payload,
      });
      if (res.incident) {
        setIncidents((prev) => upsertById(prev, res.incident));
      }
      setReportBanner({ kind: 'ok', text: en.field.confirmed });
      setIncTitle('');
      setIncDesc('');
      handleClearPhoto();
      void fetchFieldData();
    } catch (err) {
      if (!isNetworkOfflineError(err)) {
        const msg = err instanceof Error ? err.message : 'Unable to submit incident.';
        console.error('[FieldApp] Incident submission error:', err);
        setReportBanner({ kind: 'err', text: msg });
        return;
      }
      const current = readJsonStorage<QueuedIncident[]>(OFFLINE_QUEUE_KEY, []);
      const nextQueue: QueuedIncident[] = [
        ...current,
        {
          localId: `${Date.now()}`,
          idempotencyKey: idempKey,
          eventId,
          ...payload,
          clientCreatedAt: clientNow,
          createdAt: clientNow,
        },
      ];
      writeJsonStorage(OFFLINE_QUEUE_KEY, nextQueue);
      setQueuedIncidentCount(nextQueue.length);
      setIncTitle('');
      setIncDesc('');
      handleClearPhoto();
      setReportBanner({ kind: 'offline', text: en.field.offlineQueued });
    }
  };

  const handleToggleTask = async (task: FieldTask) => {
    const prevStatus = task.status;
    const nextStatus: 'TODO' | 'DONE' = task.status === 'DONE' ? 'TODO' : 'DONE';
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t))
    );
    try {
      await apiRequest(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setBoardNotice(`Task "${task.title}" marked ${nextStatus === 'DONE' ? 'complete' : 'open'}.`);
    } catch (err) {
      if (!isNetworkOfflineError(err)) {
        setTasks((prev) =>
          prev.map((t) => (t.id === task.id ? { ...t, status: prevStatus } : t))
        );
        const msg = err instanceof Error ? err.message : 'Unable to update task.';
        setBoardNotice(msg);
        setReportBanner({ kind: 'err', text: msg });
        return;
      }
      const existing = readJsonStorage<QueuedTaskUpdate[]>(OFFLINE_TASK_QUEUE_KEY, []);
      const filtered = existing.filter((item) => item.taskId !== task.id);
      const nextQueue: QueuedTaskUpdate[] = [
        ...filtered,
        {
          localId: `${Date.now()}`,
          taskId: task.id,
          status: nextStatus,
          title: task.title,
          createdAt: new Date().toISOString(),
        },
      ];
      writeJsonStorage(OFFLINE_TASK_QUEUE_KEY, nextQueue);
      setQueuedTaskCount(nextQueue.length);
      setBoardNotice(`Offline: saved status update for "${task.title}" to sync queue.`);
    }
  };

  const handleSaveCrowdReading = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crowdZoneId) return;
    try {
      const res = await apiRequest<{
        reading: { count: number; occupancyPct: number; band: OccupancyBand; recordedAt: string };
      }>(`/api/zones/${crowdZoneId}/readings`, {
        method: 'POST',
        body: { count: Math.max(0, crowdCount), source: 'MANUAL' },
      });
      setCrowdSavedAt(res.reading.recordedAt);
      setCrowdStatusMsg(`Saved ${res.reading.count} (${res.reading.occupancyPct}%)`);
      void fetchFieldData();
    } catch {
      setCrowdErrorShake(true);
      setTimeout(() => setCrowdErrorShake(false), 350);
      setCrowdStatusMsg('Failed to save crowd reading — check connectivity.');
    }
  };

  const openQrsComposer = (serviceType: QrsServiceType) => {
    setActiveQrsService(serviceType);
    setQrsTags([]);
    setQrsNote('');
    const targetZone = qrsZoneId || currentZone?.zoneId || zones[0]?.zoneId || '';
    setQrsZoneId(targetZone);
    const zObj = zones.find((z) => z.zoneId === targetZone);
    setQrsGps({ lat: zObj?.lat ?? null, lng: zObj?.lng ?? null });
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setQrsGps({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => undefined,
        { timeout: 3000 }
      );
    }
  };

  const handleToggleQrsTag = (tag: string) => {
    setQrsTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleDispatchQrs = async () => {
    if (!eventId || !activeQrsService || qrsSending) return;
    const zObj = zones.find((z) => z.zoneId === qrsZoneId) ?? currentZone ?? zones[0];
    if (!zObj) {
      setReportBanner({ kind: 'err', text: 'Zones are still loading — please retry.' });
      return;
    }

    setQrsSending(true);
    const clientNow = new Date().toISOString();
    const idempKey = makeIdempotencyKey('qrs');
    const body = {
      serviceType: activeQrsService,
      zoneId: zObj.zoneId,
      zone: zObj.zoneName,
      lat: qrsGps.lat ?? zObj.lat,
      lng: qrsGps.lng ?? zObj.lng,
      contextTags: qrsTags,
      photoUrl: photoDraft?.dataUrl && photoDraft.dataUrl.length <= 400_000 ? photoDraft.dataUrl : null,
      note: qrsNote.trim() || undefined,
      idempotency_key: idempKey,
      client_created_at: clientNow,
    };

    try {
      const res = await apiRequest<{ alert: QuickAlertDto; settings: VenueEmergencySettingsDto | null }>(
        `/api/events/${eventId}/qrs`,
        { method: 'POST', body }
      );
      setQrsAlerts((prev) => upsertById(prev, res.alert));
      if (res.settings) setEmergencySettings(res.settings);
      const successText = `${QRS_SERVICE_META[activeQrsService].label} dispatched for ${zObj.zoneName}.`;
      setBoardNotice(successText);
      setReportBanner({ kind: 'ok', text: successText });
      setActiveQrsService(null);
      setQrsTags([]);
      setQrsNote('');
      handleClearPhoto();
      void fetchFieldData();
    } catch (err) {
      if (!isNetworkOfflineError(err)) {
        const msg = err instanceof Error ? err.message : 'Unable to dispatch QRS alert.';
        console.error('[FieldApp] QRS dispatch error:', err);
        setReportBanner({ kind: 'err', text: msg });
        return;
      }
      const current = readJsonStorage<QueuedQrsDispatch[]>(OFFLINE_QRS_QUEUE_KEY, []);
      const nextQueue: QueuedQrsDispatch[] = [
        ...current,
        {
          localId: `qrs_${Date.now()}`,
          idempotencyKey: idempKey,
          eventId,
          serviceType: activeQrsService,
          zoneId: zObj.zoneId,
          zone: zObj.zoneName,
          lat: body.lat ?? null,
          lng: body.lng ?? null,
          contextTags: body.contextTags,
          photoUrl: body.photoUrl,
          note: body.note ?? '',
          clientCreatedAt: clientNow,
          createdAt: clientNow,
        },
      ];
      writeJsonStorage(OFFLINE_QRS_QUEUE_KEY, nextQueue);
      setQueuedQrsCount(nextQueue.length);
      setReportBanner({ kind: 'offline', text: 'Offline — QRS emergency alert queued for retry.' });
      setActiveQrsService(null);
    } finally {
      setQrsSending(false);
    }
  };

  const handleUpdateQrsStatus = async (alertId: string, status: 'acknowledged' | 'cancelled' | 'resolved') => {
    try {
      const res = await apiRequest<{ alert: QuickAlertDto }>(`/api/qrs/${alertId}`, {
        method: 'PATCH',
        body: { status },
      });
      setQrsAlerts((prev) => prev.map((a) => (a.id === alertId ? res.alert : a)));
      setBoardNotice(`QRS alert marked ${status}.`);
    } catch {
      setBoardNotice('Unable to update QRS alert right now.');
    }
  };

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setQrsHoldPct(0);
  };

  const startHoldToConfirm = () => {
    clearHoldTimer();
    const started = Date.now();
    const durationMs = 1100;
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, Math.round(((Date.now() - started) / durationMs) * 100));
      setQrsHoldPct(pct);
      if (pct >= 100) {
        clearHoldTimer();
        void handleDispatchQrs();
      }
    }, 50);
  };

  const qrsRoleOptions = useMemo<Array<{ serviceType: QrsServiceType; Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>; tone: 'critical' | 'high' }>>(() => {
    if (role === 'MEDICAL') {
      return [
        { serviceType: 'ambulance', Icon: Ambulance, tone: 'critical' },
        { serviceType: 'medical_help', Icon: HeartPulse, tone: 'high' },
        { serviceType: 'police', Icon: ShieldAlert, tone: 'critical' },
        { serviceType: 'fire', Icon: Flame, tone: 'critical' },
      ];
    }
    if (role === 'VOLUNTEER' || role === 'VENDOR_COORD') {
      return [
        { serviceType: 'security_backup', Icon: Shield, tone: 'high' },
        { serviceType: 'medical_help', Icon: HeartPulse, tone: 'high' },
        { serviceType: 'police', Icon: ShieldAlert, tone: 'critical' },
        { serviceType: 'ambulance', Icon: Ambulance, tone: 'critical' },
        { serviceType: 'fire', Icon: Flame, tone: 'critical' },
      ];
    }
    return [
      { serviceType: 'police', Icon: ShieldAlert, tone: 'critical' },
      { serviceType: 'ambulance', Icon: Ambulance, tone: 'critical' },
      { serviceType: 'fire', Icon: Flame, tone: 'critical' },
      { serviceType: 'security_backup', Icon: Shield, tone: 'high' },
      { serviceType: 'medical_help', Icon: HeartPulse, tone: 'high' },
    ];
  }, [role]);

  const requiresHoldConfirm =
    (role === 'VOLUNTEER' || role === 'VENDOR_COORD') &&
    (activeQrsService === 'police' || activeQrsService === 'ambulance' || activeQrsService === 'fire');

  const currentZone = useMemo(() => {
    const rolePreferredZone =
      role === 'MEDICAL'
        ? zones.find((z) => /medical|first[- ]?aid/i.test(z.zoneName))
        : undefined;
    return (
      zones.find((z) => z.zoneId === userZoneId) ??
      rolePreferredZone ??
      zones[0] ??
      null
    );
  }, [zones, role, userZoneId]);

  const myTasks = useMemo(() => {
    const terminalStatuses = new Set(['done', 'completed', 'resolved', 'cancelled']);
    const currentLowerRole = toLowerRole(role);
    const currentUserName = user?.name?.trim().toLowerCase() ?? '';

    return tasks.filter((t) => {
      const normalizedStatus = String(t.status || '').trim().toLowerCase();
      if (terminalStatuses.has(normalizedStatus)) return false;

      const directMatch =
        t.assigneeId !== null &&
        t.assigneeId !== undefined &&
        String(t.assigneeId) === String(user?.id ?? '');
      if (directMatch) return true;

      if (!t.assigneeId && t.assigneeName && currentUserName) {
        if (t.assigneeName.trim().toLowerCase() === currentUserName) return true;
      }

      if (!t.assigneeId && t.assignedRole && currentLowerRole) {
        const taskRole = String(t.assignedRole).trim().toLowerCase();
        if (taskRole === currentLowerRole) return true;
        if (role && normalizeRole(taskRole) === role) return true;
      }

      return false;
    });
  }, [tasks, user?.id, user?.name, role]);

  const myIncidents = useMemo(() => {
    return incidents.filter((i) => i.status !== 'CLOSED').slice(0, 8);
  }, [incidents]);

  const openReportFlow = () => {
    selectTab('report');
    setTimeout(() => titleInputRef.current?.focus(), 60);
  };

  const requiresProofGate = role === 'VOLUNTEER' || role === 'SECURITY';

  const pendingVerificationTasks = useMemo(
    () => tasks.filter((t) => t.status === 'PENDING_VERIFICATION'),
    [tasks]
  );

  const handleSubmitProof = async (payload: CompressedProofPayload) => {
    if (!proofModalTask) return;
    setProofSubmitting(true);
    setProofErrorMsg(null);
    try {
      const res = await apiRequest<{ task: FieldTask }>(
        `/api/tasks/${proofModalTask.id}/submit-proof`,
        {
          method: 'POST',
          body: {
            imageData: payload.imageData,
            mimeType: payload.mimeType,
            note: payload.note || undefined,
          },
        }
      );
      if (res.task) {
        setTasks((prev) => upsertById(prev, res.task));
      }
      setBoardNotice(`Proof uploaded for "${proofModalTask.title}" — awaiting Zone Lead verification.`);
      setProofModalTask(null);
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        const current = readJsonStorage<QueuedTaskProof[]>(OFFLINE_PROOF_QUEUE_KEY, []);
        const nextQueue: QueuedTaskProof[] = [
          ...current.filter((p) => p.taskId !== proofModalTask.id),
          {
            localId: `prf_${Date.now()}`,
            taskId: proofModalTask.id,
            taskTitle: proofModalTask.title,
            imageData: payload.imageData,
            mimeType: payload.mimeType,
            note: payload.note,
            createdAt: new Date().toISOString(),
          },
        ];
        writeJsonStorage(OFFLINE_PROOF_QUEUE_KEY, nextQueue);
        setQueuedProofCount(nextQueue.length);
        setReportBanner({ kind: 'offline', text: 'Proof Queued — Will Submit When Online' });
        setProofModalTask(null);
      } else {
        setProofErrorMsg(err instanceof Error ? err.message : 'Unable to submit proof.');
      }
    } finally {
      setProofSubmitting(false);
    }
  };

  const handleVerifyTask = async (
    taskId: string,
    decision: 'approve' | 'reject',
    reason?: string
  ) => {
    const res = await apiRequest<{ task: FieldTask }>(`/api/tasks/${taskId}/verify`, {
      method: 'PATCH',
      body: { decision, ...(reason ? { reason } : {}) },
    });
    if (res.task) {
      setTasks((prev) => upsertById(prev, res.task));
      setBoardNotice(
        decision === 'approve'
          ? `Verified and completed "${res.task.title}".`
          : `Rejected proof for "${res.task.title}".`
      );
    }
  };

  const handleBottomUpdateStatus = () => {
    const nextOpen = myTasks.find((t) => t.status !== 'DONE' && t.status !== 'PENDING_VERIFICATION');
    selectTab('board');
    if (!nextOpen) {
      setBoardNotice('No active tasks in Work to Do — use QRS or Log Incident.');
      return;
    }
    if (requiresProofGate) {
      setProofErrorMsg(null);
      setProofModalTask(nextOpen);
    } else {
      void handleToggleTask(nextOpen);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const progressFillClass =
    currentZone?.band === 'CRITICAL'
      ? styles.progressCritical
      : currentZone?.band === 'WARN'
      ? styles.progressWarn
      : '';

  return (
    <div className={`${styles.shell} ${canOpenCommand ? styles.shellWithWorkspaceNav : ''}`}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.headerTop}>
            <div className={styles.brandGroup}>
              <span className={styles.brandDot} aria-hidden="true" />
              <div style={{ minWidth: 0 }}>
                <h1 className={styles.brandTitle}>Field Ops</h1>
                <div className={styles.brandSub}>
                  {user?.name ?? 'Responder'} · {role ? humanizeEnum(role) : 'Staff'}
                </div>
              </div>
            </div>

            <div className={styles.headerActions}>
              <button
                type="button"
                onClick={cycleThemeMode}
                aria-label={`Theme: ${mode}. Switch theme mode`}
                title={`Theme: ${mode}`}
                className={`${styles.headerActionBtn} ${styles.themeSwitchBtn}`}
              >
                {mode === 'light' ? (
                  <Sun size={13} aria-hidden="true" />
                ) : mode === 'dark' ? (
                  <Moon size={13} aria-hidden="true" />
                ) : (
                  <Monitor size={13} aria-hidden="true" />
                )}
                <span>{mode === 'system' ? 'Auto' : mode === 'light' ? 'Light' : 'Dark'}</span>
              </button>
              {canOpenCommand && eventId && (
                <Link to={`/command/${eventId}`} className={styles.headerActionBtn}>
                  Command
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className={styles.headerActionBtn}
              >
                Sign out
              </button>
            </div>
          </div>

          <nav className={styles.tabBar} aria-label="Field sections">
            <button
              type="button"
              onClick={() => selectTab('board')}
              className={`${styles.tabButton} ${activeTab === 'board' ? styles.tabButtonActive : ''}`}
            >
              {activeTab === 'board' && (
                <motion.span
                  layoutId="fieldTabPill"
                  transition={shouldReduceMotion ? { duration: 0.01 } : KINETIC_SPRING}
                  className={styles.tabActivePill}
                />
              )}
              <ClipboardList size={15} aria-hidden="true" />
              <span>{en.field.tabs.board}</span>
            </button>

            <button
              type="button"
              onClick={() => selectTab('report')}
              className={`${styles.tabButton} ${activeTab === 'report' ? styles.tabButtonActive : ''}`}
            >
              {activeTab === 'report' && (
                <motion.span
                  layoutId="fieldTabPill"
                  transition={shouldReduceMotion ? { duration: 0.01 } : KINETIC_SPRING}
                  className={styles.tabActivePill}
                />
              )}
              <AlertCircle size={15} aria-hidden="true" />
              <span>{en.field.tabs.report}</span>
            </button>

            {canSubmitCrowd && (
              <button
                type="button"
                onClick={() => selectTab('crowd')}
                className={`${styles.tabButton} ${activeTab === 'crowd' ? styles.tabButtonActive : ''}`}
              >
                {activeTab === 'crowd' && (
                  <motion.span
                    layoutId="fieldTabPill"
                    transition={shouldReduceMotion ? { duration: 0.01 } : KINETIC_SPRING}
                    className={styles.tabActivePill}
                  />
                )}
                <Users size={15} aria-hidden="true" />
                <span>{en.field.tabs.crowd}</span>
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className={styles.main}>
        {totalQueued > 0 && (
          <div className={styles.queueBanner} role="status" aria-live="polite">
            <div className={styles.queueBannerLeft}>
              <span className={styles.queuePulse} aria-hidden="true" />
              <WifiOff size={16} aria-hidden="true" />
              <span className="tabular-nums">
                {syncingQueue ? 'Syncing queued updates...' : `${totalQueued} queued offline update(s)`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void flushOfflineQueue()}
              disabled={syncingQueue}
              className={styles.syncBtn}
            >
              {syncingQueue ? 'Syncing' : 'Sync Now'}
            </button>
          </div>
        )}

        {boardNotice && activeTab === 'board' && (
          <div className={uiStyles.bannerOk} role="status" aria-live="polite">
            <span>{boardNotice}</span>
          </div>
        )}

        {reportBanner && (
          <div
            className={
              reportBanner.kind === 'ok'
                ? uiStyles.bannerOk
                : reportBanner.kind === 'offline'
                ? uiStyles.bannerWarn
                : uiStyles.bannerError
            }
            role="status"
            aria-live="polite"
            style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
          >
            <span>{reportBanner.text}</span>
            <button
              type="button"
              onClick={() => setReportBanner(null)}
              aria-label="Dismiss notification"
              style={{
                border: 0,
                background: 'transparent',
                color: 'inherit',
                cursor: 'pointer',
                padding: 4,
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {activeTab === 'board' && (
            <motion.div
              key="board"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={
                !shouldReduceMotion && crowdErrorShake
                  ? { opacity: 1, ...SHAKE_ANIMATION }
                  : { opacity: 1, y: 0 }
              }
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: SMOOTH_EASE }}
              className={styles.listStack}
              style={{ gap: 14 }}
            >
              {currentZone && (
                <section className={styles.card} aria-label="Assigned zone status">
                  <div className={styles.zoneHeader}>
                    <div>
                      <p className={styles.eyebrow}>Assigned Zone</p>
                      <h2 className={styles.zoneName}>{currentZone.zoneName}</h2>
                    </div>
                    <SeverityBadge level={currentZone.band} />
                  </div>

                  <div className={styles.metricRow}>
                    <div className="tabular-nums">
                      <span className={styles.metricBig} aria-live="polite">
                        {currentZone.count.toLocaleString()}
                      </span>
                      <span className={styles.metricCap}>
                        {' '}
                        / {currentZone.capacity.toLocaleString()}
                      </span>
                    </div>
                    <span className={`${styles.metricPct} tabular-nums`} aria-live="polite">
                      {currentZone.occupancyPct}%
                    </span>
                  </div>

                  <div className={styles.progressTrack}>
                    <div
                      className={`${styles.progressFill} ${progressFillClass}`}
                      style={{ width: `${Math.min(100, currentZone.occupancyPct)}%` }}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={openReportFlow}
                    className={styles.primaryCta}
                  >
                    <AlertCircle size={18} aria-hidden="true" />
                    <span>{en.field.reportCta}</span>
                  </button>
                </section>
              )}

              {!currentZone && !loading && (
                <section className={styles.card}>
                  <button
                    type="button"
                    onClick={openReportFlow}
                    className={styles.primaryCta}
                  >
                    <AlertCircle size={18} aria-hidden="true" />
                    <span>{en.field.reportCta}</span>
                  </button>
                </section>
              )}

              {/* Role-Based Quick Response System (QRS) */}
              <section className={`${styles.card} ${styles.qrsCard}`} aria-label="Quick Response System">
                <div className={styles.sectionHeader}>
                  <h2 className={styles.sectionTitle}>
                    <Siren size={16} style={{ color: 'var(--sev-1)' }} aria-hidden="true" />
                    <span>Quick Response (QRS)</span>
                  </h2>
                  {emergencySettings && (
                    <a
                      href={formatTelHref(emergencySettings.unifiedNumber)}
                      className={styles.qrsDialLink}
                    >
                      <PhoneCall size={12} aria-hidden="true" />
                      <span>SOS {emergencySettings.unifiedNumber}</span>
                    </a>
                  )}
                </div>

                <div className={styles.qrsGrid}>
                  {qrsRoleOptions.map(({ serviceType, Icon, tone }) => {
                    const meta = QRS_SERVICE_META[serviceType];
                    const dial = getEmergencyDialNumber(serviceType, emergencySettings);
                    return (
                      <button
                        key={serviceType}
                        type="button"
                        onClick={() => openQrsComposer(serviceType)}
                        className={`${styles.qrsTile} ${
                          tone === 'critical' ? styles.qrsTileCritical : styles.qrsTileHigh
                        }`}
                      >
                        <div className={styles.qrsTileLeft}>
                          <Icon size={17} aria-hidden />
                          <div>
                            <div className={styles.qrsTileTitle}>{meta.shortLabel}</div>
                            <div className={styles.qrsTileSub}>
                              {meta.externalNumberKey ? `Dial ${dial}` : 'Team Dispatch'}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeQrsService && (
                  <div className={styles.qrsComposer} role="region" aria-label="Confirm QRS Dispatch">
                    <div className={styles.qrsBadgeLine}>
                      <strong style={{ fontSize: 13 }}>
                        {QRS_SERVICE_META[activeQrsService].label}
                      </strong>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <a
                          href={formatTelHref(getEmergencyDialNumber(activeQrsService, emergencySettings))}
                          className={styles.qrsDialLink}
                        >
                          <PhoneCall size={12} aria-hidden="true" />
                          <span>Call {getEmergencyDialNumber(activeQrsService, emergencySettings)}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            clearHoldTimer();
                            setActiveQrsService(null);
                          }}
                          className={styles.qrsMiniBtn}
                          aria-label="Close QRS composer"
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <select
                      aria-label="QRS zone"
                      value={qrsZoneId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setQrsZoneId(nextId);
                        const found = zones.find((z) => z.zoneId === nextId);
                        if (found) setQrsGps({ lat: found.lat, lng: found.lng });
                      }}
                      className={styles.outdoorSelect}
                    >
                      {zones.map((z) => (
                        <option key={z.zoneId} value={z.zoneId}>
                          {z.zoneName}
                        </option>
                      ))}
                    </select>

                    {(() => {
                      const zName = zones.find((z) => z.zoneId === qrsZoneId)?.zoneName ?? currentZone?.zoneName;
                      const gate = findEntryGateForZone(emergencySettings, zName);
                      return gate ? (
                        <div className={styles.qrsGateHint}>
                          <span>Vehicle Gate: {gate}</span>
                          {qrsGps.lat !== null && qrsGps.lng !== null && (
                            <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-secondary)' }}>
                              {qrsGps.lat.toFixed(4)}, {qrsGps.lng.toFixed(4)}
                            </span>
                          )}
                        </div>
                      ) : null;
                    })()}

                    <div className={styles.qrsTagsWrap}>
                      {QRS_SERVICE_META[activeQrsService].tags.map((tag) => {
                        const active = qrsTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleToggleQrsTag(tag)}
                            className={`${styles.qrsTagBtn} ${active ? styles.qrsTagBtnActive : ''}`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      value={qrsNote}
                      onChange={(e) => setQrsNote(e.target.value)}
                      placeholder="Optional patient/hazard count or landmark..."
                      maxLength={300}
                      className={styles.outdoorInput}
                    />

                    {requiresHoldConfirm ? (
                      <button
                        type="button"
                        onPointerDown={startHoldToConfirm}
                        onPointerUp={clearHoldTimer}
                        onPointerLeave={clearHoldTimer}
                        onPointerCancel={clearHoldTimer}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            void handleDispatchQrs();
                          }
                        }}
                        disabled={qrsSending}
                        className={styles.qrsHoldBtn}
                      >
                        <span className={styles.qrsHoldProgress} style={{ width: `${qrsHoldPct}%` }} />
                        <Siren size={16} aria-hidden="true" />
                        <span>
                          {qrsSending
                            ? 'Dispatching...'
                            : qrsHoldPct > 0
                            ? `Hold to Dispatch External SOS (${qrsHoldPct}%)`
                            : 'Hold 1s (or Press Enter) to Dispatch'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleDispatchQrs()}
                        disabled={qrsSending}
                        className={styles.primaryCta}
                      >
                        <Siren size={16} aria-hidden="true" />
                        <span>{qrsSending ? 'Dispatching...' : `Confirm ${QRS_SERVICE_META[activeQrsService].shortLabel} Alert`}</span>
                      </button>
                    )}
                  </div>
                )}

                {qrsAlerts.length > 0 && (
                  <div className={styles.listStack}>
                    {qrsAlerts.slice(0, 5).map((qa) => {
                      const sMeta = QRS_SERVICE_META[qa.serviceType];
                      const stMeta = QRS_STATUS_META[qa.status];
                      const canManageThis =
                        role === 'EVENT_DIRECTOR' ||
                        role === 'COMMAND_OPERATOR' ||
                        role === 'ZONE_LEAD' ||
                        (role === 'SECURITY' && (qa.serviceType === 'security_backup' || qa.serviceType === 'police' || qa.serviceType === 'fire')) ||
                        (role === 'MEDICAL' && (qa.serviceType === 'medical_help' || qa.serviceType === 'ambulance'));
                      const isSelf = qa.reporterId === user?.id;
                      const isOpenQrs = qa.status === 'active' || qa.status === 'acknowledged' || qa.status === 'escalated';

                      return (
                        <div key={qa.id} className={styles.qrsAlertItem}>
                          <div className={styles.qrsBadgeLine}>
                            <strong style={{ fontSize: 13 }}>{sMeta.label} · {qa.zone}</strong>
                            <SeverityBadge level={stMeta.badgeLevel} label={stMeta.label} />
                          </div>
                          <div className={styles.incidentMeta}>
                            By {qa.reporterName} ({humanizeEnum(qa.reporterRole)}) · {formatISTTimeOnly(qa.createdAt)} IST
                            {qa.acknowledgedByName ? ` · Ack: ${qa.acknowledgedByName}` : ''}
                          </div>
                          {qa.contextTags.length > 0 && (
                            <div className={styles.qrsTagsWrap}>
                              {qa.contextTags.map((t) => (
                                <span key={t} className={styles.countPill}>
                                  {t}
                                </span>
                              ))}
                            </div>
                          )}
                          {isOpenQrs && (canManageThis || isSelf) && (
                            <div className={styles.qrsAlertActions}>
                              {canManageThis && qa.status === 'active' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateQrsStatus(qa.id, 'acknowledged')}
                                  className={styles.qrsMiniBtn}
                                >
                                  Acknowledge
                                </button>
                              )}
                              {canManageThis && qa.status !== 'resolved' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateQrsStatus(qa.id, 'resolved')}
                                  className={styles.qrsMiniBtn}
                                >
                                  Resolve
                                </button>
                              )}
                              {isSelf && qa.status === 'active' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateQrsStatus(qa.id, 'cancelled')}
                                  className={`${styles.qrsMiniBtn} ${styles.qrsMiniBtnDanger}`}
                                >
                                  False Alarm / Cancel
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className={styles.card} aria-label="Work to Do">
                <div className={styles.sectionHeader}>
                  <h2 className={styles.sectionTitle}>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>Work to Do</span>
                  </h2>
                  <span className={styles.countPill} aria-live="polite">
                    {myTasks.length} open
                  </span>
                </div>

                {loading ? (
                  <div className={uiStyles.skeleton} style={{ height: 96 }} />
                ) : myTasks.length === 0 ? (
                  <p className={styles.emptyText}>No field tasks currently assigned.</p>
                ) : (
                  <div className={styles.listStack}>
                    {myTasks.map((task) => {
                      const isDone = task.status === 'DONE';
                      const isPendingReview =
                        task.status === 'PENDING_VERIFICATION' ||
                        task.verificationStatus === 'pending';
                      const isRejected = task.verificationStatus === 'rejected';
                      const proofThumb = withProofAuthToken(task.proofUrl);

                      if (requiresProofGate) {
                        return (
                          <div key={task.id} className={styles.proofTaskCard}>
                            <div className={styles.proofTaskHead}>
                              <div>
                                <p className={styles.taskTitle}>{task.title}</p>
                                <p className={styles.taskMeta}>
                                  {humanizeEnum(task.phase)}
                                  {task.zoneName ? ` · ${task.zoneName}` : ''}
                                </p>
                              </div>
                              {task.overdue && !isPendingReview && (
                                <SeverityBadge level="BREACH" label="Overdue" />
                              )}
                            </div>

                            {isRejected && task.rejectionReason && (
                              <div className={styles.proofRejectBox} role="status">
                                Rejected: {task.rejectionReason}
                              </div>
                            )}

                            {isPendingReview ? (
                              <div className={styles.proofPendingRow}>
                                <span>Awaiting Zone Lead Verification</span>
                                {proofThumb && (
                                  <img
                                    src={proofThumb}
                                    alt={`Submitted proof for ${task.title}`}
                                    className={styles.proofMiniThumb}
                                  />
                                )}
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setProofErrorMsg(null);
                                  setProofModalTask(task);
                                }}
                                className={styles.proofActionBtn}
                              >
                                <Camera size={15} aria-hidden="true" />
                                <span>{isRejected ? 'Re-upload Proof' : 'Upload Proof to Complete'}</span>
                              </button>
                            )}
                          </div>
                        );
                      }

                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => void handleToggleTask(task)}
                          className={`${styles.taskItem} ${isDone ? styles.taskItemDone : ''}`}
                        >
                          <div className={styles.taskLeft}>
                            {isDone ? (
                              <CheckSquare size={18} style={{ color: 'var(--status-ok-text)', flexShrink: 0 }} aria-hidden="true" />
                            ) : (
                              <Square size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} aria-hidden="true" />
                            )}
                            <div>
                              <p className={`${styles.taskTitle} ${isDone ? styles.taskTitleDone : ''}`}>
                                {task.title}
                              </p>
                              <p className={styles.taskMeta}>
                                {humanizeEnum(task.phase)}
                                {task.zoneName ? ` · ${task.zoneName}` : ''}
                              </p>
                            </div>
                          </div>
                          {task.overdue && !isDone && (
                            <SeverityBadge level="BREACH" label="Overdue" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {canOpenCommand && (
                <section className={styles.card} aria-label="Pending Verification">
                  <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>
                      <Shield size={16} aria-hidden="true" />
                      <span>Pending Verification</span>
                    </h2>
                    <span className={styles.countPill} aria-live="polite">
                      {pendingVerificationTasks.length}
                    </span>
                  </div>
                  <VerificationQueue
                    tasks={pendingVerificationTasks}
                    onVerify={handleVerifyTask}
                  />
                </section>
              )}

              <section className={styles.card} aria-label="Live zone incidents">
                <div className={styles.sectionHeader}>
                  <h2 className={styles.sectionTitle}>
                    <AlertOctagon size={16} aria-hidden="true" />
                    <span>Active Field Incidents</span>
                  </h2>
                  <span className={styles.countPill} aria-live="polite">
                    {myIncidents.length}
                  </span>
                </div>

                {loading ? (
                  <div className={uiStyles.skeleton} style={{ height: 84 }} />
                ) : myIncidents.length === 0 ? (
                  <p className={styles.emptyText}>No open incidents in your zone.</p>
                ) : (
                  <div className={styles.listStack}>
                    {myIncidents.map((inc) => (
                      <div key={inc.id} className={styles.incidentRow}>
                        <div className={styles.incidentTop}>
                          <SeverityBadge level={inc.severity} />
                          <span className={styles.incidentMeta}>{humanizeEnum(inc.status)}</span>
                        </div>
                        <p className={styles.incidentTitle}>{inc.title}</p>
                        <div className={styles.incidentMeta}>
                          {inc.zoneName} · {humanizeEnum(inc.type)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </motion.div>
          )}

          {activeTab === 'report' && (
            <motion.form
              key="report"
              onSubmit={handleSubmitIncident}
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={
                !shouldReduceMotion && crowdErrorShake
                  ? { opacity: 1, ...SHAKE_ANIMATION }
                  : { opacity: 1, y: 0 }
              }
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: SMOOTH_EASE }}
              className={styles.card}
            >
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>Dispatch New Incident</h2>
                {photoDraft && (
                  <span className={styles.countPill}>1 Photo Attached</span>
                )}
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="field-zone" className={styles.fieldLabel}>
                  Zone
                </label>
                <div className={styles.zoneRow}>
                  <select
                    id="field-zone"
                    value={incZoneId}
                    onChange={(e) => setIncZoneId(e.target.value)}
                    className={styles.outdoorSelect}
                    required
                  >
                    {zones.map((z) => (
                      <option key={z.zoneId} value={z.zoneId}>
                        {z.zoneName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleDetectZone}
                    className={styles.gpsBtn}
                    title="Auto-detect nearest zone via GPS"
                  >
                    <MapPin size={15} aria-hidden="true" />
                    <span>GPS</span>
                  </button>
                </div>
              </div>

              <div className={styles.formGroup}>
                <span className={styles.fieldLabel}>Incident Category</span>
                <div className={styles.typeGrid} role="radiogroup" aria-label="Incident category">
                  {INCIDENT_TYPE_OPTIONS.map(({ type, label, Icon }) => {
                    const active = incType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setIncType(type)}
                        className={`${styles.typeBtn} ${active ? styles.typeBtnActive : ''}`}
                      >
                        <Icon size={17} aria-hidden />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.formGroup}>
                <span className={styles.fieldLabel}>Severity</span>
                <div className={styles.sevRow} role="radiogroup" aria-label="Severity">
                  {(['SEV1', 'SEV2', 'SEV3'] as Severity[]).map((sev) => {
                    const active = incSeverity === sev;
                    const activeCls =
                      active && sev === 'SEV1'
                        ? styles.sevBtnSev1Active
                        : active && sev === 'SEV2'
                        ? styles.sevBtnSev2Active
                        : active && sev === 'SEV3'
                        ? styles.sevBtnSev3Active
                        : '';
                    return (
                      <button
                        key={sev}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setIncSeverity(sev)}
                        className={`${styles.sevBtn} ${activeCls}`}
                      >
                        {sev}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="field-title" className={styles.fieldLabel}>
                  Title / Summary
                </label>
                <input
                  ref={titleInputRef}
                  id="field-title"
                  type="text"
                  required
                  value={incTitle}
                  onChange={(e) => setIncTitle(e.target.value)}
                  placeholder="Short operational summary..."
                  className={styles.outdoorInput}
                />
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="field-desc" className={styles.fieldLabel}>
                  Location Details & Action Needed
                </label>
                <textarea
                  id="field-desc"
                  value={incDesc}
                  onChange={(e) => setIncDesc(e.target.value)}
                  placeholder="Nearest gate, headcount, medical aid or security needed..."
                  className={styles.outdoorTextarea}
                />
              </div>

              <div className={styles.photoBox}>
                {photoDraft ? (
                  <>
                    <div className={styles.photoPreviewRow}>
                      {photoDraft.dataUrl && (
                        <img
                          src={photoDraft.dataUrl}
                          alt="Attached field snapshot"
                          className={styles.photoThumb}
                        />
                      )}
                      <div className={styles.photoMeta}>
                        <p className={styles.photoName}>{photoDraft.name}</p>
                        <p className={styles.photoSize}>
                          {Math.max(1, Math.round(photoDraft.sizeBytes / 1024))} KB · Cached offline
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleClearPhoto}
                      className={styles.headerActionBtn}
                      aria-label="Remove attached photo"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className={styles.emptyText}>Attach scene photo (cached locally)</span>
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className={styles.headerActionBtn}
                    >
                      <Camera size={14} aria-hidden="true" />
                      <span>Attach</span>
                    </button>
                  </>
                )}
              </div>

              <button type="submit" className={styles.primaryCta}>
                {en.field.submitIncident}
              </button>
            </motion.form>
          )}

          {activeTab === 'crowd' && canSubmitCrowd && (
            <motion.form
              key="crowd"
              onSubmit={handleSaveCrowdReading}
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={
                !shouldReduceMotion && crowdErrorShake
                  ? { opacity: 1, ...SHAKE_ANIMATION }
                  : { opacity: 1, y: 0 }
              }
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: SMOOTH_EASE }}
              className={styles.card}
            >
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>Zone Headcount Update</h2>
                {crowdSavedAt && (
                  <span className={styles.incidentMeta}>
                    Last: {formatISTTimeOnly(crowdSavedAt)}
                  </span>
                )}
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="crowd-zone" className={styles.fieldLabel}>
                  Zone
                </label>
                <select
                  id="crowd-zone"
                  value={crowdZoneId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setCrowdZoneId(nextId);
                    const found = zones.find((z) => z.zoneId === nextId);
                    if (found) {
                      setCrowdCount(found.count);
                      setCrowdSavedAt(found.lastReadingAt);
                    }
                  }}
                  className={styles.outdoorSelect}
                >
                  {zones.map((z) => (
                    <option key={z.zoneId} value={z.zoneId}>
                      {z.zoneName} (Cap {z.capacity.toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="crowd-count-input" className={styles.fieldLabel}>
                  Estimated Headcount
                </label>
                <input
                  id="crowd-count-input"
                  type="number"
                  min={0}
                  value={crowdCount}
                  onChange={(e) => setCrowdCount(Math.max(0, Number(e.target.value) || 0))}
                  className={styles.outdoorInput}
                />
              </div>

              <div className={styles.stepperGrid}>
                {[-50, -10, 10, 50].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() => setCrowdCount((c) => Math.max(0, c + delta))}
                    className={styles.stepperBtn}
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </button>
                ))}
              </div>

              {crowdStatusMsg && (
                <div className={uiStyles.bannerOk} role="status" aria-live="polite">
                  <span>{crowdStatusMsg}</span>
                </div>
              )}

              <button type="submit" className={styles.primaryCta}>
                {en.field.saveReading}
              </button>
            </motion.form>
          )}
        </AnimatePresence>
      </main>

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePhotoSelected}
        className={styles.srOnlyInput}
        aria-label="Upload scene photo"
      />

      <nav
        className={`${styles.bottomBar} ${canOpenCommand ? styles.bottomBarFloating : ''}`}
        aria-label="Thumb-zone quick actions"
      >
        <div className={styles.bottomBarInner}>
          <motion.button
            type="button"
            whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
            transition={{ duration: 0.14 }}
            onClick={openReportFlow}
            className={`${styles.thumbAction} ${styles.thumbActionPrimary}`}
          >
            <AlertCircle size={16} aria-hidden="true" />
            <span>Log Incident</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
            transition={{ duration: 0.14 }}
            onClick={handleBottomUpdateStatus}
            className={styles.thumbAction}
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span>Update Status</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
            transition={{ duration: 0.14 }}
            onClick={() => photoInputRef.current?.click()}
            className={styles.thumbAction}
          >
            <Camera size={16} aria-hidden="true" />
            <span>Upload Photo</span>
          </motion.button>
        </div>
      </nav>
      <ProofUploadModal
        task={proofModalTask}
        submitting={proofSubmitting}
        errorMsg={proofErrorMsg}
        onClose={() => {
          if (!proofSubmitting) setProofModalTask(null);
        }}
        onSubmit={handleSubmitProof}
      />
    </div>
  );
}
