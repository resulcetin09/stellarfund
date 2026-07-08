import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchDonations,
  getCampaign,
  type Campaign,
  type DonationEvent,
} from "../lib/stellar";

const POLL_MS = 5000;

export interface CampaignData {
  campaign: Campaign | null;
  donations: DonationEvent[];
  loading: boolean;
  error: string | null;
  /** Bumps every time a brand-new donation is observed (drives the 3D burst). */
  pulse: number;
  refresh: () => void;
}

export function useCampaign(): CampaignData {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [donations, setDonations] = useState<DonationEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pulse, setPulse] = useState(0);

  const cursor = useRef<number>(0);
  const seen = useRef<Set<string>>(new Set());
  const firstEvents = useRef(true);

  const loadState = useCallback(async () => {
    try {
      const c = await getCampaign();
      setCampaign(c);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to read campaign.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadEvents = useCallback(async () => {
    const { events, latestLedger } = await fetchDonations(cursor.current || undefined);
    if (latestLedger) cursor.current = latestLedger + 1;

    const fresh = events.filter((e) => !seen.current.has(e.id));
    if (fresh.length === 0) return;
    fresh.forEach((e) => seen.current.add(e.id));

    setDonations((prev) =>
      [...fresh, ...prev].sort((a, b) => b.ledger - a.ledger).slice(0, 30),
    );

    // Don't fire the celebration burst for the initial backfill.
    if (!firstEvents.current) setPulse((p) => p + 1);
    firstEvents.current = false;
  }, []);

  const refresh = useCallback(() => {
    void loadState();
    void loadEvents();
  }, [loadState, loadEvents]);

  useEffect(() => {
    void loadState();
    void loadEvents();
    const id = setInterval(() => {
      void loadState();
      void loadEvents();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [loadState, loadEvents]);

  return { campaign, donations, loading, error, pulse, refresh };
}
