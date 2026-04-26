# Dev / Prod Switch Checklist

## Switch to DEV

**server/.env** — update these:

```
CLIENT_URL=http://localhost:5173
API_URL=http://localhost:3000
WEBHOOK_BASE_URL=https://<ngrok-url>.ngrok-free.app
```

**client/.env**

```
VITE_API_URL=http://localhost:3000
```

**GitHub App** (github.com/settings/apps/tarin-lgtm)

- Homepage URL → `http://localhost:5173`
- Callback URL → `http://localhost:3000/auth/github/callback`
- Webhook URL → `https://<ngrok-url>.ngrok-free.app/webhooks/github`

**CLI** (`~/.lgtm/.env`)

```
LGTM_API_URL=http://localhost:3000
```

**Run**

```
# Terminal 1 — ngrok
ngrok http 3000

# Terminal 2 — server
cd server && npm run dev

# Terminal 3 — client
cd client && npm run dev
```

---

## Switch to PROD

**server/.env** — no local changes needed (GCP VM env handles it)

GCP VM env (`/opt/lgtm/.env`) already set:

```
CLIENT_URL=https://looksgoodtomeow.in
API_URL=https://api.looksgoodtomeow.in
WEBHOOK_BASE_URL=https://api.looksgoodtomeow.in
```

**client/.env** (only for local build testing)

```
VITE_API_URL=https://api.looksgoodtomeow.in
```

**Vercel env vars**

```
VITE_API_URL=https://api.looksgoodtomeow.in
```

Then redeploy from Vercel dashboard.

**GitHub App** (github.com/settings/apps/tarin-lgtm)

- Homepage URL → `https://looksgoodtomeow.in`
- Callback URL → `https://api.looksgoodtomeow.in/auth/github/callback`
- Webhook URL → `https://api.looksgoodtomeow.in/webhooks/github`

**CLI** (`~/.lgtm/.env`)

```
LGTM_API_URL=https://api.looksgoodtomeow.in
```

**Deploy server** (rebuild & restart on GCP VM)

```
gcloud compute ssh lgtm-server --zone=asia-south1-a --project=gen-lang-client-0964153021 --command="cd /opt/lgtm && sudo docker build -t lgtm-server:latest -f server/Dockerfile server/ && sudo docker stop lgtm-server && sudo docker rm lgtm-server && sudo docker run -d --name lgtm-server --restart=always -p 3000:3000 --env-file /opt/lgtm/.env lgtm-server:latest"
```

**Check logs**

```
gcloud compute ssh lgtm-server --zone=asia-south1-a --project=gen-lang-client-0964153021 --command="sudo docker logs lgtm-server -f --tail 100"
```
