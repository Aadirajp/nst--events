import { apiClient } from '../infrastructure/api';
import { useAuthStore } from '../store/auth';

export interface OfflineAttendanceRecord {
  userId?: string;
  sessionId: string;
  totpToken: string;
  location: {
    lat: number;
    lng: number;
    accuracy: number;
    mocked: boolean;
  };
  device: {
    id: string;
    os: string;
  };
  timestamp: string;
  offlineSeq?: number;
}

export interface SyncResult {
  processed: number;
  skipped: number;
  errors: Array<{ recordId?: string; error: string }>;
}

// TODO (Phase 6): Wire into offline sync lifecycle once approved.
export async function batchSyncOfflineAttendance(records: OfflineAttendanceRecord[]): Promise<SyncResult> {
  const result: SyncResult = { processed: 0, skipped: 0, errors: [] };
  const CHUNK_SIZE = 1000;
  const fallbackUserId = useAuthStore.getState().userId;

  for (let i = 0; i < records.length; i += CHUNK_SIZE) {
    const chunk = records.slice(i, i + CHUNK_SIZE);

    // Map to expected flat snake_case format for POST /v1/attendance/sync-offline
    const mappedRecords = [];
    for (const r of chunk) {
      const userId = r.userId ?? fallbackUserId;
      if (!userId) {
        result.skipped++;
        result.errors.push({ error: 'Missing userId for offline attendance record' });
        continue;
      }
      mappedRecords.push({
        user_id: userId,
        session_id: r.sessionId,
        scanned_token: r.totpToken,
        scan_timestamp: r.timestamp,
        device_id: r.device.id,
        gps_lat: r.location.lat,
        gps_lng: r.location.lng,
        gps_accuracy: r.location.accuracy,
        mock_location_detected: r.location.mocked,
        ...(r.offlineSeq !== undefined ? { offline_seq: r.offlineSeq } : {}),
      });
    }

    if (mappedRecords.length === 0) {
      continue;
    }

    const payload = { records: mappedRecords };

    try {
      const response: any = await apiClient('/v1/attendance/sync-offline', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      result.processed += response.processed || 0;
      result.skipped += response.skipped || 0;
      if (response.errors && Array.isArray(response.errors)) {
        result.errors.push(...response.errors);
      }
    } catch (err: any) {
      result.errors.push({ 
        error: err.message || 'Chunk failed to sync',
      });
    }
  }

  return result;
}
