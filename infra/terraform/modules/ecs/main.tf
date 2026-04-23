resource "aws_ecs_cluster" "this" {
  name = "${var.prefix}-cluster"
}

resource "aws_lb" "public" {
  name               = "${var.prefix}-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [var.alb_security_group_id]
  subnets            = var.public_subnet_ids
}

resource "aws_lb" "internal" {
  name               = "${var.prefix}-internal-alb"
  internal           = true
  load_balancer_type = "application"
  security_groups    = [var.internal_alb_security_group_id]
  subnets            = var.public_subnet_ids
}

resource "aws_lb_target_group" "gateway" {
  name        = "${var.prefix}-gw"
  port        = 3000
  protocol    = "HTTP"
  vpc_id      = var.vpc_id
  target_type = "ip"

  health_check {
    enabled             = true
    path                = "/health"
    port                = "traffic-port"
    healthy_threshold   = 2
    unhealthy_threshold = 3
    timeout             = 5
    interval            = 30
    matcher             = "200"
  }
}

resource "aws_lb_target_group" "ai" {
  name        = "${var.prefix}-ai"
  port        = 8000
  protocol    = "HTTP"
  vpc_id      = var.vpc_id
  target_type = "ip"

  health_check {
    enabled             = true
    path                = "/health"
    healthy_threshold   = 2
    unhealthy_threshold = 3
    timeout             = 5
    interval            = 30
    matcher             = "200"
  }

  stickiness {
    type            = "lb_cookie"
    cookie_duration = 86400
    enabled         = true
  }
}

resource "aws_lb_listener" "public_http" {
  load_balancer_arn = aws_lb.public.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.gateway.arn
  }
}

resource "aws_lb_listener" "internal_http" {
  load_balancer_arn = aws_lb.internal.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.ai.arn
  }
}

data "aws_iam_policy_document" "ecs_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "execution" {
  name               = "${var.prefix}-ecs-exec"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume.json
}

resource "aws_iam_role_policy_attachment" "execution" {
  role       = aws_iam_role.execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

locals {
  ecs_secret_arns = distinct(concat(values(var.ai_task_secret_arns), values(var.gateway_task_secret_arns)))
}

data "aws_iam_policy_document" "execution_secrets" {
  count = length(local.ecs_secret_arns) > 0 ? 1 : 0
  statement {
    actions   = ["secretsmanager:GetSecretValue"]
    resources = local.ecs_secret_arns
  }
}

resource "aws_iam_role_policy" "execution_secrets" {
  count  = length(local.ecs_secret_arns) > 0 ? 1 : 0
  name   = "${var.prefix}-ecs-exec-secrets"
  role   = aws_iam_role.execution.id
  policy = data.aws_iam_policy_document.execution_secrets[0].json
}

resource "aws_iam_role" "task" {
  name               = "${var.prefix}-ecs-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume.json
}

data "aws_iam_policy_document" "task_sqs" {
  statement {
    actions = [
      "sqs:ReceiveMessage",
      "sqs:DeleteMessage",
      "sqs:GetQueueAttributes",
      "sqs:ChangeMessageVisibility",
      "sqs:SendMessage",
    ]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "task_sqs" {
  name   = "${var.prefix}-task-sqs"
  role   = aws_iam_role.task.id
  policy = data.aws_iam_policy_document.task_sqs.json
}

locals {
  ai_origin = "http://${aws_lb.internal.dns_name}"

  gateway_env_raw = [
    { name = "BACKEND_ORIGIN", value = local.ai_origin },
    { name = "INTERNAL_API_SECRET", value = var.internal_api_secret },
    { name = "PORT", value = "3000" },
    { name = "NODE_ENV", value = "production" },
    { name = "DATABASE_URL", value = replace(var.database_url, "postgresql+asyncpg://", "postgresql://") },
    { name = "JWT_SECRET", value = var.jwt_secret },
    { name = "VALKEY_URL", value = var.valkey_url },
    { name = "CORS_ORIGINS", value = var.public_web_origin },
  ]
  gateway_env     = [for e in local.gateway_env_raw : e if !contains(keys(var.gateway_task_secret_arns), e.name)]
  gateway_secrets = [for name, arn in var.gateway_task_secret_arns : { name = name, valueFrom = arn }]

  gateway_container = merge(
    {
      name      = "gateway"
      image     = var.gateway_image_uri
      essential = true
      portMappings = [{
        containerPort = 3000
        protocol      = "tcp"
      }]
      environment = local.gateway_env
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group"         = var.log_group_gateway
          "awslogs-region"        = var.aws_region
          "awslogs-stream-prefix" = "gateway"
        }
      }
    },
    length(local.gateway_secrets) > 0 ? { secrets = local.gateway_secrets } : {}
  )

  ai_env_raw = [
    { name = "DATABASE_URL", value = var.database_url },
    { name = "VALKEY_URL", value = var.valkey_url },
    { name = "SQS_BRIEF_SCAN_URL", value = var.sqs_brief_scan_url },
    { name = "SQS_NUDGE_SCAN_URL", value = var.sqs_nudge_scan_url },
    { name = "SQS_INTERACTION_INGEST_URL", value = var.sqs_interaction_ingest_url },
    { name = "JWT_SECRET", value = var.jwt_secret },
    { name = "INTERNAL_API_SECRET", value = var.internal_api_secret },
    { name = "ENV", value = "production" },
  ]
  ai_env     = [for e in local.ai_env_raw : e if !contains(keys(var.ai_task_secret_arns), e.name)]
  ai_secrets = [for name, arn in var.ai_task_secret_arns : { name = name, valueFrom = arn }]

  ai_container = merge(
    {
      name      = "backend-ai"
      image     = var.image_uri
      essential = true
      portMappings = [{
        containerPort = 8000
        protocol      = "tcp"
      }]
      environment = local.ai_env
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group"         = var.log_group_web
          "awslogs-region"        = var.aws_region
          "awslogs-stream-prefix" = "ai"
        }
      }
    },
    length(local.ai_secrets) > 0 ? { secrets = local.ai_secrets } : {}
  )
}

resource "aws_ecs_task_definition" "gateway" {
  family                   = "${var.prefix}-gateway"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn

  container_definitions = jsonencode([local.gateway_container])
}

resource "aws_ecs_task_definition" "ai" {
  family                   = "${var.prefix}-ai"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "512"
  memory                   = "1024"
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn

  container_definitions = jsonencode([local.ai_container])
}

resource "aws_ecs_service" "gateway" {
  name            = "${var.prefix}-gateway"
  cluster         = aws_ecs_cluster.this.id
  task_definition = aws_ecs_task_definition.gateway.arn
  desired_count   = var.desired_count_gateway
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = var.public_subnet_ids
    security_groups  = [var.ecs_tasks_security_group_id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.gateway.arn
    container_name   = "gateway"
    container_port   = 3000
  }

  depends_on = [aws_lb_listener.public_http]
}

resource "aws_ecs_service" "ai" {
  name            = "${var.prefix}-ai"
  cluster         = aws_ecs_cluster.this.id
  task_definition = aws_ecs_task_definition.ai.arn
  desired_count   = var.desired_count_ai
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = var.public_subnet_ids
    security_groups  = [var.ecs_tasks_security_group_id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.ai.arn
    container_name   = "backend-ai"
    container_port   = 8000
  }

  depends_on = [aws_lb_listener.internal_http]
}
