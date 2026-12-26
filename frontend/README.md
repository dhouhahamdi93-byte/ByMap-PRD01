# ByMap Moderation UI

Angular 20 client for the ByMap moderation API. See the [project README](../README.md) for architecture, configuration, demo accounts, and API details.

From this directory:

```powershell
npm install
npm start
```

Open `http://localhost:4200`. The client calls `http://localhost:5000/api` by default; configure that base URL in `src/environments/environment.ts` when using another backend host.

Create a production bundle with `npm run build`.
