import { useState } from "react";
import { API_BASE, loginUser, signupUser } from "../lib/api.js";

export default function AuthGate({ initialError = "", onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [error, setError] = useState(initialError);
  const [submitting, setSubmitting] = useState(false);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [signupUsername, setSignupUsername] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");

  function switchMode(nextMode) {
    setError("");
    setMode(nextMode);
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await loginUser({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      setLoginPassword("");
      onAuthenticated(user);
    } catch (err) {
      setError(err.message || "Network error connecting to server.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignupSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await signupUser({
        username: signupUsername.trim(),
        email: signupEmail.trim(),
        password: signupPassword,
      });
      setSignupPassword("");
      onAuthenticated(user);
    } catch (err) {
      setError(err.message || "Network error connecting to server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="brand">
          <span className="brand-dot" />
          <h1>Secure Connect</h1>
        </div>
        <p className="subtitle">
          Sign in or create an account to access authenticated real-time chat.
        </p>

        <div className="tabs">
          <button
            type="button"
            className={`tab-btn ${mode === "login" ? "active" : ""}`}
            onClick={() => switchMode("login")}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === "signup" ? "active" : ""}`}
            onClick={() => switchMode("signup")}
          >
            Sign Up
          </button>
        </div>

        {mode === "login" ? (
          <form onSubmit={handleLoginSubmit}>
            <div className="field">
              <label htmlFor="loginEmail">Email</label>
              <input
                id="loginEmail"
                type="email"
                required
                placeholder="alice@example.com"
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="loginPassword">Password</label>
              <input
                id="loginPassword"
                type="password"
                required
                placeholder="Enter password"
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
              />
            </div>
            <button className="primary-btn" type="submit" disabled={submitting}>
              {submitting ? "Signing In..." : "Sign In to Chat"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSignupSubmit}>
            <div className="field">
              <label htmlFor="signupUsername">Username</label>
              <input
                id="signupUsername"
                type="text"
                required
                placeholder="alice"
                autoComplete="username"
                value={signupUsername}
                onChange={(e) => setSignupUsername(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="signupEmail">Email</label>
              <input
                id="signupEmail"
                type="email"
                required
                placeholder="alice@example.com"
                autoComplete="email"
                value={signupEmail}
                onChange={(e) => setSignupEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="signupPassword">Password</label>
              <input
                id="signupPassword"
                type="password"
                required
                minLength={6}
                placeholder="Create password"
                autoComplete="new-password"
                value={signupPassword}
                onChange={(e) => setSignupPassword(e.target.value)}
              />
            </div>
            <button className="primary-btn" type="submit" disabled={submitting}>
              {submitting ? "Creating Account..." : "Create Account & Enter Chat"}
            </button>
          </form>
        )}

        {error && <div className="auth-error">{error}</div>}

        <div className="eval-footer">
          Lab Evaluation:{" "}
          <a className="eval-link" href={`${API_BASE}/test-chat`}>
            Open Basic Test Chat (/test-chat)
          </a>
        </div>
      </div>
    </div>
  );
}
