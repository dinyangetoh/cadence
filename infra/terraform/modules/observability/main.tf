resource "aws_cloudwatch_log_group" "backend_web" {
  name              = "/${var.prefix}/${var.environment}/backend-web"
  retention_in_days = var.log_retention_days
}

resource "aws_cloudwatch_log_group" "backend_worker" {
  name              = "/${var.prefix}/${var.environment}/backend-worker"
  retention_in_days = var.log_retention_days
}

resource "aws_cloudwatch_log_group" "gateway" {
  name              = "/${var.prefix}/${var.environment}/gateway"
  retention_in_days = var.log_retention_days
}
