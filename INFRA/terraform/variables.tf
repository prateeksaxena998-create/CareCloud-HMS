variable "aws_region" {
  type    = string
  default = "ap-south-1"
}

variable "environment" {
  type    = string
  default = "prod"
}

variable "account_suffix" {
  type    = string
  default = "001"
}

variable "db_password" {
  type      = string
  sensitive = true
}
