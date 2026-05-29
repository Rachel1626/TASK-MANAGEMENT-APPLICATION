# TaskFlow - Task Management Application

Full-stack task management app with real-time updates.

## Tech Stack

- **Backend:** Node.js, Express, SQLite (better-sqlite3), JWT, Socket.io
- **Frontend:** React 18, React Router, Tailwind CSS, Socket.io Client

## Getting Started

### Backend

```bash
cd backend
npm install
node server.js
```

Server runs on `http://localhost:3001`

### Frontend

```bash
cd frontend
npm install
npx vite --host
```

App runs on `http://localhost:5173`

## Features

- User registration & JWT authentication
- Create, read, update, delete tasks
- Status tracking (pending, in progress, done)
- Priority levels (low, medium, high)
- Filter tasks by status
- Real-time updates via WebSockets
- Responsive design for mobile & desktop
