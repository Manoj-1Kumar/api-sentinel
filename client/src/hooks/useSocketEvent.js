import { useEffect } from "react";
import { useAuth } from "./useAuth";

export function useSocketEvent(eventName, handler) {
  const { socket } = useAuth();

  useEffect(() => {
    if (!socket || !eventName || typeof handler !== "function") {
      return undefined;
    }

    socket.on(eventName, handler);
    return () => {
      socket.off(eventName, handler);
    };
  }, [socket, eventName, handler]);
}
