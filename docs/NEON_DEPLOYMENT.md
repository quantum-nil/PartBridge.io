# Render and Neon deployment

PartBridge selects PostgreSQL when `DATABASE_URL` is set. Without it, local development continues to use SQLite. With PostgreSQL, new attachments are stored in the database and count toward the Neon storage allowance.

## Deploy

1. Create a free project in [Neon](https://console.neon.tech/) and obtain its PostgreSQL connection URL.
2. Publish the updated application to the branch used by your Render backend. The changes in this workspace have not been pushed automatically.
3. In the Render backend service, add `DATABASE_URL` with the Neon connection URL using the service's environment settings. Keep the URL out of source control.
4. Deploy the latest commit. The backend creates its tables and seeds sample records on an empty database.
5. Open the frontend and check inventory, requests, tasks and a small attachment upload. Redeploy the backend and confirm the attachment and a newly created record are still present.
6. Check Neon usage against the free allowance. Large uploads consume database storage quickly.

## Existing data

This change does not copy an existing SQLite database or files into Neon. A new Neon project starts with sample records. Keep copies of existing data and plan a separate migration before switching a service that contains operational records.

Render's local filesystem is temporary. Files previously saved there may already have been lost. The new database storage applies to uploads made after PostgreSQL is enabled.

## Local development

Leave `DATABASE_URL` unset to use SQLite. `PARTBRIDGE_DB` and `PARTBRIDGE_UPLOAD_DIR` continue to control local paths.
