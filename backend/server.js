import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import db from "./db.js";
import { generateToken, authenticateToken } from "./middleware/auth.js";

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*", methods: ["GET", "POST", "PUT", "DELETE", "PATCH"] },
});

app.use(cors());
app.use(express.json());

// --- Socket.io ---
const JWT_SECRET = process.env.JWT_SECRET || "task-manager-secret-key-change-in-production";

io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!token) return next(new Error("Authentication required"));
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    socket.userId = decoded.userId;
    next();
  } catch {
    next(new Error("Invalid token"));
  }
});

io.on("connection", (socket) => {
  console.log(`User ${socket.userId} connected`);
  socket.join(`user:${socket.userId}`);

  socket.on("disconnect", () => {
    console.log(`User ${socket.userId} disconnected`);
  });
});

function broadcastTaskEvent(userId, event, data) {
  io.to(`user:${userId}`).emit(event, data);
}

// --- Auth Routes ---
app.post("/api/auth/register", async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ error: "All fields are required" });
    }

    const existing = db.prepare("SELECT id FROM users WHERE email = ? OR username = ?").get(email, username);
    if (existing) return res.status(409).json({ error: "User already exists" });

    const hashed = await bcrypt.hash(password, 10);
    const result = db.prepare("INSERT INTO users (username, email, password) VALUES (?, ?, ?)").run(username, email, hashed);
    const token = generateToken(result.lastInsertRowid);

    res.status(201).json({ token, user: { id: result.lastInsertRowid, username, email } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: "Email and password required" });

    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user) return res.status(401).json({ error: "Invalid credentials" });

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ error: "Invalid credentials" });

    const token = generateToken(user.id);
    res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/auth/me", authenticateToken, (req, res) => {
  const user = db.prepare("SELECT id, username, email, created_at FROM users WHERE id = ?").get(req.userId);
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json(user);
});

// --- Task Routes ---
app.get("/api/tasks", authenticateToken, (req, res) => {
  const { status, priority } = req.query;
  let query = "SELECT * FROM tasks WHERE user_id = ?";
  const params = [req.userId];

  if (status) { query += " AND status = ?"; params.push(status); }
  if (priority) { query += " AND priority = ?"; params.push(priority); }
  query += " ORDER BY created_at DESC";

  const tasks = db.prepare(query).all(...params);
  res.json(tasks);
});

app.post("/api/tasks", authenticateToken, (req, res) => {
  const { title, description, priority } = req.body;
  if (!title) return res.status(400).json({ error: "Title is required" });

  const result = db.prepare(
    "INSERT INTO tasks (user_id, title, description, priority) VALUES (?, ?, ?, ?)"
  ).run(req.userId, title, description || "", priority || "medium");

  const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(result.lastInsertRowid);
  broadcastTaskEvent(req.userId, "task:created", task);
  res.status(201).json(task);
});

app.put("/api/tasks/:id", authenticateToken, (req, res) => {
  const { id } = req.params;
  const existing = db.prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?").get(id, req.userId);
  if (!existing) return res.status(404).json({ error: "Task not found" });

  const { title, description, status, priority } = req.body;
  db.prepare(`
    UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, updated_at = datetime('now')
    WHERE id = ? AND user_id = ?
  `).run(
    title ?? existing.title,
    description ?? existing.description,
    status ?? existing.status,
    priority ?? existing.priority,
    id, req.userId
  );

  const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
  broadcastTaskEvent(req.userId, "task:updated", task);
  res.json(task);
});

app.patch("/api/tasks/:id/status", authenticateToken, (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  if (!["pending", "in_progress", "done"].includes(status)) {
    return res.status(400).json({ error: "Invalid status" });
  }

  const existing = db.prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?").get(id, req.userId);
  if (!existing) return res.status(404).json({ error: "Task not found" });

  db.prepare("UPDATE tasks SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
  const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
  broadcastTaskEvent(req.userId, "task:updated", task);
  res.json(task);
});

app.delete("/api/tasks/:id", authenticateToken, (req, res) => {
  const { id } = req.params;
  const existing = db.prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?").get(id, req.userId);
  if (!existing) return res.status(404).json({ error: "Task not found" });

  db.prepare("DELETE FROM tasks WHERE id = ? AND user_id = ?").run(id, req.userId);
  broadcastTaskEvent(req.userId, "task:deleted", { id: Number(id) });
  res.json({ message: "Task deleted" });
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
