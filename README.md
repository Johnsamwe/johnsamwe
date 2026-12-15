# JNOLOGY — Portfolio, Admin Control & Monitoring Server

Self-contained full-stack web platform for **JNOLOGY (John Samweli Semkuruto)** built with Node.js (`node:http`, `node:sqlite`, `node:crypto`) — zero external `npm` dependencies required.

## Quick Start

1. **Windows One-Click Start**: Double-click `start-server.bat`
2. **Command Line Start**:
   ```powershell
   npm start
   ```
   (or `node --no-warnings server.js`)

- **Public Portfolio**: [http://localhost:3000](http://localhost:3000)
- **Premier Admin Console**: [http://localhost:3000/admin](http://localhost:3000/admin)
- **Health Check**: [http://localhost:3000/api/health](http://localhost:3000/api/health)

## Default Admin Credentials

- **Email / Username**: `admin@jnology.tz` (or `admin`)
- **Password**: `Admin@JNOLOGY2026`

> **Important**: Change this default password in **Admin Security** right after your first login.

## Capabilities Included

- **Self-Hosted SQLite Database (`data/jnology.db`)**: Automatically created and seeded on first startup with all JNOLOGY services, case studies, verifications, project directory, pricing models, skills, about history, contact channels, starter code snippets, and help articles.
- **Full CRUD & Bulk Control**: Create, edit, update, hide/publish, single-delete, and multi-select bulk delete across Services, Case Studies, Verifications, Directory Entries, Pricing & Engagements, Skills, Inquiries, Code Snippets, and Help/FAQ articles.
- **Selected Code Inspector & Live Injections**: Select any rows in any module and inspect, copy, or download them as **JSON**, **HTML**, or **SQL**. Manage live `<head>` / `<body>` code injections in **Selected Code & Inject**.
- **Media Library & Uploads**: Upload PNG, JPEG, WEBP, or GIF screenshots and consultant portraits directly to `public/uploads/`.
- **Real-Time Server & Traffic Monitoring**: Tracks Node.js uptime, RSS/Heap memory, SQLite DB size, HTTP request latency, 14-day page views & inquiries, device breakdown, top interaction targets, and Admin Audit Logs.
- **Help & FAQ System**: Built-in Admin Help Guide + editable public Help & FAQ slide-over drawer.
- **Backup & Restore**: Download full JSON database snapshots and restore atomically inside a SQLite transaction.
