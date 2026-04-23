.PHONY: bootstrap up migrate seed dev dev-api dev-backend dev-web worker test evals down docker-build docker-build-lambda docker-build-gateway

bootstrap:
	cd backend/ai && uv sync --extra dev
	cd apps/web && npm install
	cd backend/api && npm install

up:
	docker compose -f docker-compose.dev.yml up -d

migrate:
	cd backend/ai && uv run alembic upgrade head

seed:
	cd backend/ai && PYTHONPATH=src uv run python ../../scripts/seed_demo.py

# Full stack: compose + migrate + FastAPI, worker, Nest :3001, web :3000. Needs backend/api/.env and backend/ai/.env (see each .env.example).
dev:
	./scripts/dev-local.sh

dev-api:
	cd backend/api && npm run start:dev

dev-backend:
	cd backend/ai && uv run uvicorn api.main:app --reload --host 0.0.0.0 --port 8000

dev-web:
	cd apps/web && npm run dev

worker:
	cd backend/ai && uv run python -m workers.runner

test:
	cd backend/ai && uv run pytest -q
	cd apps/web && npm test --if-present

evals:
	cd backend/ai && uv run python -m evals.run_ragas

down:
	docker compose -f docker-compose.dev.yml down -v

docker-build:
	docker build -t cadence-ai:local -f backend/ai/Dockerfile backend/ai

docker-build-lambda:
	docker build -t cadence-worker-lambda:local -f backend/ai/Dockerfile.lambda backend/ai

docker-build-gateway:
	docker build -t cadence-api:local -f backend/api/Dockerfile backend/api
