# 💫 About Me:
# 👋 Hi, I'm John<br>💻 Full Stack Developer | Problem Solver | System Builder  <br>I design and develop scalable, secure, and high-performance web applications from frontend to backend.  <br>With strong foundations in both client-side and server-side technologies, I transform ideas into fully functional digital solutions.<br>I focus on clean architecture, efficient databases, optimized performance, and user-centered design.<br>


## 🌐 Socials:
[![Facebook](https://johnsamwe.github.io)](https://johnsamwe.github.io) [![Instagram](https://johnsamwe.github.io)](https://johnsamwe.github.io) [![LinkedIn](https://johnsamwe.github.io)](https://johnsamwe.github.io samwel) [![TikTok](https://johnsamwe.github.io)](https://johnsamwe.github.io) [![email](https://johnsamwe.github.io)](https://johnsamwe.github.io) 

# 💻 Tech Stack:
![C++](https://johnsamwe.github.io++-%https://johnsamwe.github.io) ![JavaScript](https://johnsamwe.github.io) ![HTML5](https://johnsamwe.github.io) ![CSS3](https://johnsamwe.github.io) ![Python](https://johnsamwe.github.io) ![PHP](https://johnsamwe.github.io) ![Bash Script](https://johnsamwe.github.io) ![Dart](https://johnsamwe.github.io) ![Firebase](https://johnsamwe.github.io) ![Cloudflare](https://johnsamwe.github.io) ![Vultr](https://johnsamwe.github.io) ![AWS](https://johnsamwe.github.io) ![Oracle](https://johnsamwe.github.io) ![Laravel](https://johnsamwe.github.io) ![Flutter](https://johnsamwe.github.io) ![TailwindCSS](https://johnsamwe.github.io) ![Apache](https://johnsamwe.github.io) ![Nginx](https://johnsamwe.github.io) ![MySQL](https://johnsamwe.github.io) ![MariaDB](https://johnsamwe.github.io) ![Canva](https://johnsamwe.github.io) ![Figma](https://johnsamwe.github.io) ![Adobe Illustrator](https://johnsamwe.github.io) ![Adobe Lightroom](https://johnsamwe.github.io) ![Adobe Photoshop](https://johnsamwe.github.io) ![GitHub](https://johnsamwe.github.io) ![Git](https://johnsamwe.github.io)
# 📊 GitHub Stats:
![](https://johnsamwe.github.io)<br/>
![](https://johnsamwe.github.io)<br/>
![](https://johnsamwe.github.io)

## 🏆 GitHub Trophies
![](https://johnsamwe.github.io)

### ✍️ Random Dev Quote
![](https://johnsamwe.github.io)

### 🔝 Top Contributed Repo
![](https://johnsamwe.github.io)

---
[![](https://johnsamwe.github.io)](https://johnsamwe.github.io)

  ## 💰 You can help me by Donating
  [![BuyMeACoffee](https://johnsamwe.github.io)](https://johnsamwe.github.io) [![PayPal](https://johnsamwe.github.io)](https://johnsamwe.github.io) 

  
<!-- Proudly created with GPRM ( https://johnsamwe.github.io ) -->

---

# JNOLOGY — Portfolio, Admin Control & Monitoring Server

Self-contained full-stack web platform for **JNOLOGY (John Samweli Semkuruto)** built with Node.js (`node:http`, `node:sqlite`, `node:crypto`) — zero external `npm` dependencies required.

## Quick Start (Local Server)

1. **Windows One-Click Start**: Double-click `start-server.bat`
2. **Command Line Start**:
   ```powershell
   npm start
   ```
   (or `node --no-warnings server.js`)

- **Public Portfolio**: [http://localhost:3000](http://localhost:3000)
- **Premier Admin Console**: [http://localhost:3000/admin](http://localhost:3000/admin)
- **Health Check**: [http://localhost:3000/api/health](http://localhost:3000/api/health)

---

## Go Live Online (2 Options)

### Option A — Free Static Hosting on GitHub Pages (No Database Required)
A GitHub Actions workflow (`.github/workflows/pages.yml`) is already included.
1. Open your repository on GitHub: `https://github.com/Johnsamwe/johnsamwe`
2. Go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. Your site will go live at:
   - **Public Portfolio**: `https://johnsamwe.github.io/johnsamwe/`
   - **Static Admin CMS**: `https://johnsamwe.github.io/johnsamwe/admin.html`
4. In Static Admin CMS, connect a fine-grained **GitHub Personal Access Token** (with `Contents: Read and write` on `johnsamwe`) to create, edit, delete, manage selected code, upload images, and click **PUBLISH TO GITHUB** to auto-deploy changes!
5. *(Optional)* To receive contact form submissions without opening an email app, create a free form endpoint on **Formspree** or **Web3Forms** and paste its URL under **Admin → Site & Identity → Contact & Footer → Static Form Endpoint**.

### Option B — Full Node.js Server + Live Monitoring on Render (Free Tier Available)
A `render.yaml` Blueprint is included for running the full `server.js` + SQLite server online:
1. Sign in to [Render](https://render.com) with your GitHub account.
2. Click **New + → Blueprint** (or **Web Service**) and select `Johnsamwe/johnsamwe`.
3. Render automatically detects `render.yaml` (`node --no-warnings server.js`) and gives you a live HTTPS URL with full SQLite, real-time server telemetry, inquiry inbox, and admin login.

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
