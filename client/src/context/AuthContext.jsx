import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AuthContext } from "./authContextObject";
import { authService } from "../services/authService";
import {
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from "../services/api";
import { connectSocket, disconnectSocket } from "../services/socket";

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));
  const [socket, setSocket] = useState(null);
  const [socketStatus, setSocketStatus] = useState("disconnected");

  const logout = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
    disconnectSocket();
    setSocket(null);
    setSocketStatus("disconnected");
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Verify stored token on initial mount or when token changes
  useEffect(() => {
    let active = true;

    if (!token) {
      disconnectSocket();
      return () => {
        active = false;
      };
    }

    (async () => {
      try {
        const data = await authService.getMe();
        if (!active) return;
        setUser(data.user);

        setSocketStatus("connecting");
        const activeSocket = connectSocket(token);
        setSocket(activeSocket);
      } catch {
        if (!active) return;
        setStoredToken(null);
        setToken(null);
        setUser(null);
        disconnectSocket();
        setSocket(null);
        setSocketStatus("disconnected");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [token]);

  // Track Socket.IO connection lifecycle
  useEffect(() => {
    if (!socket) {
      return undefined;
    }

    const handleConnect = () => setSocketStatus("connected");
    const handleDisconnect = () => setSocketStatus("disconnected");
    const handleConnectError = () => setSocketStatus("error");

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
    };
  }, [socket]);

  const login = useCallback(async (credentials) => {
    const data = await authService.login(credentials);
    setStoredToken(data.token);
    setUser(data.user);
    setToken(data.token);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await authService.register(payload);
    setStoredToken(data.token);
    setUser(data.user);
    setToken(data.token);
    return data;
  }, []);

  const refreshUser = useCallback(async () => {
    const data = await authService.getMe();
    setUser(data.user);
    return data.user;
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user && token),
      socket,
      socketStatus: socket ? socketStatus : "disconnected",
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, token, loading, socket, socketStatus, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
