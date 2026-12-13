import { useState } from "react";

export default function Sidebar({
  user,
  rooms,
  currentRoom,
  onlineUsers,
  connState,
  isOpen,
  onSelectRoom,
  onJoinCustomRoom,
  onLogout,
  onCloseMobile,
}) {
  const [customRoom, setCustomRoom] = useState("");

  function handleCustomSubmit(e) {
    e.preventDefault();
    const cleaned = customRoom.trim().replace(/^#/, "").slice(0, 64);
    if (!cleaned) return;
    setCustomRoom("");
    onJoinCustomRoom(cleaned);
    onCloseMobile();
  }

  return (
    <>
      <div
        className={`sidebar-backdrop ${isOpen ? "open" : ""}`}
        onClick={onCloseMobile}
      />
      <aside className={`sidebar ${isOpen ? "open" : ""}`}>
        <div className="sidebar-header">
          <div className="brand" style={{ marginBottom: 0 }}>
            <span className="brand-dot" />
            <strong style={{ fontSize: "1rem" }}>Secure Connect</strong>
          </div>
          <span className="conn-badge">
            <span className={`conn-dot ${connState.dot}`} />
            <span>{connState.label}</span>
          </span>
        </div>

        <div className="sidebar-section">
          <div className="section-title">Channels</div>
          <ul className="room-list">
            {rooms.map((room) => (
              <li key={room}>
                <button
                  type="button"
                  className={`room-item ${room === currentRoom ? "active" : ""}`}
                  onClick={() => {
                    onSelectRoom(room);
                    onCloseMobile();
                  }}
                >
                  # {room}
                </button>
              </li>
            ))}
          </ul>

          <form className="custom-room-form" onSubmit={handleCustomSubmit}>
            <input
              type="text"
              maxLength={64}
              placeholder="Join custom room..."
              value={customRoom}
              onChange={(e) => setCustomRoom(e.target.value)}
            />
            <button type="submit">Join</button>
          </form>

          <div className="section-title">Online in Room</div>
          <ul className="user-list">
            {onlineUsers.map((u) => (
              <li key={u.id} className="user-item">
                <span className="user-left">
                  <span className="presence-dot" />
                  <span>
                    {u.id === user.id ? `${u.username} (you)` : u.username}
                  </span>
                </span>
                {u.role === "admin" && <span className="role-pill">admin</span>}
              </li>
            ))}
          </ul>
        </div>

        <div className="sidebar-footer">
          <div className="me-info">
            <div className="avatar">
              {user.username.slice(0, 1).toUpperCase()}
            </div>
            <div className="me-meta">
              <div className="me-name">{user.username}</div>
              <div className="me-role">{user.role}</div>
            </div>
          </div>
          <button className="logout-btn" type="button" onClick={onLogout}>
            Sign Out
          </button>
        </div>
      </aside>
    </>
  );
}
