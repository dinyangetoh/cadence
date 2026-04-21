variable "prefix" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "subnet_ids" {
  type = list(string)
}

variable "allowed_security_group_ids" {
  type = list(string)
}

variable "database_name" {
  type    = string
  default = "socialorbit"
}

variable "master_username" {
  type    = string
  default = "soadmin"
}

variable "engine_version" {
  type    = string
  default = "16.6"
}

variable "min_capacity" {
  type    = number
  default = 0.5
}

variable "max_capacity" {
  type    = number
  default = 2
}
