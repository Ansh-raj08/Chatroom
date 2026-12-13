# Secure Connect and Communication Platform

A modular Node.js backend built with **ES Modules** (`"type": "module"`), **Express.js**, **Mongoose (MongoDB)**, **JWT (`jsonwebtoken`)**, **bcrypt**, **cookie-parser**, **dotenv**, Node.js built-in **`http`** and **`EventEmitter`**, and **Socket.IO**.

---

## Project Structure

```text
.
├── api/
│   └── index.js           # Vercel Serverless entrypoint exporting Express app
├── client/                # React + Vite authenticated chat frontend
│   ├── src/
│   │   ├── components/    # AuthGate, ChatWorkspace, Sidebar
│   │   ├── lib/api.js     # Session & message history API client
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── styles.css
│   ├── index.html
│   ├── package.json
│   └── vite.config.js     # Dev proxy (/api, /socket.io, /test-chat -> :5050)
├── config/
│   └── db.js              # MongoDB connection via Mongoose
├── events/
│   └── eventBus.js        # Custom Node.js EventEmitter & listeners
├── middleware/
│   └── auth.js            # verifyToken (JWT cookie/Bearer) & authorizeRoles (RBAC)
├── models/
│   ├── Message.js         # Persisted chat message schema
│   ├── Note.js            # Note schema (title, content, owner, timestamps)
│   └── User.js            # User schema (username, email, password, role, timestamps)
├── routes/
│   ├── admin.js           # Admin-only RBAC route (GET /api/admin/users)
│   ├── auth.js            # Signup, Login, Me & Logout routes
│   ├── chat.js            # Authenticated chat room message history route
│   └── notes.js           # Protected Notes CRUD routes
├── socket/
│   └── chatSocket.js      # Socket.IO handlers (/ lab namespace & /chat authenticated namespace)
├── .env                   # Local environment variables (ignored by git)
├── .env.example           # Example environment template
├── package.json
├── server.js              # Express + HTTP server + Socket.IO entrypoint
├── test-chat.html         # Minimal lab test client for Socket.IO console logs
└── vercel.json            # Vercel build, outputDirectory & API rewrites
```

---

## Step 1: Prerequisites & Installation

1. Make sure **Node.js** (v18+ recommended) and **npm** are installed.
2. Install backend and React client dependencies, then build the React client bundle:

```bash
npm install
npm run client:install
npm run client:build
```

3. Configure environment variables in `.env` (copy from `.env.example` if needed):

```env
NODE_ENV=production
PORT=5050
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/secure_connect_platform?retryWrites=true&w=majority
JWT_SECRET=your_super_secret_jwt_key_change_me
JWT_EXPIRES_IN=1d
CLIENT_ORIGIN=http://localhost:5050,http://localhost:5173,https://*.vercel.app
COOKIE_SAMESITE=lax
```

---

## Step 2: Start the Server

Run:

```bash
npm start
```

You should see:

```text
[db] connected to MongoDB
[server] listening on http://localhost:5050
```

You can also verify service and database readiness anytime at `GET http://localhost:5050/health`.

> **Note:** On macOS, AirPlay Receiver often occupies port `5000`, so this project is configured to run on port `5050` by default. For hosted HTTPS deployments, set `CLIENT_ORIGIN` to your public frontend URL (or comma-separated origins).

---

## Step 3: Test Authentication & RBAC

### 1. Register a Regular User (`POST /api/auth/signup`)

```bash
curl -X POST http://localhost:5050/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "username": "alice",
    "email": "alice@example.com",
    "password": "Password123!"
  }'
```

Expected response (`201 Created`):

```json
{
  "message": "User registered",
  "id": "<user_id>",
  "username": "alice",
  "email": "alice@example.com"
}
```

Server console logs:
`[event:userRegistered] User alice (alice@example.com) registered as user [id=...]`

### 2. Register an Admin User (Optional, for RBAC testing)

```bash
curl -X POST http://localhost:5050/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "username": "admin1",
    "email": "admin@example.com",
    "password": "Password123!",
    "role": "admin"
  }'
```

### 3. Login (`POST /api/auth/login`)

```bash
curl -i -c cookies.txt -X POST http://localhost:5050/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "alice@example.com",
    "password": "Password123!"
  }'
```

- Sets an `httpOnly` cookie named `token`.
- Returns `200 OK`:

```json
{
  "message": "Login successful",
  "token": "<jwt_token>"
}
```

- Server console logs:
  `[event:userLoggedIn] User alice (user) logged in [id=...]`

### 4. Verify Auth Middleware & RBAC

- **Without token** (`403`):
  ```bash
  curl http://localhost:5050/api/notes
  # {"message":"No token provided"}
  ```
- **Invalid token** (`401`):
  ```bash
  curl -H "Authorization: Bearer invalidtoken" http://localhost:5050/api/notes
  # {"message":"Invalid token"}
  ```
- **Admin-only route (`GET /api/admin/users`)**:
  - With a `"user"` token → `403` (`Access denied: insufficient permissions`)
  - With an `"admin"` token → `200` (list of users without `password` hashes):
    ```bash
    curl -H "Authorization: Bearer <ADMIN_JWT>" http://localhost:5050/api/admin/users
    ```

---

## Step 4: Test Protected Notes CRUD (`/api/notes`)

You can authenticate either via the cookie jar (`-b cookies.txt`) or the `Authorization: Bearer <JWT>` header.

