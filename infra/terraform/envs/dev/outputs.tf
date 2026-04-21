output "ecr_repository_url" {
  value = module.ecr.repository_url
}

output "alb_dns_name" {
  value = module.ecs.alb_dns_name
}

output "cloudfront_domain" {
  value = module.s3_cdn.cloudfront_domain
}

output "s3_bucket_id" {
  value = module.s3_cdn.bucket_id
}

output "github_actions_role_arn" {
  value     = try(module.iam_oidc[0].role_arn, null)
  sensitive = false
}

output "sqs_queue_urls" {
  value = module.sqs.queue_urls
}

output "aurora_endpoint" {
  value     = module.aurora.endpoint
  sensitive = false
}
