# Build stage
FROM golang:alpine AS builder

WORKDIR /app

# Download dependencies
COPY backend/go.mod ./
RUN go mod download

# Copy source code and db files
COPY backend/ ./
# Download and tidy dependencies
RUN go mod tidy
# Build the Go application
RUN CGO_ENABLED=0 GOOS=linux go build -a -installsuffix cgo -o main cmd/server/main.go

# Final runtime stage
FROM alpine:latest  

RUN apk --no-cache add ca-certificates tzdata

WORKDIR /app/

# Copy binary from builder
COPY --from=builder /app/main .

# Copy database migrations and seed files into runtime image for auto-migrations
COPY db/ /app/db/

EXPOSE 8080

CMD ["./main"]
