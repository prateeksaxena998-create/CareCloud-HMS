terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

# 1. KMS Key for AES-256 Encryption at Rest (RDS, DocumentDB, S3)
resource "aws_kms_key" "hms_kms" {
  description             = "Cloud-Based HMS AES-256 Master Key"
  deletion_window_in_days = 7
  enable_key_rotation     = true
}

# 2. VPC & Multi-Zone Subnets (99.9% Availability)
resource "aws_vpc" "hms_vpc" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
  tags                 = { Name = "hms-vpc-${var.environment}" }
}

resource "aws_subnet" "private_a" {
  vpc_id            = aws_vpc.hms_vpc.id
  cidr_block        = "10.0.1.0/24"
  availability_zone = "${var.aws_region}a"
}

resource "aws_subnet" "private_b" {
  vpc_id            = aws_vpc.hms_vpc.id
  cidr_block        = "10.0.2.0/24"
  availability_zone = "${var.aws_region}b"
}

# 3. Encrypted S3 Bucket for Diagnostic Scans & Backups
resource "aws_s3_bucket" "clinical_attachments" {
  bucket = "hms-clinical-attachments-${var.environment}-${var.account_suffix}"
}

resource "aws_s3_bucket_server_side_encryption_configuration" "s3_aes256" {
  bucket = aws_s3_bucket.clinical_attachments.id
  rule {
    apply_server_side_encryption_by_default {
      kms_master_key_id = aws_kms_key.hms_kms.arn
      sse_algorithm     = "aws:kms"
    }
  }
}

# 4. Managed PostgreSQL 15 RDS (Multi-AZ + KMS Encrypted)
resource "aws_db_subnet_group" "hms_db_subnets" {
  name       = "hms-db-subnets-${var.environment}"
  subnet_ids = [aws_subnet.private_a.id, aws_subnet.private_b.id]
}

resource "aws_db_instance" "hms_postgres" {
  identifier              = "hms-postgres-${var.environment}"
  engine                  = "postgres"
  engine_version          = "15.7"
  instance_class          = "db.t4g.medium"
  allocated_storage       = 20
  db_name                 = "hms_db"
  username                = "hms_app"
  password                = var.db_password
  db_subnet_group_name    = aws_db_subnet_group.hms_db_subnets.name
  multi_az                = true
  storage_encrypted       = true
  kms_key_id              = aws_kms_key.hms_kms.arn
  skip_final_snapshot     = true
}

# 5. Redis Cluster (Sessions & Distributed Slot Locks)
resource "aws_elasticache_subnet_group" "hms_redis_subnets" {
  name       = "hms-redis-subnets-${var.environment}"
  subnet_ids = [aws_subnet.private_a.id, aws_subnet.private_b.id]
}

resource "aws_elasticache_cluster" "hms_redis" {
  cluster_id           = "hms-redis-${var.environment}"
  engine               = "redis"
  engine_version       = "7.0"
  node_type            = "cache.t4g.micro"
  num_cache_nodes      = 1
  subnet_group_name    = aws_elasticache_subnet_group.hms_redis_subnets.name
}
