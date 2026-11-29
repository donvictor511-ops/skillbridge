import { useEffect } from "react";
import { subscribeToForegroundPush } from "./firebaseWeb";

export function ForegroundPushListener() {
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    const start = () => {
      void subscribeToForegroundPush()
        .then((stop) => {
          if (active) {
            unsubscribe?.();
            unsubscribe = stop;
          } else stop();
        })
        .catch((error: unknown) => {
          console.warn("Could not start foreground browser notifications.", error instanceof Error ? error.name : "UnknownError");
        });
    };

    start();
    window.addEventListener("skillbridge:push-enabled", start);

    return () => {
      active = false;
      window.removeEventListener("skillbridge:push-enabled", start);
      unsubscribe?.();
    };
  }, []);

  return null;
}
