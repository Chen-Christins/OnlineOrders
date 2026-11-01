.PHONY: run build test vet fmt docker-up docker-down

run:
	go run ./cmd/api

build:
	go build -o bin/api ./cmd/api

test:
	go test ./...

vet:
	go vet ./...

fmt:
	gofmt -w .

docker-up:
	docker compose up --build -d

docker-down:
	docker compose down
