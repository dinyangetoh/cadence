variable "prefix" {
  type = string
}

variable "github_org" {
  type = string
}

variable "github_repo" {
  type = string
}

variable "deploy_policy_json" {
  type    = string
  default = ""
}
