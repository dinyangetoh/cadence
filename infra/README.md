# Infrastructure

Terraform modules under `terraform/modules/` and environment root `terraform/envs/dev/`.

## First-time apply (dev)

1. Configure AWS credentials (`aws configure` or env vars).
2. Build and push the backend image to ECR **before** the first ECS deploy completes, or the service will fail to pull `latest`:

   ```bash
   aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin <account>.dkr.ecr.us-east-1.amazonaws.com
   docker build -t <ecr_url>:latest -f backend/ai/Dockerfile backend/ai
   docker push <ecr_url>:latest
   ```

3. From `terraform/envs/dev/`:

   ```bash
   terraform init
   terraform plan
   terraform apply
   ```

4. Optional: enable GitHub OIDC deploy role by setting `github_org` (and optionally `github_repo`) in a `terraform.tfvars`. Output `github_actions_role_arn` is the `AWS_ROLE_ARN` for CI deploy jobs.

5. After Aurora is up, run Alembic (one-off ECS task or locally with tunnel): enable **`CREATE EXTENSION IF NOT EXISTS vector`** on the DB if not already in migrations.

## Secrets (A14)

By default, dev still passes `DATABASE_URL`, `JWT_SECRET`, `INTERNAL_API_SECRET`, and Valkey/SQS URLs as plain environment variables from Terraform.

For production, create Secrets Manager secrets (string or JSON) and wire them through the **`ecs`** module:

- `ai_task_secret_arns` — map of **container env name** → secret **ARN** (e.g. `DATABASE_URL`, `JWT_SECRET`, `INTERNAL_API_SECRET`). Keys listed here are **removed** from the plain `environment` list and injected via the task `secrets` block.
- `gateway_task_secret_arns` — same for the Nest task (typically `INTERNAL_API_SECRET`).

The module attaches **`secretsmanager:GetSecretValue`** on those ARNs to the **ECS task execution role** when either map is non-empty. Use the full secret ARN (or the `...-xxxx` suffix form for versioned JSON keys per AWS docs).

Rotation: update the secret value in Secrets Manager; ECS tasks pick up new values on the **next deployment** (new task revision).

## Nest gateway → FastAPI (design §6)

The **Nest** ECS service must set `BACKEND_ORIGIN` to the **internal** URL of the FastAPI service (internal ALB or service discovery), and `INTERNAL_API_SECRET` must match the AI service. The gateway injects `x-internal-secret` on proxied requests.

## Smoke (A15)

After deploy:

```bash
CADENCE_API_URL="https://your-public-gateway-or-ai-url" ./scripts/smoke_aws.sh
```

Confirm worker tasks poll SQS and can reach Valkey/Postgres (see CloudWatch logs).

## CI/CD (design §14)

GitHub Actions OIDC role should be scoped to ECR push + `ecs:UpdateService` + Lambda deploy. Order: run **Alembic** (or one-off migrate task) before forcing new ECS deployments.
