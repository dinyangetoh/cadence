output "log_group_web" {
  value = aws_cloudwatch_log_group.backend_web.name
}

output "log_group_worker" {
  value = aws_cloudwatch_log_group.backend_worker.name
}
