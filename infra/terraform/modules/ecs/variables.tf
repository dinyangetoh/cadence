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

variable "ecs_tasks_security_group_id" {
  type = string
}

variable "image_uri" {
  type = string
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

variable "log_group_web" {
  type = string
}

variable "log_group_worker" {
  type = string
}

variable "desired_count_web" {
  type    = number
  default = 1
}

variable "desired_count_worker" {
  type    = number
  default = 1
}

variable "jwt_secret" {
  type      = string
  sensitive = true
  default   = "change-me-in-production-use-secrets-manager"
}
