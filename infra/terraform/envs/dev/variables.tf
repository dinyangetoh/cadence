variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "project" {
  type    = string
  default = "socialorbit"
}

variable "environment" {
  type    = string
  default = "dev"
}

variable "github_org" {
  type        = string
  description = "GitHub org or user for OIDC trust"
  default     = ""
}

variable "github_repo" {
  type        = string
  description = "Repository name (without org)"
  default     = "social-orbit"
}

variable "container_image" {
  type        = string
  description = "Full ECR image URI including tag; leave empty to use ECR repo :latest"
  default     = ""
}

variable "jwt_secret" {
  type        = string
  description = "JWT signing secret for ECS tasks (use AWS Secrets Manager in production)"
  sensitive   = true
  default     = ""
}

variable "web_bucket_suffix" {
  type        = string
  description = "Globally unique S3 suffix for static site bucket"
  default     = ""
}
