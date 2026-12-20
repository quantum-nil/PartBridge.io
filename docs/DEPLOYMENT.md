# Deployment guide

For a persistent Render and Neon deployment, follow [Render and Neon deployment](NEON_DEPLOYMENT.md).

For the recommended architecture, rollout phases and budget, see the [production plan](PRODUCTION_PLAN.md).

## Build locally

Use Node.js 22 and Python 3.12. From the repository root, install and build the frontend.

```sh
cd frontend
npm ci
npm test
npm run build
npm run preview
```

The generated static site is in `frontend/dist`. Vite's development proxy is available during development. For a separately hosted API, set `VITE_API_BASE_URL` to its public URL including `/api` before building the frontend.

## Google-only sign-in

The Caliber sign-in flow uses Google OpenID Connect through the backend. Configure the backend Render service with `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (or the existing `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET` names), set `OIDC_ISSUER_URL=https://accounts.google.com`, and set `OIDC_REDIRECT_URI` to the exact backend callback URL ending in `/api/auth/sso/callback`. Set `OIDC_FRONTEND_URL` to `https://caliber-com.onrender.com`, `PARTBRIDGE_REQUIRE_GOOGLE_SSO=true`, and `PARTBRIDGE_ENFORCE_AUTH=true`. Add the frontend origin to `PARTBRIDGE_CORS_ORIGINS`.

In the Google OAuth client, register the exact backend callback URL as an authorized redirect URI. Build the frontend with `VITE_API_BASE_URL` set to the backend public URL ending in `/api`. Password login, password registration, and demo role entry are disabled when Google-only auth is enabled. If credentials are missing, Google sign-in stays unavailable and the backend rejects password login and registration.

## Backend

From the repository root, install and start the API.

```sh
cd backend
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

Check `/api/health` on the deployed API. The application currently uses SQLite via `PARTBRIDGE_DB`. Mount a persistent writable volume and set this variable to a path on that volume. Plan backups and use a single backend instance with the SQLite deployment. Uploaded files also need persistent storage.

## Hosting

The repository includes a Render backend blueprint in `render.yaml` and a Vercel frontend configuration in `frontend/vercel.json`. On Vercel, select the `frontend` directory, use `npm ci` as the install command and `npm run build` as the build command, and publish `dist`. Set the API URL before the build. On Render, use the backend service from the blueprint and attach persistent storage for the database and uploads. Verify the frontend can reach the API from its deployed origin.

The existing Docker Compose setup is intended for local development and runs the Vite development server. Use the static frontend build for a production site.

## Demo preview

The repository includes a standalone synthetic workspace for development and product demonstrations. Google-only production sign-in disables demo role entry so every deployed workspace session comes from Google SSO.

## Release checks

Run the frontend tests and build above, and run `python tests/test_partbridge.py` from `backend` in a disposable test environment. Check the deployed health endpoint, sign-in page, demo preview, and the intended workspace flows before directing users to the deployment. The backend currently seeds sample records on startup. Review that behavior before using the deployment for real operational data.
