# Reusable Deployment Procedure — Kiki Blog (Antigravity)

Repeatable deployment and rollback workflow for **Kiki Blog** (`https://kikiblog.cloud.run`).

## Target Infrastructure (Free Starter Tier)
- **Repository**: `aa339519589-cpu/kikiblog-site`
- **Google Cloud Project**: `red-vent-0f6vf` (Starter Tier — do **not** upgrade or attach billing)
- **Cloud Run Service**: `kikiblog` (independent from `kikikiki` and `paopaopaopao`)
- **Region**: `us-east1`
- **Custom Domain**: `https://kikiblog.cloud.run`

## Standard Release / Rollback Steps
1. **Sync target ref** (`origin/main`, or a commit SHA / tag specified by Kiki):
   ```bash
   git fetch origin --tags
   git checkout <ref>
   ```
2. **Install dependencies (if added) & test**:
   - Run `node --check server.js` and `npm test`. Stop and report errors directly to Kiki if tests fail.
3. **Deploy to Cloud Run (`kikiblog` only)**:
   ```bash
   CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy kikiblog \
     --project=red-vent-0f6vf \
     --billing-project=red-vent-0f6vf \
     --source . --no-build --base-image=nodejs22 --run-upload \
     --region=us-east1 --allow-unauthenticated \
     --labels=managed-by=antigravity --max=1 --no-cpu-boost --quiet
   ```
   *(Omit `--billing-project` if not using access-token auth.)*
4. **Verify deployment & live HTTP access**:
   - Confirm `Ready: True` via `gcloud run services describe kikiblog --project=red-vent-0f6vf --region=us-east1 --format="yaml(status.url,status.conditions)" --quiet`.
   - Test `https://kikiblog.cloud.run/healthz`, `https://kikiblog.cloud.run/`, and any newly added paths Kiki mentioned.
5. **Report directly to Kiki**:
   - Deployed commit SHA & summary
   - Cloud Run revision name & `Ready` status
   - Live HTTP check results (or full error details if anything failed)
