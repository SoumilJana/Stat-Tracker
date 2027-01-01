import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import Matches from '../Matches';
import { supabase } from '../../lib/supabase';
import { BrowserRouter } from 'react-router-dom';

// Mock react-router-dom navigate
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Mock AuthContext
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: { id: 'admin-1', role: 'admin', username: 'admin' },
  }),
}));

// Mock ToastContext
vi.mock('../../contexts/ToastContext', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

// Mock ConfirmContext
vi.mock('../../contexts/ConfirmContext', () => ({
  useConfirm: () => vi.fn().mockResolvedValue(true),
}));

// Mock Supabase
vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
  },
}));

describe('Empirical Adversarial Tests: Milestone 4 Matches & Dashboard Display', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. Matches.tsx — Backward Compatibility & Mode Tag Stress-Testing', () => {
    it('STRESS-TEST: STANDARD mode sessions (SCHEDULED, IN_PROGRESS, COMPLETED) never display "7v7 Special"', async () => {
      const mockSessions = [
        {
          id: 'std-sched',
          date: '2026-11-06T18:00:00Z',
          mode: 'STANDARD',
          status: 'SCHEDULED',
          location: 'Field Standard 1',
          teams: [{ id: 't1', name: 'Team A' }, { id: 't2', name: 'Team B' }],
          events: [],
        },
        {
          id: 'std-live',
          date: '2026-11-06T19:00:00Z',
          mode: 'STANDARD',
          status: 'IN_PROGRESS',
          location: 'Field Standard 2',
          teams: [{ id: 't1', name: 'Team A' }, { id: 't2', name: 'Team B' }],
          events: [],
        },
        {
          id: 'std-done',
          date: '2026-11-05T18:00:00Z',
          mode: 'STANDARD',
          status: 'COMPLETED',
          location: 'Field Standard 3',
          teams: [{ id: 't1', name: 'Team A' }, { id: 't2', name: 'Team B' }],
          events: [{ team_id: 't1', event_type: 'GOAL' }],
        },
      ];

      vi.mocked(supabase.from).mockReturnValue({
        select: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({ data: mockSessions, error: null }),
        }),
      } as any);

      render(
        <BrowserRouter>
          <Matches />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Field Standard 1')).toBeInTheDocument();
      });

      expect(screen.queryByText(/7v7 Special/i)).not.toBeInTheDocument();
    });

    it('STRESS-TEST: WINNER_STAYS mode sessions (SCHEDULED, IN_PROGRESS, COMPLETED) never display "7v7 Special"', async () => {
      const mockSessions = [
        {
          id: 'ws-sched',
          date: '2026-11-06T18:00:00Z',
          mode: 'WINNER_STAYS',
          status: 'SCHEDULED',
          location: 'Field WS 1',
          teams: [{ id: 't1', name: 'Team A' }, { id: 't2', name: 'Team B' }, { id: 't3', name: 'Team C' }],
          events: [],
        },
        {
          id: 'ws-live',
          date: '2026-11-06T19:00:00Z',
          mode: 'WINNER_STAYS',
          status: 'IN_PROGRESS',
          location: 'Field WS 2',
          teams: [{ id: 't1', name: 'Team A' }, { id: 't2', name: 'Team B' }, { id: 't3', name: 'Team C' }],
          events: [],
        },
        {
          id: 'ws-done',
          date: '2026-11-05T18:00:00Z',
          mode: 'WINNER_STAYS',
          status: 'COMPLETED',
          location: 'Field WS 3',
          teams: [{ id: 't1', name: 'Team A' }, { id: 't2', name: 'Team B' }, { id: 't3', name: 'Team C' }],
          events: [],
        },
      ];

      vi.mocked(supabase.from).mockReturnValue({
        select: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({ data: mockSessions, error: null }),
        }),
      } as any);

      render(
        <BrowserRouter>
          <Matches />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Field WS 1')).toBeInTheDocument();
      });

      expect(screen.queryByText(/7v7 Special/i)).not.toBeInTheDocument();
    });

    it('STRESS-TEST: Unknown, undefined, or malformed mode values never render "7v7 Special"', async () => {
      const mockSessions = [
        {
          id: 's-undef',
          date: '2026-11-06T18:00:00Z',
          mode: undefined,
          status: 'SCHEDULED',
          location: 'Field Undef',
          teams: [{ id: 't1', name: 'Team A' }, { id: 't2', name: 'Team B' }],
          events: [],
        },
        {
          id: 's-null',
          date: '2026-11-06T18:00:00Z',
          mode: null,
          status: 'SCHEDULED',
          location: 'Field Null',
          teams: [{ id: 't1', name: 'Team A' }, { id: 't2', name: 'Team B' }],
          events: [],
        },
        {
          id: 's-partial',
          date: '2026-11-06T18:00:00Z',
          mode: '7V7',
          status: 'SCHEDULED',
          location: 'Field Partial',
          teams: [{ id: 't1', name: 'Team A' }, { id: 't2', name: 'Team B' }],
          events: [],
        },
      ];

      vi.mocked(supabase.from).mockReturnValue({
        select: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({ data: mockSessions, error: null }),
        }),
      } as any);

      render(
        <BrowserRouter>
          <Matches />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Field Undef')).toBeInTheDocument();
      });

      expect(screen.queryByText(/7v7 Special/i)).not.toBeInTheDocument();
    });

    it('STRESS-TEST: In a mixed list of sessions, only SPECIAL_7V7 sessions render the badge', async () => {
      const mockSessions = [
        {
          id: 's-std',
          date: '2026-11-06T18:00:00Z',
          mode: 'STANDARD',
          status: 'SCHEDULED',
          location: 'Std Arena',
          teams: [{ id: 't1', name: 'Team A' }, { id: 't2', name: 'Team B' }],
          events: [],
        },
        {
          id: 's-7v7',
          date: '2026-11-06T19:00:00Z',
          mode: 'SPECIAL_7V7',
          status: 'SCHEDULED',
          location: 'Special Arena',
          teams: [{ id: 't1', name: 'Team A' }, { id: 't2', name: 'Team B' }],
          events: [],
        },
        {
          id: 's-ws',
          date: '2026-11-06T20:00:00Z',
          mode: 'WINNER_STAYS',
          status: 'SCHEDULED',
          location: 'WS Arena',
          teams: [{ id: 't1', name: 'Team A' }, { id: 't2', name: 'Team B' }, { id: 't3', name: 'Team C' }],
          events: [],
        },
      ];

      vi.mocked(supabase.from).mockReturnValue({
        select: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({ data: mockSessions, error: null }),
        }),
      } as any);

      render(
        <BrowserRouter>
          <Matches />
        </BrowserRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Special Arena')).toBeInTheDocument();
      });

      const badges = screen.getAllByText('7v7 Special');
      expect(badges).toHaveLength(1);
    });
  });
});
