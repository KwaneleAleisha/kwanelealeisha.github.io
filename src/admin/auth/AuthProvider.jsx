
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  authApi,
  clearCsrfToken,
  getCsrfToken,
  setCsrfToken,
} from "../api/client";
import { AuthContext } from "./auth-context";

const ticketExchanges = new Map();

function exchangeOnce(ticket) {
  if (!ticketExchanges.has(ticket)) {
    const exchange = authApi
      .exchangeTicket(ticket)
      .finally(() => ticketExchanges.delete(ticket));

    ticketExchanges.set(ticket, exchange);
  }

  return ticketExchanges.get(ticket);
}

function removeLoginTicket() {
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${window.location.search}`,
  );
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const started = useRef(false);
  const navigate = useNavigate();

  const validate = useCallback(async () => {
    try {
      const session = await authApi.getSession();

      setUser(session);
      setStatus("authenticated");

      return session;
    } catch (requestError) {
      if (requestError.status === 401) {
        setUser(null);
        setStatus("anonymous");

        return null;
      }

      setStatus("error");
      setError(requestError.message);

      return null;
    }
  }, []);

  useEffect(() => {
    if (started.current) return undefined;

    started.current = true;

    const hash = new URLSearchParams(
      window.location.hash.replace(/^#/, ""),
    );

    const ticket = hash.get("login_ticket");

    async function initialize() {
      try {
        if (ticket) {
          const result = await exchangeOnce(ticket);

          setCsrfToken(result.csrfToken);
          removeLoginTicket();
        }

        const session = await validate();

        if (session) {
          if (!getCsrfToken()) {
            const recovered = await authApi.recoverCsrfToken();

            setCsrfToken(recovered.csrfToken);
          }

          if (ticket) {
            navigate("/admin", { replace: true });
          }
        }
      } catch (requestError) {
        removeLoginTicket();
        setStatus("error");
        setError(
          requestError.message ||
            "Authentication could not be completed.",
        );
      }
    }

    initialize();
  }, [validate, navigate]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (requestError) {
      clearCsrfToken();
      setUser(null);
      setStatus("anonymous");

      throw requestError;
    } finally {
      clearCsrfToken();
      setUser(null);
      setStatus("anonymous");
    }
  }, []);

  const value = useMemo(
    () => ({ user, status, error, validate, logout }),
    [user, status, error, validate, logout],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
