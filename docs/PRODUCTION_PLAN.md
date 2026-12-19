# PartBridge zero-budget deployment plan

## Goal

Target **$0/month** for a small pilot, within provider free-tier limits. This is a best-effort deployment. Free capacity, model availability and quotas can change. There is no guaranteed uptime or unlimited usage.

## Recommended architecture

| Component | Free option |
| --- | --- |
| Frontend | Render Static Site on the free workspace tier |
| Backend | One Oracle Cloud Always Free compute VM |
| Database | Existing SQLite database on the VM's persistent boot volume |
| Uploads | A directory on the same persistent volume |
| AI | Gemini API free tier for an eligible model and project |
| Backups | Periodic database and upload copies to storage you already own |
| Domain | Free hosted URL for the frontend; a no-cost HTTPS endpoint is also needed for the API |

Oracle's Always Free resources are limited to the tenancy's home region and depend on capacity. Its documentation currently lists up to 2 OCPUs and 12 GB of memory for Ampere A1 and 200 GB of combined boot and block storage. A single 1 OCPU, 6 GB instance with an eligible boot volume is a reasonable starting target if available. Verify the Always Free label and total allocation before provisioning. Oracle may reclaim idle instances.

The free Gemini tier has rate limits and different data-use terms. Use synthetic inputs during the pilot and confirm that the selected model is available free in your project. The app defaults to `gemini-3.8-flash`, which currently lists free-tier input and output. If the quota is exhausted, text extraction can fall back to local rules and vision or generated insights may be unavailable.

## Deployment checklist

1. Create an Oracle Free Tier account and select an available home region near the users. Signup may require card verification. Avoid upgrading to paid resources or using trial credits as a recurring budget.
2. Provision one Always Free eligible VM. Keep the SQLite database and uploads on its persistent volume.
3. Install Python 3.12 and Node.js 22, then build and run the backend from `backend` using the commands in [DEPLOYMENT.md](DEPLOYMENT.md). Set `PARTBRIDGE_DB` and `PARTBRIDGE_UPLOAD_DIR` to persistent paths. Configure the Gemini model and free-tier project on the backend.
4. Arrange a publicly reachable HTTPS API endpoint. A free hostname and certificate must be available for this step. Confirm `/api/health` responds before building the frontend.
5. Create a Render Static Site with root directory `frontend`, build command `npm ci && npm test && npm run build` and publish directory `dist`. Set `VITE_API_BASE_URL` to the HTTPS API URL ending in `/api` before building.
6. Test the demo workspace, inventory, requests, quotes, tasks, uploads and Gemini features with synthetic records. Restart the backend and confirm data persists.
7. Back up SQLite consistently and copy uploads to storage you already own. Test restoration using a separate local copy.

## Budget controls

- Use only resources explicitly marked Always Free and stay within their combined allowances. Check usage regularly.
- Keep the Gemini project on its free tier. Check request and token limits and stop AI usage when the free quota is reached.
- Stay within Render's included static-site bandwidth and build minutes. Use a local build if the allowance is exhausted.
- Use an existing domain only if it adds no cost. Otherwise use free provider hostnames where available.
- If any component requires payment, pause the rollout and keep the pilot local until a free option is available.

## Limitations

The backend currently seeds sample records on startup. Define an explicit production initialization process before importing operational data. Obtain production-readiness approval before using real business data.

The VM is a single point of failure. Free capacity may be unavailable or reclaimed, and a free Gemini project can hit quotas. The plan offers no availability guarantee. Oracle account eligibility and free hostname availability may vary.

Render's free web services have ephemeral filesystems and sleep when idle. They cannot preserve the current SQLite database or uploads across restarts. They are suitable for a disposable demonstration only. Render's free PostgreSQL databases currently expire after 30 days.

## Disposable demo alternative

For a quick preview, use a Render free web service for the API and a free static site for the frontend. Treat all backend records and uploads as disposable. The API may take about a minute to wake after inactivity. Demo Sign In uses bundled synthetic records in the browser.

## References

- [Oracle Always Free resources and limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
- [Oracle Free Tier signup and eligibility](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm)
- [Render free service limitations](https://render.com/docs/free)
- [Render static sites](https://render.com/docs/static-sites)
- [Gemini API pricing and free tier](https://ai.google.dev/gemini-api/docs/pricing)
