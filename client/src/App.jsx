import { useCallback, useEffect, useState } from "react";
import { clearStoredToken, getMe } from "./lib/api.js";
import AuthGate from "./components/AuthGate.jsx";
import ChatWorkspace from "./components/ChatWorkspace.jsx";

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [authNotice, setAuthNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function checkAuth() {
      const me = await getMe();
      if (active) {
        setUser(me);
        setCheckingSession(false);
      }
    }
    checkAuth();
    return () => {
      active = false;
    };
  }, []);

  const handleSessionLost = useCallback((reason) => {
    clearStoredToken();
    setUser(null);
    setAuthNotice(reason);
  }, []);

  const handleLoggedOut = useCallback(() => {
    clearStoredToken();
    setUser(null);
    setAuthNotice("");
  }, []);

  if (checkingSession) {
    return <div className="boot-screen">Verifying session...</div>;
  }

  if (!user) {
    return (
      <AuthGate
        initialError={authNotice}
        onAuthenticated={(loggedInUser) => {
          setAuthNotice("");
          setUser(loggedInUser);
        }}
      />
    );
  }

  return (
    <ChatWorkspace
      user={user}
      onSessionLost={handleSessionLost}
      onLoggedOut={handleLoggedOut}
    />
  );
}
