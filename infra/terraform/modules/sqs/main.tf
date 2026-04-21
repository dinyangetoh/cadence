locals {
  queues = {
    brief-scan         = "brief-scan"
    nudge-scan         = "nudge-scan"
    interaction-ingest = "interaction-ingest"
  }
}

resource "aws_sqs_queue" "dlq" {
  for_each = local.queues

  name                      = "${var.prefix}-${each.key}-dlq"
  message_retention_seconds = 1209600
}

resource "aws_sqs_queue" "main" {
  for_each = local.queues

  name                       = "${var.prefix}-${each.key}"
  visibility_timeout_seconds = var.visibility_timeout_seconds
  receive_wait_time_seconds  = 20

  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dlq[each.key].arn
    maxReceiveCount     = 3
  })
}
