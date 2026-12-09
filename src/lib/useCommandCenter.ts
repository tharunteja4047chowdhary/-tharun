"use client";

import { useCallback, useEffect, useState } from "react";
import { CommandCenterSnapshot, ResourceType } from "@/lib/types";

export function useCommandCenter() {
  const [snapshot, setSnapshot] = useState<CommandCenterSnapshot | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    fetch("/api/state")
      .then((res) => res.json())
      .then((data: CommandCenterSnapshot) => {
        if (mounted && data?.simulation) {
          setSnapshot(data);
        }
      })
      .catch(() => undefined);

    const es = new EventSource("/api/stream");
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

    return () => {
      mounted = false;
      es.close();
    };
  }, []);

  const postAction = useCallback(
    async (url: string, body: Record<string, unknown>, key: string) => {
      setBusyAction(key);
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.ok) {
          const updated = (await res.json()) as CommandCenterSnapshot;
          if (updated?.simulation) setSnapshot(updated);
          return updated;
        }
      } finally {
        setBusyAction(null);
      }
      return null;
    },
    []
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

  return {
    snapshot,
    sseConnected,
    busyAction,
    locationError,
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
  };
}
