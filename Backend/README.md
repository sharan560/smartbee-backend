# Backend Scaffold

This is a minimal Node.js + Express backend scaffold.

Quick start (PowerShell):

```powershell
# 1. Install dependencies
npm install

# 2. Copy .env example and edit if needed
copy .env.example .env

# 3. Start the server
npm start

# Or for development with auto-reload (if you install nodemon):
npm run dev
```

APIs:
- GET /health -> health check
- GET /api/example -> example response

Notes:
- This scaffold requires Node.js and npm installed on your machine.
- To run in Docker, build the image and run (see Dockerfile).
