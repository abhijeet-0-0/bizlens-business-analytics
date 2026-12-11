import { useEffect, useState } from "react";
import { get, message } from "./api";
import { useWorkspace } from "../context/Workspace";

export function useData(path, params = {}, enabled = true) {
  const { revision } = useWorkspace();
  const [state, setState] = useState({ data: null, loading: true, error: "" });
  const [generation, setGeneration] = useState(0);
  const key = JSON.stringify(params);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setState((previous) => ({ ...previous, loading: true, error: "" }));
    get(path, JSON.parse(key), controller.signal)
      .then((data) => setState({ data, loading: false, error: "" }))
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({ data: null, loading: false, error: message(error) });
      });
    return () => controller.abort();
  }, [path, key, enabled, revision, generation]);
  return { ...state, reload: () => setGeneration((value) => value + 1) };
}
