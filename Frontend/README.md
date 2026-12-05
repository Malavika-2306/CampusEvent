# CampusActivities Frontend

React 19 + Vite single-page application for CampusActivities.

## Scripts

```powershell
npm install
npm run dev      # Starts Vite dev server with /api proxy -> http://localhost:5000
npm run lint     # Runs ESLint across src/
npm run build    # Outputs production static bundle to dist/
```

## Environment Variables

Copy `.env.example` to `.env` only when deploying against a separate backend origin:

```env
VITE_API_BASE_URL=https://your-backend-url.onrender.com
```