### Create a Note (`POST /api/notes`)

```bash
curl -b cookies.txt -X POST http://localhost:5050/api/notes \
  -H "Content-Type: application/json" \
  -d '{"title": "My First Note", "content": "Hello from Secure Connect!"}'
```

Returns `201 Created` and logs `[event:noteCreated]` on the server console.

### List Notes (`GET /api/notes`)

- Regular users see **only their own notes**.
- Admins see **all notes**.

```bash
curl -b cookies.txt http://localhost:5050/api/notes
```

### Update a Note (`PUT /api/notes/:id`)

Allowed only if `note.owner === req.user.id` or `req.user.role === "admin"`:

```bash
curl -b cookies.txt -X PUT http://localhost:5050/api/notes/<NOTE_ID> \
  -H "Content-Type: application/json" \
  -d '{"title": "Updated Title", "content": "Updated content"}'
```

### Delete a Note (`DELETE /api/notes/:id`)

Allowed only if `note.owner === req.user.id` or `req.user.role === "admin"`:

```bash
curl -b cookies.txt -X DELETE http://localhost:5050/api/notes/<NOTE_ID>
```

---

## Step 5: Production React Chat (`client/`)

1. Make sure the React client is built (`npm run client:build`) and start the server (`npm start`).
2. Open **`http://localhost:5050/chat`** (or **`http://localhost:5050/chat.html`**) in two browser tabs.
   - For React hot-reload development, you can also run `npm run client:dev` (in a second terminal) and open **`http://localhost:5173`**, which proxies `/api`, `/socket.io`, and `/test-chat` to `http://localhost:5050`.
3. You are presented with the **Sign In / Sign Up** gate — chat is locked and the `/chat` Socket.IO namespace rejects unauthenticated connections.
4. Register a new account (or sign in with an existing one). Once authenticated via `httpOnly` JWT cookie:
   - You enter the React chat workspace with channel switching (`#general`, `#engineering`, `#announcements`, `#random`, or custom rooms).
   - Message history loads from MongoDB (`GET /api/chat/messages/:room`).
   - Online room participants, live typing indicators, persisted messages, a link to `/test-chat`, and **Sign Out** (`POST /api/auth/logout`) are all active.

## Step 6: Minimal Lab Chat Test (`test-chat.html`)

1. Start the server (`npm start`).
2. Open **`http://localhost:5050/test-chat`** (or **`http://localhost:5050/test-chat.html`**) in two browser tabs.
3. Confirm the top-right badge shows **`Connected (<socket.id>)`** in green.
4. Keep the room as `general` (or enter a custom room name and click **Join Room**).
5. Enter a sender name (e.g., `Alice` in tab 1, `Bob` in tab 2), type a message, and click **Send** (or press **Enter**).
6. **Expected Behavior:**
   - Both tabs in the `"general"` room immediately display `[general] Alice: <message>`.
   - Your server terminal prints:
     ```text
     User connected: <socket.id>
     <socket.id> joined room general
     [event:chatMessage] Room="general" Sender="Alice" Message="Hello!"
     [general] Alice: Hello!
     ```
   - Closing a tab logs `User disconnected: <socket.id> (transport close)`.

---

## Step 7: Vercel Deployment & Environment Setup

This repository includes [vercel.json](file:///Users/anshmac/Desktop/bkndassign4/vercel.json), [api/index.js](file:///Users/anshmac/Desktop/bkndassign4/api/index.js), and [client/.env.example](file:///Users/anshmac/Desktop/bkndassign4/client/.env.example) for Vercel deployment:

1. **Vercel Environment Variables** (Project Settings → Environment Variables):
   - `MONGO_URI`: Your MongoDB Atlas connection string (ensure Atlas Network Access allows `0.0.0.0/0` for Vercel serverless IPs).
   - `JWT_SECRET`: Strong random secret key.
   - `JWT_EXPIRES_IN`: e.g. `1d`.
   - `CLIENT_ORIGIN`: `https://*.vercel.app` (or your custom domain).
   - `COOKIE_SAMESITE`: `lax` (same-origin) or `none` (when client and API run on separate HTTPS domains).
2. **Real-Time Socket.IO on Vercel (Fluid Compute):**
   - `vercel.json` enables **Fluid Compute** (`"fluid": true`) with `"maxDuration": 300`, routes `/socket.io/(.*)` to [api/index.js](file:///Users/anshmac/Desktop/bkndassign4/api/index.js) (which exports `httpServer`), and the React & test clients automatically use `transports: ["websocket"]` on non-local hosts (required because HTTP long-polling does not share instance affinity on Vercel).
   - **Scaling caveat:** Vercel Functions have a per-connection max duration (300s on Hobby) and do not share in-memory Socket.IO room state across multiple instances. For multi-instance scaling without reconnect limits, pair Socket.IO with Redis or host `server.js` on a persistent Node server and set `VITE_API_URL` + `VITE_SOCKET_URL` in Vercel.

---

## Troubleshooting

- **Chat says "Connection error" or "Client load failed":** Make sure `npm start` is running on port `5050` before opening `http://localhost:5050/test-chat`.
- **Restart after code edits:** If you edited `server.js` or `socket/chatSocket.js` while the server was already running, stop it (`Ctrl+C`) and start it again with `npm start`.
- **MongoDB connection failure:** Check `MONGO_URI` in `.env` and ensure your current IP address is allowlisted in MongoDB Atlas Network Access.
