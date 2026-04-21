.PHONY: bootstrap up migrate seed dev worker test evals down docker-build

bootstrap:
	cd backend && uv sync --extra dev
	cd web && npm install

up:
	docker compose -f docker-compose.dev.yml up -d

migrate:
	cd backend && uv run alembic upgrade head

seed:
	cd backend && uv run python -m tools.seed_demo

dev:
	docker compose -f docker-compose.dev.yml up -d
	@echo "Run in two terminals: make dev-backend   and   make dev-web"

dev-backend:
	cd backend && uv run uvicorn api.main:app --reload --host 0.0.0.0 --port 8000

dev-web:
	cd web && npm run dev

worker:
	cd backend && uv run python -m workers.runner

test:
	cd backend && uv run pytest -q
	cd web && npm test --if-present

evals:
	cd backend && uv run python -m evals.run_ragas

down:
	docker compose -f docker-compose.dev.yml down -v

docker-build:
	docker build -t socialorbit-backend:local -f backend/Dockerfile backend
