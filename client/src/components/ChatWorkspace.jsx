import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  API_BASE,
  SOCKET_BASE,
  getRoomMessages,
  getStoredToken,
  logoutUser,
} from "../lib/api.js";
import Sidebar from "./Sidebar.jsx";

const DEFAULT_ROOMS = ["general", "engineering", "announcements", "random"];

export default function ChatWorkspace({ user, onSessionLost, onLoggedOut }) {
  const [rooms, setRooms] = useState(DEFAULT_ROOMS);
  const [currentRoom, setCurrentRoom] = useState("general");
  const [feedItems, setFeedItems] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [draft, setDraft] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [connState, setConnState] = useState({
    connected: false,
    dot: "",
    label: "Connecting",
  });
  const [transportNotice, setTransportNotice] = useState("");

  const socketRef = useRef(null);
  const currentRoomRef = useRef(currentRoom);
  const typingTimerRef = useRef(null);
  const feedEndRef = useRef(null);
  const messageInputRef = useRef(null);

  currentRoomRef.current = currentRoom;

  // Auto-scroll when feed updates
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [feedItems, transportNotice]);

  // Load room history & emit joinRoom when room changes
  useEffect(() => {
    let cancelled = false;
    setTypingUsers([]);

    async function loadHistory() {
      try {
        const history = await getRoomMessages(currentRoom);
        if (cancelled) return;
        if (history.length === 0) {
          setFeedItems([
            {
              kind: "notice",
              key: `empty-${currentRoom}`,
              text: `No messages in #${currentRoom} yet. Say hello!`,
            },
          ]);
        } else {
          setFeedItems(
            history.map((m) => ({
              kind: "message",
              key: m._id,
              ...m,
            }))
          );
        }
      } catch {
        if (!cancelled) {
          setFeedItems([
            {
              kind: "notice",
              key: `err-${currentRoom}`,
              text: "Unable to load message history.",
            },
          ]);
        }
      }
    }

    loadHistory();

    if (socketRef.current?.connected) {
      socketRef.current.emit("joinRoom", currentRoom);
    }

    return () => {
      cancelled = true;
    };
  }, [currentRoom]);

  // Connect authenticated /chat Socket.IO namespace
  useEffect(() => {
    const token = getStoredToken();
    const nsUrl = SOCKET_BASE ? `${SOCKET_BASE}/chat` : "/chat";
    const isLocalHost = ["localhost", "127.0.0.1"].includes(
      window.location.hostname
    );

    const socket = io(nsUrl, {
      withCredentials: true,
      auth: token ? { token } : undefined,
      // Vercel Functions require direct WebSocket transport (HTTP long-polling lacks instance affinity)
      transports:
        isLocalHost && !SOCKET_BASE ? ["polling", "websocket"] : ["websocket"],
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setTransportNotice("");
      setConnState({ connected: true, dot: "online", label: "Live" });
      socket.emit("joinRoom", currentRoomRef.current);
      messageInputRef.current?.focus();
    });

    socket.on("connect_error", (err) => {
      setConnState((prev) => ({ ...prev, connected: false }));

      if (
        err.message === "Authentication required" ||
        err.message === "Invalid token"
      ) {
        setConnState({ connected: false, dot: "offline", label: "Auth Error" });
        onSessionLost("Session expired or invalid. Please sign in again.");
        return;
      }

      setConnState({ connected: false, dot: "warn", label: "Reconnecting" });
      setTransportNotice(
        `Unable to reach real-time chat server (${err.message}). Reconnecting...`
      );
    });

    socket.on("disconnect", () => {
      setConnState({ connected: false, dot: "offline", label: "Offline" });
    });

    socket.on("roomUsers", ({ room, users }) => {
      if (room === currentRoomRef.current) {
        setOnlineUsers(users);
      }
    });

    socket.on("roomNotice", ({ room, text, timestamp }) => {
      if (room === currentRoomRef.current) {
        setFeedItems((prev) => [
          ...prev,
          { kind: "notice", key: `notice-${timestamp}-${Math.random()}`, text },
        ]);
      }
    });

    socket.on("receiveMessage", (msg) => {
      if (msg.room !== currentRoomRef.current) return;
      setTypingUsers((prev) => prev.filter((name) => name !== msg.senderName));
      setFeedItems((prev) => {
        const filtered = prev.filter(
          (item) =>
            !(
              item.kind === "notice" &&
              item.key === `empty-${currentRoomRef.current}`
            )
        );
        if (filtered.some((item) => item.key === msg._id)) {
          return filtered;
        }
        return [...filtered, { kind: "message", key: msg._id, ...msg }];
      });
    });

    socket.on("userTyping", ({ room, username, isTyping }) => {
      if (room !== currentRoomRef.current) return;
      setTypingUsers((prev) => {
        if (isTyping) {
          return prev.includes(username) ? prev : [...prev, username];
        }
        return prev.filter((u) => u !== username);
      });
    });

    return () => {
      clearTimeout(typingTimerRef.current);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [onSessionLost]);

  function handleSelectRoom(room) {
    const clean = room.trim().slice(0, 64);
    if (!clean) return;
    setRooms((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setCurrentRoom(clean);
  }

  function handleDraftChange(e) {
    const value = e.target.value;
    setDraft(value);

    const socket = socketRef.current;
    if (!socket?.connected) return;

    socket.emit("typing", { room: currentRoom, isTyping: true });
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socketRef.current?.emit("typing", {
        room: currentRoomRef.current,
        isTyping: false,
      });
    }, 1200);
  }

  function handleSend(e) {
    e.preventDefault();
    const text = draft.trim();
    const socket = socketRef.current;
    if (!text || !socket?.connected) return;

    clearTimeout(typingTimerRef.current);
    socket.emit("typing", { room: currentRoom, isTyping: false });
    socket.emit(
      "sendMessage",
      { room: currentRoom, message: text },
      (ack) => {
        if (ack && !ack.ok) {
          setFeedItems((prev) => [
            ...prev,
            {
              kind: "notice",
              key: `ack-err-${Date.now()}`,
              text: ack.error || "Message failed to send.",
            },
          ]);
        }
      }
    );
    setDraft("");
    messageInputRef.current?.focus();
  }

  async function handleLogout() {
    await logoutUser();
    onLoggedOut();
  }

  const typingText =
    typingUsers.length === 0
      ? ""
      : `${typingUsers.join(", ")} ${
          typingUsers.length === 1 ? "is" : "are"
        } typing...`;

  return (
    <div className="app-shell">
      <Sidebar
        user={user}
        rooms={rooms}
        currentRoom={currentRoom}
        onlineUsers={onlineUsers}
        connState={connState}
        isOpen={sidebarOpen}
        onSelectRoom={handleSelectRoom}
        onJoinCustomRoom={handleSelectRoom}
        onLogout={handleLogout}
        onCloseMobile={() => setSidebarOpen(false)}
      />

      <main className="chat-main">
        <header className="chat-header">
          <div className="header-left">
            <button
              type="button"
              className="menu-toggle"
              aria-label="Toggle channels"
              onClick={() => setSidebarOpen((v) => !v)}
            >
              &#9776;
            </button>
            <h2># {currentRoom}</h2>
          </div>

          <div className="header-right">
            <span className="online-count">{onlineUsers.length} online</span>
            <a className="header-link" href={`${API_BASE}/test-chat`}>
              Test Chat
            </a>
          </div>
        </header>

        <div className="messages-feed">
          {feedItems.map((item) => {
            if (item.kind === "notice") {
              return (
                <div key={item.key} className="notice-row">
                  {item.text}
                </div>
              );
            }
            const isOwn = item.sender === user.id;
            const timeLabel = item.createdAt
              ? new Date(item.createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "";

            return (
              <div
                key={item.key}
                className={`msg-row ${isOwn ? "own" : ""}`}
              >
                <div className="msg-meta">
                  <span className="msg-sender">{item.senderName}</span>
                  {item.senderRole === "admin" && (
                    <span className="role-pill">admin</span>
                  )}
                  <span>{timeLabel}</span>
                </div>
                <div className="msg-bubble">{item.message}</div>
              </div>
            );
          })}
          {transportNotice && (
            <div className="notice-row">{transportNotice}</div>
          )}
          <div ref={feedEndRef} />
        </div>

        <div className="typing-bar">{typingText}</div>

        <form className="composer" onSubmit={handleSend}>
          <input
            ref={messageInputRef}
            type="text"
            maxLength={2000}
            placeholder={`Message #${currentRoom}...`}
            autoComplete="off"
            disabled={!connState.connected}
            value={draft}
            onChange={handleDraftChange}
          />
          <button type="submit" disabled={!connState.connected}>
            Send
          </button>
        </form>
      </main>
    </div>
  );
}
