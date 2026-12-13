const TOKEN_STORAGE_KEY = "sc_token";

const ENV_API_URL = (import.meta.env.VITE_API_URL || "").trim().replace(/\/$/, "");
const ENV_SOCKET_URL = (import.meta.env.VITE_SOCKET_URL || "").trim().replace(/\/$/, "");

export const API_BASE =
  ENV_API_URL || (window.location.port === "4173" ? "http://localhost:5050" : "");

export const SOCKET_BASE = ENV_SOCKET_URL || API_BASE;

export function getStoredToken() {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY) || "";
}

export function setStoredToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function clearStoredToken() {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
}

function authHeaders(extra = {}) {
  const token = getStoredToken();
  const headers = { ...extra };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function getMe() {
  try {
    const res = await fetch(`${API_BASE}/api/auth/me`, {
      credentials: "include",
      headers: authHeaders(),
    });
    if (!res.ok) {
      clearStoredToken();
      return null;
    }
    return await res.json();
  } catch {
    return null;
  }
}

export async function loginUser({ email, password }) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || "Login failed");
  }
  if (data.token) {
    setStoredToken(data.token);
  }
  const user = await getMe();
  if (!user) {
    throw new Error("Could not verify session after login.");
  }
  return user;
}

export async function signupUser({ username, email, password }) {
  const signupRes = await fetch(`${API_BASE}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, email, password }),
  });
  const signupData = await signupRes.json();
  if (!signupRes.ok) {
    throw new Error(signupData.message || "Signup failed");
  }
  return loginUser({ email, password });
}

export async function logoutUser() {
  try {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: "POST",
      credentials: "include",
      headers: authHeaders({ "Content-Type": "application/json" }),
    });
  } catch {
    // Ignore network errors during logout cleanup
  } finally {
    clearStoredToken();
  }
}

export async function getRoomMessages(room) {
  const res = await fetch(
    `${API_BASE}/api/chat/messages/${encodeURIComponent(room)}`,
    {
      credentials: "include",
      headers: authHeaders(),
    }
  );
  if (!res.ok) {
    throw new Error("Unable to load message history.");
  }
  return res.json();
}
