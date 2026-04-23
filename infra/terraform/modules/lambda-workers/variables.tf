variable "prefix" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "subnet_ids" {
  type = list(string)
}

variable "lambda_security_group_ids" {
  type        = list(string)
  description = "SGs for Lambda ENIs (e.g. same as ECS tasks for DB/Valkey access)."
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

variable "jwt_secret" {
  type      = string
  sensitive = true
}

variable "brief_queue_arn" {
  type = string
}

variable "nudge_queue_arn" {
  type = string
}

variable "lambda_timeout_seconds" {
  type    = number
  default = 300
}

variable "lambda_memory_mb" {
  type    = number
  default = 1024
}
