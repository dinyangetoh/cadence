module "network" {
  source = "../../modules/network-data"
}

module "ecr" {
  source          = "../../modules/ecr"
  repository_name = "${local.prefix}-backend"
}

module "sqs" {
  source = "../../modules/sqs"
  prefix = local.prefix
}

module "observability" {
  source      = "../../modules/observability"
  prefix      = var.project
  environment = var.environment
}

module "aurora" {
  source                     = "../../modules/aurora"
  prefix                     = local.prefix
  vpc_id                     = module.network.vpc_id
  subnet_ids                 = module.network.subnet_ids
  allowed_security_group_ids = [aws_security_group.ecs_tasks.id]
  engine_version             = "16.4"
}

module "valkey" {
  source                     = "../../modules/valkey"
  prefix                     = local.prefix
  vpc_id                     = module.network.vpc_id
  subnet_ids                 = module.network.subnet_ids
  allowed_security_group_ids = [aws_security_group.ecs_tasks.id]
}

module "ecs" {
  source = "../../modules/ecs"

  prefix                         = local.prefix
  aws_region                     = var.aws_region
  vpc_id                         = module.network.vpc_id
  public_subnet_ids              = module.network.subnet_ids
  alb_security_group_id          = aws_security_group.alb.id
  internal_alb_security_group_id = aws_security_group.internal_alb.id
  ecs_tasks_security_group_id    = aws_security_group.ecs_tasks.id
  gateway_image_uri              = local.gateway_image_uri
  image_uri                      = local.image_uri
  internal_api_secret            = random_password.internal_api.result
  database_url                   = local.db_url
  valkey_url                     = local.valkey_url
  public_web_origin              = var.web_cors_origin
  sqs_brief_scan_url             = module.sqs.queue_urls["brief-scan"]
  sqs_nudge_scan_url             = module.sqs.queue_urls["nudge-scan"]
  sqs_interaction_ingest_url     = module.sqs.queue_urls["interaction-ingest"]
  log_group_gateway              = module.observability.log_group_gateway
  log_group_web                  = module.observability.log_group_web
  jwt_secret                     = local.jwt

  depends_on = [module.aurora, module.valkey]
}

module "lambda_workers" {
  source = "../../modules/lambda-workers"

  prefix                    = local.prefix
  aws_region                = var.aws_region
  vpc_id                    = module.network.vpc_id
  subnet_ids                = module.network.subnet_ids
  lambda_security_group_ids = [aws_security_group.ecs_tasks.id]
  image_uri                 = local.lambda_image_uri
  database_url              = local.db_url
  valkey_url                = local.valkey_url
  jwt_secret                = local.jwt
  brief_queue_arn           = module.sqs.queue_arns["brief-scan"]
  nudge_queue_arn           = module.sqs.queue_arns["nudge-scan"]

  depends_on = [module.sqs, module.aurora, module.valkey]
}

module "event_schedulers" {
  source          = "../../modules/event-schedulers"
  prefix          = local.prefix
  aws_region      = var.aws_region
  brief_queue_arn = module.sqs.queue_arns["brief-scan"]
  brief_queue_url = module.sqs.queue_urls["brief-scan"]
  nudge_queue_arn = module.sqs.queue_arns["nudge-scan"]
  nudge_queue_url = module.sqs.queue_urls["nudge-scan"]
}

module "s3_cdn" {
  source      = "../../modules/s3-cdn"
  prefix      = local.prefix
  bucket_name = local.bucket_name
}

module "iam_oidc" {
  count  = var.github_org != "" ? 1 : 0
  source = "../../modules/iam-oidc"

  prefix             = local.prefix
  github_org         = var.github_org
  github_repo        = var.github_repo
  deploy_policy_json = data.aws_iam_policy_document.github_deploy.json
}

data "aws_iam_policy_document" "github_deploy" {
  statement {
    sid = "ECRAuth"
    actions = [
      "ecr:GetAuthorizationToken",
    ]
    resources = ["*"]
  }

  statement {
    sid = "ECRPush"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:CompleteLayerUpload",
      "ecr:InitiateLayerUpload",
      "ecr:PutImage",
      "ecr:UploadLayerPart",
      "ecr:BatchGetImage",
    ]
    resources = [module.ecr.repository_arn]
  }

  statement {
    sid = "ECS"
    actions = [
      "ecs:DescribeServices",
      "ecs:DescribeTaskDefinition",
      "ecs:RegisterTaskDefinition",
      "ecs:UpdateService",
    ]
    resources = ["*"]
  }

  statement {
    sid = "PassRole"
    actions = [
      "iam:PassRole",
    ]
    resources = ["*"]
    condition {
      test     = "StringLike"
      variable = "iam:PassedToService"
      values   = ["ecs-tasks.amazonaws.com"]
    }
  }
}
