import { describe, it, expect, vi, beforeEach } from 'vitest';
import { batchSyncOfflineAttendance } from '../src/lib/attendance-sync';
import { apiClient } from '../src/infrastructure/api';
import { useAuthStore } from '../src/store/auth';

vi.mock('../src/infrastructure/api', () => ({
  apiClient: vi.fn(),
}));

describe('batchSyncOfflineAttendance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ userId: '11111111-1111-4111-8111-111111111111' });
  });

  it('maps offline records to flat syncOfflineSchema payload', async () => {
    vi.mocked(apiClient).mockResolvedValueOnce({ processed: 1, skipped: 0, errors: [] });

    const res = await batchSyncOfflineAttendance([
      {
        sessionId: '22222222-2222-4222-8222-222222222222',
        totpToken: '123456',
        location: { lat: 18.52, lng: 73.85, accuracy: 8.5, mocked: false },
        device: { id: 'device-abc', os: 'android' },
        timestamp: '2026-11-27T12:00:00.000Z',
        offlineSeq: 1,
      },
    ]);

    expect(apiClient).toHaveBeenCalledWith('/v1/attendance/sync-offline', {
      method: 'POST',
      body: JSON.stringify({
        records: [
          {
            user_id: '11111111-1111-4111-8111-111111111111',
            session_id: '22222222-2222-4222-8222-222222222222',
            scanned_token: '123456',
            scan_timestamp: '2026-11-27T12:00:00.000Z',
            device_id: 'device-abc',
            gps_lat: 18.52,
            gps_lng: 73.85,
            gps_accuracy: 8.5,
            mock_location_detected: false,
            offline_seq: 1,
          },
        ],
      }),
    });
    expect(res).toEqual({ processed: 1, skipped: 0, errors: [] });
  });

  it('skips records when no userId is available', async () => {
    useAuthStore.setState({ userId: null });

    const res = await batchSyncOfflineAttendance([
      {
        sessionId: '22222222-2222-4222-8222-222222222222',
        totpToken: '123456',
        location: { lat: 18.52, lng: 73.85, accuracy: 8.5, mocked: false },
        device: { id: 'device-abc', os: 'android' },
        timestamp: '2026-11-27T12:00:00.000Z',
      },
    ]);

    expect(apiClient).not.toHaveBeenCalled();
    expect(res).toEqual({
      processed: 0,
      skipped: 1,
      errors: [{ error: 'Missing userId for offline attendance record' }],
    });
  });
});

