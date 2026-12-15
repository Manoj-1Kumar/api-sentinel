import { io } from "socket.io-client";
import { API_ORIGIN } from "./api";

let socketInstance = null;

export const connectSocket = (token) => {
  if (!token) {
    disconnectSocket();
    return null;
  }

  if (socketInstance) {
    const currentToken = socketInstance.auth?.token;
    if (currentToken === token) {
      if (!socketInstance.connected) {
        socketInstance.connect();
      }
      return socketInstance;
    }
    socketInstance.disconnect();
    socketInstance = null;
  }

  socketInstance = io(API_ORIGIN, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
  });

  return socketInstance;
};

export const disconnectSocket = () => {
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
  }
};

export const getSocket = () => socketInstance;
