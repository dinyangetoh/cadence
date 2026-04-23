data "aws_iam_policy_document" "lambda_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "worker_lambda" {
  name               = "${var.prefix}-worker-lambda"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}

resource "aws_iam_role_policy_attachment" "lambda_basic" {
  role       = aws_iam_role.worker_lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy_attachment" "lambda_vpc" {
  role       = aws_iam_role.worker_lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

locals {
  common_env = {
    ENV             = "production"
    DATABASE_URL    = var.database_url
    VALKEY_URL      = var.valkey_url
    JWT_SECRET      = var.jwt_secret
    PYTHONPATH      = "/var/task/src"
    AWS_REGION      = var.aws_region
    LANGCHAIN_TRACING_V2 = "false"
  }
}

resource "aws_lambda_function" "brief" {
  function_name = "${var.prefix}-brief-job"
  role          = aws_iam_role.worker_lambda.arn
  package_type  = "Image"
  image_uri     = var.image_uri
  timeout       = var.lambda_timeout_seconds
  memory_size   = var.lambda_memory_mb

  vpc_config {
    subnet_ids         = var.subnet_ids
    security_group_ids = var.lambda_security_group_ids
  }

  environment {
    variables = merge(local.common_env, { WORKER_JOB = "brief" })
  }

  depends_on = [
    aws_iam_role_policy_attachment.lambda_basic,
    aws_iam_role_policy_attachment.lambda_vpc,
  ]
}

resource "aws_lambda_function" "nudge" {
  function_name = "${var.prefix}-nudge-job"
  role          = aws_iam_role.worker_lambda.arn
  package_type  = "Image"
  image_uri     = var.image_uri
  timeout       = var.lambda_timeout_seconds
  memory_size   = var.lambda_memory_mb

  vpc_config {
    subnet_ids         = var.subnet_ids
    security_group_ids = var.lambda_security_group_ids
  }

  environment {
    variables = merge(local.common_env, { WORKER_JOB = "nudge" })
  }

  depends_on = [
    aws_iam_role_policy_attachment.lambda_basic,
    aws_iam_role_policy_attachment.lambda_vpc,
  ]
}

resource "aws_lambda_permission" "brief_sqs" {
  statement_id  = "AllowSQSInvokeBrief"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.brief.function_name
  principal     = "sqs.amazonaws.com"
  source_arn    = var.brief_queue_arn
}

resource "aws_lambda_permission" "nudge_sqs" {
  statement_id  = "AllowSQSInvokeNudge"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.nudge.function_name
  principal     = "sqs.amazonaws.com"
  source_arn    = var.nudge_queue_arn
}

resource "aws_lambda_event_source_mapping" "brief" {
  event_source_arn = var.brief_queue_arn
  function_name    = aws_lambda_function.brief.arn
  batch_size       = 1
  function_response_types = ["ReportBatchItemFailures"]
}

resource "aws_lambda_event_source_mapping" "nudge" {
  event_source_arn = var.nudge_queue_arn
  function_name    = aws_lambda_function.nudge.arn
  batch_size       = 1
  function_response_types = ["ReportBatchItemFailures"]
}
