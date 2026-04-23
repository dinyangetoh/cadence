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

Task definitions currently inject `DATABASE_URL`, `JWT_SECRET`, and Valkey/SQS URLs as plain environment variables from Terraform state. For production, move these to **AWS Secrets Manager** and reference them in `container_definitions` `secrets` blocks; keep ARNs in Terraform variables only.
