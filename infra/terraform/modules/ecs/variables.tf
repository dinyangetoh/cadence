variable "prefix" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "public_subnet_ids" {
  type = list(string)
}

variable "alb_security_group_id" {
  type = string
}

variable "internal_alb_security_group_id" {
  type = string
}

variable "ecs_tasks_security_group_id" {
  type = string
}

variable "gateway_image_uri" {
  type = string
}

variable "image_uri" {
  type        = string
  description = "FastAPI (AI) container image"
}

variable "internal_api_secret" {
  type        = string
  sensitive   = true
  description = "Shared secret for NestJS -> FastAPI (X-Internal-Secret)"
}

variable "database_url" {
  type      = string
  sensitive = true
}

variable "valkey_url" {
  type = string
}

variable "sqs_brief_scan_url" {
  type = string
}

variable "sqs_nudge_scan_url" {
  type = string
}

variable "sqs_interaction_ingest_url" {
  type = string
}

variable "log_group_gateway" {
  type = string
}

variable "log_group_web" {
  type        = string
  description = "CloudWatch log group for FastAPI (AI) tasks"
}

variable "desired_count_gateway" {
  type    = number
  default = 1
}

variable "desired_count_ai" {
  type    = number
  default = 1
}

variable "jwt_secret" {
  type      = string
  sensitive = true
  default   = "change-me-in-production-use-secrets-manager"
}

variable "public_web_origin" {
  type        = string
  default     = "http://localhost:3000"
  description = "Browser origin for CORS on the public Nest API (e.g. Vercel app URL)"
}

variable "ai_task_secret_arns" {
  type        = map(string)
  default     = {}
  description = "Map of container env name to Secrets Manager secret ARN for the FastAPI task. Keys listed here are omitted from plain environment and injected via the task secrets block."
}

variable "gateway_task_secret_arns" {
  type        = map(string)
  default     = {}
  description = "Map of container env name to Secrets Manager ARN for the Nest gateway task."
}
