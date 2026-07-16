.PHONY: infra setup dev worker test e2e dry-run check migrate seed down logs

infra:
	docker compose up -d postgres redis

setup: infra
	npm run setup

dev:
	npm run dev

worker:
	npm run worker

test:
	npm run test

e2e:
	npm run test:e2e

dry-run:
	npm run dry-run

check:
	npm run check

migrate:
	npm run db:migrate

seed:
	npm run db:seed

down:
	docker compose down

logs:
	docker compose logs -f postgres redis
