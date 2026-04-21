locals {
  prefix = "${var.project}-${var.environment}"

  bucket_name = var.web_bucket_suffix != "" ? "${local.prefix}-web-${var.web_bucket_suffix}" : "${local.prefix}-web-${data.aws_caller_identity.current.account_id}"

  image_uri = var.container_image != "" ? var.container_image : "${module.ecr.repository_url}:latest"

  jwt = var.jwt_secret != "" ? var.jwt_secret : random_password.jwt.result

  db_url = format(
    "postgresql+asyncpg://%s:%s@%s:%s/%s",
    module.aurora.master_username,
    module.aurora.master_password,
    module.aurora.endpoint,
    module.aurora.port,
    "socialorbit"
  )

  valkey_host = coalesce(
    module.valkey.configuration_endpoint_address,
    module.valkey.primary_endpoint_address,
  )

  valkey_url = "redis://${local.valkey_host}:${module.valkey.port}/0"
}
