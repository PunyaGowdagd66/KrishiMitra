# KrishiMitra – IBM Cloud Deployment Guide

## Prerequisites
1. IBM Cloud CLI (`ibmcloud`) with Code Engine (`ce`) and Container Registry (`cr`) plugins installed.
2. Provisioned **IBM Cloud Databases for PostgreSQL** instance (with `pgvector` extension enabled).
3. **IBM watsonx.ai** project ID and IAM API key (`WATSONX_API_KEY`, `WATSONX_PROJECT_ID`, `WATSONX_URL`, `WATSONX_MODEL_ID=ibm/granite-3-8b-instruct`).

## Step 1: Build & Push Container Image
```bash
ibmcloud login --sso
ibmcloud target -r us-south -g Default
ibmcloud cr namespace-add krishimitra-ns
docker build -t us.icr.io/krishimitra-ns/krishimitra:v1 .
ibmcloud cr login
docker push us.icr.io/krishimitra-ns/krishimitra:v1
```

## Step 2: Run Alembic Migrations
```bash
export DATABASE_URL="postgresql+psycopg2://<user>:<pass>@<ibm-postgres-host>:<port>/ibmclouddb?sslmode=require"
alembic -c database/migrations/alembic.ini upgrade head
```

## Step 3: Deploy to IBM Cloud Code Engine
```bash
ibmcloud ce project create --name krishimitra-prod
ibmcloud ce secret create --name krishimitra-secrets \
  --from-literal DATABASE_URL="$DATABASE_URL" \
  --from-literal JWT_SECRET="$(openssl rand -hex 32)" \
  --from-literal WATSONX_API_KEY="$WATSONX_API_KEY" \
  --from-literal WATSONX_PROJECT_ID="$WATSONX_PROJECT_ID" \
  --from-literal WATSONX_URL="https://us-south.ml.cloud.ibm.com" \
  --from-literal WATSONX_MODEL_ID="ibm/granite-3-8b-instruct" \
  --from-literal GEMINI_API_KEY="$GEMINI_API_KEY"

ibmcloud ce app create --name krishimitra-api \
  --image us.icr.io/krishimitra-ns/krishimitra:v1 \
  --port 8080 --min-scale 1 --max-scale 5 \
  --env-from-secret krishimitra-secrets
```

## Troubleshooting
- **Health Check Failing**: Verify `/api/health` returns HTTP 200 and PostgreSQL `sslmode=require` is included in `DATABASE_URL`.
- **watsonx.ai 401/403**: Confirm the IBM Cloud IAM API key has `Writer` or `Viewer` role on the watsonx.ai Runtime service and `WATSONX_PROJECT_ID` matches the target region (`us-south`, `eu-de`, `jp-tok`).
- **DEMO MODE Displayed**: Indicates `WATSONX_API_KEY` or `WATSONX_PROJECT_ID` is absent; set both in Code Engine secrets and redeploy.
