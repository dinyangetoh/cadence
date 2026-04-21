resource "random_password" "jwt" {
  length  = 48
  special = false
}
