terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

variable "region" { type = string }
variable "vpc_id" { type = string }
variable "public_subnet_id" { type = string }
variable "ami_id" {
  type        = string
  description = "An operator-maintained Linux AMI with Docker Compose and SSM agent installed."
}
variable "instance_type" {
  type    = string
  default = "t3.small"
}
variable "name" {
  type    = string
  default = "voiceflow"
}

provider "aws" {
  region = var.region
}

data "aws_iam_policy_document" "ec2_assume_role" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "host" {
  name               = "${var.name}-host"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume_role.json
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.host.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "host" {
  name = "${var.name}-host"
  role = aws_iam_role.host.name
}

resource "aws_security_group" "https" {
  name   = "${var.name}-https"
  vpc_id = var.vpc_id

  ingress {
    description = "TLS termination on the host"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_instance" "host" {
  ami                         = var.ami_id
  instance_type               = var.instance_type
  subnet_id                   = var.public_subnet_id
  associate_public_ip_address = true
  vpc_security_group_ids      = [aws_security_group.https.id]
  iam_instance_profile        = aws_iam_instance_profile.host.name

  root_block_device {
    encrypted   = true
    volume_size = 40
    volume_type = "gp3"
  }

  metadata_options {
    http_tokens = "required"
  }

  tags = { Name = var.name }
}

output "public_ip" { value = aws_instance.host.public_ip }
output "instance_id" { value = aws_instance.host.id }
