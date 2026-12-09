"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { CommandCenterSnapshot, ResourceType } from "@/lib/types";

export interface OperatorProfileInfo {
  id: string;
  phone: string;
  full_name: string;
  role: string;
}

export function useCommandCenter() {
  const router = useRouter();
  const supabase = useRef(createClient()).current;

  const [snapshot, setSnapshot] = useState<CommandCenterSnapshot | null>(null);
  const [operatorProfile, setOperatorProfile] =
    useState<OperatorProfileInfo | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    let es: EventSource | null = null;
    let sseTimer: ReturnType<typeof setTimeout> | null = null;
    const controller = new AbortController();

    const startSseAfterWindowLoad = () => {
      const openStream = () => {
        if (!mounted || es) return;
        sseTimer = setTimeout(() => {
          if (!mounted || es) return;
          es = new EventSource("/api/stream");
          es.onopen = () => {
            if (mounted) setSseConnected(true);
          };
          es.onmessage = (ev) => {
            if (!mounted) return;
            try {
              const data = JSON.parse(ev.data) as CommandCenterSnapshot;
              if (data?.simulation) {
                setSnapshot(data);
                setSseConnected(true);
              }
            } catch {
              // Ignore malformed frame
            }
          };
          es.onerror = () => {
            if (mounted) setSseConnected(false);
          };
        }, 120);
      };

      if (document.readyState === "complete") {
        openStream();
      } else {
        window.addEventListener("load", openStream, { once: true });
      }
    };

    Promise.all([
      fetch("/api/auth/profile", { signal: controller.signal })
        .then(async (res) => {
          if (res.status === 401) {
            window.location.assign("/login");
            return null;
          }
          return res.json();
        })
        .catch(() => null),
      fetch("/api/state", { signal: controller.signal })
        .then(async (res) => {
          if (res.status === 401) {
            window.location.assign("/login");
            return null;
          }
          return res.json();
        })
        .catch(() => null),
    ]).then(([profData, stateData]) => {
      if (!mounted) return;
      if (profData?.needsProfile) {
        window.location.assign("/login");
        return;
      }
      if (profData?.profile) setOperatorProfile(profData.profile);
      if (stateData?.simulation) setSnapshot(stateData as CommandCenterSnapshot);
      startSseAfterWindowLoad();
    });

    const handleBeforeUnload = () => {
      es?.close();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      mounted = false;
      controller.abort();
      if (sseTimer) clearTimeout(sseTimer);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      es?.close();
    };
  }, []);

  const postAction = useCallback(
    async (url: string, body: Record<string, unknown>, key: string) => {
      setBusyAction(key);
      setActionError(null);
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.status === 401) {
          router.replace("/login");
          return null;
        }
        if (res.ok) {
          const updated = (await res.json()) as CommandCenterSnapshot;
          if (updated?.simulation) setSnapshot(updated);
          return updated;
        } else {
          const err = await res.json().catch(() => ({}));
          setActionError(err.error || "Action blocked by security policy.");
        }
      } finally {
        setBusyAction(null);
      }
      return null;
    },
    [router]
  );

  const toggleRun = useCallback(() => {
    if (!snapshot) return;
    postAction(
      "/api/simulation",
      { isRunning: !snapshot.simulation.isRunning },
      "sim"
    );
  }, [snapshot, postAction]);

  const setSpeed = useCallback(
    (speedMultiplier: number) => {
      postAction("/api/simulation", { speedMultiplier }, "sim");
    },
    [postAction]
  );

  const stepTick = useCallback(() => {
    postAction("/api/simulation", { action: "step" }, "sim");
  }, [postAction]);

  const switchScenario = useCallback(
    (scenarioKey: string) => {
      postAction("/api/simulation", { scenarioKey }, "sim");
    },
    [postAction]
  );

  const resetDemo = useCallback(() => {
    if (!snapshot) return;
    postAction(
      "/api/simulation",
      { scenarioKey: snapshot.simulation.scenarioKey },
      "sim"
    );
  }, [snapshot, postAction]);

  const injectChaos = useCallback(
    (chaosType: string) => {
      postAction("/api/chaos", { chaosType }, "chaos");
    },
    [postAction]
  );

  const resolveHitl = useCallback(
    (orderId: string, decision: "APPROVE" | "OVERRIDE") => {
      postAction("/api/hitl", { orderId, decision }, "hitl");
    },
    [postAction]
  );

  const createManualDispatch = useCallback(
    (params: {
      supplierId: string;
      reliefZoneId: string;
      resourceType: ResourceType;
      quantity: number;
    }) => {
      return postAction("/api/dispatch", params, "dispatch");
    },
    [postAction]
  );

  const useGpsLocation = useCallback(() => {
    setLocationError(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError("Browser GPS unavailable");
      return;
    }
    setBusyAction("location");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch("/api/location", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            }),
          });
          if (res.ok) {
            const updated = (await res.json()) as CommandCenterSnapshot;
            if (updated?.simulation) setSnapshot(updated);
          } else {
            const err = await res.json().catch(() => ({}));
            setLocationError(err.error || "Failed to apply GPS location");
          }
        } finally {
          setBusyAction(null);
        }
      },
      (err) => {
        setBusyAction(null);
        setLocationError(
          err.code === 1
            ? "Location permission denied — enter a city name"
            : "Unable to acquire GPS fix"
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  const searchLocation = useCallback(async (query: string) => {
    setLocationError(null);
    setBusyAction("location");
    try {
      const res = await fetch("/api/location", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      if (res.ok) {
        const updated = (await res.json()) as CommandCenterSnapshot;
        if (updated?.simulation) setSnapshot(updated);
      } else {
        const err = await res.json().catch(() => ({}));
        setLocationError(err.error || "Location not found");
      }
    } finally {
      setBusyAction(null);
    }
  }, []);

  const logout = useCallback(async () => {
    await Promise.allSettled([
      supabase.auth.signOut(),
      fetch("/api/auth/demo-login", { method: "DELETE" }),
    ]);
    router.replace("/login");
    router.refresh();
  }, [supabase, router]);

  return {
    snapshot,
    operatorProfile,
    sseConnected,
    busyAction,
    locationError,
    actionError,
    clearActionError: () => setActionError(null),
    toggleRun,
    setSpeed,
    stepTick,
    switchScenario,
    resetDemo,
    injectChaos,
    resolveHitl,
    createManualDispatch,
    useGpsLocation,
    searchLocation,
    logout,
  };
}
