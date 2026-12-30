"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Loads a server action result again whenever `key` changes. A slow, older answer never replaces a newer one. */
export function useOfficeData<T>(load: () => Promise<{ data: T | null; error: string }>, key: string) {
  const [state, setState] = useState<{ data: T | null; error: string; loading: boolean }>({
    data: null,
    error: "",
    loading: true,
  });
  const latest = useRef(0);
  const loader = useRef(load);
  loader.current = load;

  const reload = useCallback(async () => {
    const id = ++latest.current;
    setState((prev) => ({ ...prev, loading: true }));
    let result: { data: T | null; error: string };
    try {
      result = await loader.current();
    } catch {
      result = { data: null, error: "Could not connect. Please check your internet and try again." };
    }
    if (id === latest.current) setState({ ...result, loading: false });
  }, []);

  useEffect(() => {
    void reload();
  }, [key, reload]);

  return { ...state, reload };
}
