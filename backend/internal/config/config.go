package config

import (
	"log"
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	Port               string
	DatabaseURL        string
	JWTSecret          string
	CorsAllowedOrigins string
}

func Load() *Config {
	// Try loading from .env if present (don't fail if not present since Docker env files will pass these)
	_ = godotenv.Load()

	port := getEnv("PORT", "8080")
	dbURL := getEnv("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/leave_management?sslmode=disable")
	jwtSecret := getEnv("JWT_SECRET", "super_secret_jwt_key_change_me_in_prod")
	corsOrigins := getEnv("CORS_ALLOWED_ORIGINS", "*")

	if dbURL == "" {
		log.Fatal("DATABASE_URL environment variable is required")
	}

	return &Config{
		Port:               port,
		DatabaseURL:        dbURL,
		JWTSecret:          jwtSecret,
		CorsAllowedOrigins: corsOrigins,
	}
}

func getEnv(key, defaultVal string) string {
	if val, ok := os.LookupEnv(key); ok {
		return val
	}
	return defaultVal
}
