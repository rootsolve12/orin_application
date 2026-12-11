#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 5 || $# -gt 6 ]]; then
  echo 'Usage: bash backend/scripts/deployCloudRun.sh PROJECT REGION SERVICE_ACCOUNT WEB_APP_ID WEB_ORIGIN [SERVICE]' >&2
  exit 2
fi

project=$1
region=$2
service_account=$3
web_app_id=$4
web_origin=$5
service=${6:-orin-api}
backend_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)

if [[ ! $project =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ ||
      ! $region =~ ^[a-z]+(-[a-z]+)+[0-9]+$ ||
      ! $service =~ ^[a-z]([a-z0-9-]{0,61}[a-z0-9])?$ ||
      ! $web_app_id =~ ^1:[0-9]+:web:[a-zA-Z0-9]+$ ||
      ! $web_origin =~ ^https://[a-zA-Z0-9.-]+$ ||
      ! $service_account =~ ^[a-z][a-z0-9-]+@"$project"\.iam\.gserviceaccount\.com$ ]]; then
  echo 'Invalid deploy arguments. Use a Firebase web App ID, an HTTPS origin, and a runtime service account in the selected project.' >&2
  exit 2
fi

if ! command -v gcloud >/dev/null; then
  echo 'Google Cloud CLI is required. Install it and run gcloud auth login.' >&2
  exit 1
fi

if [[ -z $(gcloud auth list --filter=status:ACTIVE --format='value(account)') ]]; then
  echo 'No active Google Cloud CLI account. Run gcloud auth login.' >&2
  exit 1
fi

gcloud run deploy "$service" \
  --project "$project" \
  --region "$region" \
  --source "$backend_dir" \
  --service-account "$service_account" \
  --allow-unauthenticated \
  --update-env-vars "NODE_ENV=production,GOOGLE_CLOUD_PROJECT=$project,CORS_ALLOWED_ORIGINS=$web_origin,ORIN_WEB_FIREBASE_APP_ID=$web_app_id,ORIN_PUBLIC_WEB_URL=$web_origin"

api_url=$(gcloud run services describe "$service" --project "$project" --region "$region" --format='value(status.url)')
if [[ ! $api_url =~ ^https://[a-zA-Z0-9.-]+$ ]]; then
  echo 'Cloud Run did not return a valid service URL.' >&2
  exit 1
fi
curl --fail --silent --show-error --retry 4 --retry-all-errors --max-time 15 "$api_url/health"
curl --fail --silent --show-error --max-time 15 --output /dev/null "$api_url/api/public-events"
printf '\nVITE_ORIN_API_URL=%s\n' "$api_url"
