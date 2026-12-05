# FullCode Self-Hosted Docker Runner

Run your own isolated multi-language compiler worker (OpenJDK 21 with full multi-threading, GCC/G++ 13, Python 3, Node 20, Go) on any VPS, Fly.io, Railway, or Render.

```bash
cd runner-worker
docker compose up -d --build
```

Then point FullCode to it via `VITE_CUSTOM_RUNNER_URL=https://your-runner-domain.com` (or save it in `localStorage.setItem('fullcode_custom_runner_url', 'https://your-runner-domain.com')`).
