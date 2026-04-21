data "aws_caller_identity" "current" {}

data "aws_iam_policy_document" "scheduler_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["scheduler.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "scheduler" {
  name               = "${var.prefix}-scheduler"
  assume_role_policy = data.aws_iam_policy_document.scheduler_assume.json
}

data "aws_iam_policy_document" "scheduler_sqs" {
  statement {
    actions = [
      "sqs:SendMessage",
    ]
    resources = [
      var.brief_queue_arn,
      var.nudge_queue_arn,
    ]
  }
}

resource "aws_iam_role_policy" "scheduler_sqs" {
  name   = "${var.prefix}-scheduler-sqs"
  role   = aws_iam_role.scheduler.id
  policy = data.aws_iam_policy_document.scheduler_sqs.json
}

resource "aws_sqs_queue_policy" "brief" {
  queue_url = var.brief_queue_url
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "AllowSchedulerSend"
        Effect = "Allow"
        Principal = {
          Service = "scheduler.amazonaws.com"
        }
        Action   = "sqs:SendMessage"
        Resource = var.brief_queue_arn
        Condition = {
          ArnLike = {
            "aws:SourceArn" = "arn:aws:scheduler:${var.aws_region}:${data.aws_caller_identity.current.account_id}:schedule/*/*"
          }
        }
      }
    ]
  })
}

resource "aws_sqs_queue_policy" "nudge" {
  queue_url = var.nudge_queue_url
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "AllowSchedulerSend"
        Effect = "Allow"
        Principal = {
          Service = "scheduler.amazonaws.com"
        }
        Action   = "sqs:SendMessage"
        Resource = var.nudge_queue_arn
        Condition = {
          ArnLike = {
            "aws:SourceArn" = "arn:aws:scheduler:${var.aws_region}:${data.aws_caller_identity.current.account_id}:schedule/*/*"
          }
        }
      }
    ]
  })
}

resource "aws_scheduler_schedule" "brief_scan" {
  name        = "${var.prefix}-brief-scan"
  description = "Daily brief scan (07:30 UTC)"

  flexible_time_window {
    mode = "OFF"
  }

  schedule_expression = var.brief_cron

  target {
    arn      = var.brief_queue_arn
    role_arn = aws_iam_role.scheduler.arn

    input = jsonencode({ kind = "brief-scan" })
  }
}

resource "aws_scheduler_schedule" "nudge_scan" {
  name        = "${var.prefix}-nudge-scan"
  description = "Nudge scan"

  flexible_time_window {
    mode = "OFF"
  }

  schedule_expression = var.nudge_cron

  target {
    arn      = var.nudge_queue_arn
    role_arn = aws_iam_role.scheduler.arn

    input = jsonencode({ kind = "nudge-scan" })
  }
}
