# Optional AWS Infrastructure Deployment Template for SparkAI
# Not provisioned automatically in the local runtime; deploy via `terraform init && terraform plan`.

terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "environment" {
  type    = string
  default = "production"
}

provider "aws" {
  region = var.aws_region
}

resource "aws_s3_bucket" "sparkai_artifacts" {
  bucket_prefix = "sparkai-${var.environment}-artifacts-"
}

resource "aws_s3_bucket_server_side_encryption_configuration" "artifacts_sse" {
  bucket = aws_s3_bucket.sparkai_artifacts.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

output "artifacts_bucket_name" {
  value = aws_s3_bucket.sparkai_artifacts.bucket
}
