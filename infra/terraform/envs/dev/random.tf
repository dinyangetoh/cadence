resource "random_password" "jwt" {
  length  = 48
  special = false
}

resource "random_password" "internal_api" {
  length  = 48
  special = false
}
