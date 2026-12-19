.PHONY: init bootstrap up down probe scan-secrets scan-sast scan-hadolint scan-trivy scan-zap-py scan-zap-web scan-zap-juice scan-all

init:
	mkdir -p reports && chmod 777 reports

bootstrap:
	cd apps/ts-web && npm install --package-lock-only

up:
	docker compose up -d --build

down:
	docker compose down -v

probe:
	python3 scripts/attack_probe.py

scan-secrets:
	docker compose --profile scan run --rm gitleaks

scan-sast: init
	docker compose --profile scan run --rm semgrep

scan-hadolint:
	docker compose --profile scan run --rm hadolint

scan-trivy:
	docker compose --profile scan run --rm trivy-fs

scan-zap-py: init
	docker compose --profile scan run --rm zap-python

scan-zap-web: init
	docker compose --profile scan run --rm zap-web

scan-zap-juice: init
	docker compose --profile scan run --rm zap-juiceshop

scan-all: scan-secrets scan-sast scan-hadolint scan-trivy scan-zap-py scan-zap-web
