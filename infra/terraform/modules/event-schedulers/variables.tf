variable "prefix" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "brief_queue_arn" {
  type = string
}

variable "brief_queue_url" {
  type = string
}

variable "nudge_queue_arn" {
  type = string
}

variable "nudge_queue_url" {
  type = string
}

variable "brief_cron" {
  type    = string
  default = "cron(30 7 * * ? *)"
}

variable "nudge_cron" {
  type    = string
  default = "cron(0 12 * * ? *)"
}
