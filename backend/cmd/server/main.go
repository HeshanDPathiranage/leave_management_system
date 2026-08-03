package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"backend/internal/config"
	"backend/internal/domain"
	"backend/internal/handler"
	"backend/internal/repository"
	"backend/internal/service"
	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	log.Println("Starting Leave Management System Backend...")

	// 1. Load configuration
	cfg := config.Load()

	// 2. Establish connection to Postgres
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	dbPool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("Unable to connect to database: %v\n", err)
	}
	defer dbPool.Close()

	// Ping database to ensure connection is live
	if err := dbPool.Ping(ctx); err != nil {
		log.Fatalf("Database ping failed: %v\n", err)
	}
	log.Println("Connected to database successfully!")

	// 3. Run migrations and seed data programmatically if tables don't exist
	if err := runMigrationsIfNeeded(dbPool); err != nil {
		log.Fatalf("Failed to run migrations: %v\n", err)
	}

	// 4. Initialize clean architecture layers
	userRepo := repository.NewUserRepository(dbPool)
	leaveRepo := repository.NewLeaveRepository(dbPool)

	authService := service.NewAuthService(userRepo, cfg.JWTSecret)
	userService := service.NewUserService(userRepo)
	leaveService := service.NewLeaveService(leaveRepo, userRepo)

	authHandler := handler.NewAuthHandler(authService, userService)
	userHandler := handler.NewUserHandler(userService)
	leaveHandler := handler.NewLeaveHandler(leaveService, userService)

	// 5. Setup Router
	gin.SetMode(gin.ReleaseMode)
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())
	r.Use(handler.CorsMiddleware(cfg.CorsAllowedOrigins))

	// Base API route
	api := r.Group("/api")
	{
		// Authentication
		api.POST("/auth/login", authHandler.Login)

		// Authenticated Routes
		auth := api.Group("")
		auth.Use(handler.AuthMiddleware(authService))
		{
			auth.GET("/auth/me", authHandler.Me)
			auth.GET("/dashboard/summary", leaveHandler.GetDashboardSummary)

			// Leave Request CRUD & status modifications
			auth.GET("/leave-requests", leaveHandler.ListRequests)
			auth.POST("/leave-requests", leaveHandler.CreateRequest)
			auth.GET("/leave-requests/:id", leaveHandler.GetByID)
			auth.DELETE("/leave-requests/:id", leaveHandler.Cancel)

			// Approvals
			auth.POST("/leave-requests/:id/approve", handler.RequireRole(domain.RoleManager, domain.RoleAdmin), leaveHandler.Approve)
			auth.POST("/leave-requests/:id/reject", handler.RequireRole(domain.RoleManager, domain.RoleAdmin), leaveHandler.Reject)

			// Leave Types
			auth.GET("/leave-types", leaveHandler.ListLeaveTypes)

			// Employee Management
			auth.GET("/employees", handler.RequireRole(domain.RoleManager, domain.RoleAdmin), userHandler.List)
			auth.GET("/employees/:id", userHandler.GetByID)
			auth.GET("/employees/:id/balances", userHandler.GetBalances)

			auth.POST("/employees", handler.RequireRole(domain.RoleAdmin), userHandler.Create)
			auth.PUT("/employees/:id", handler.RequireRole(domain.RoleAdmin), userHandler.Update)
			auth.DELETE("/employees/:id", handler.RequireRole(domain.RoleAdmin), userHandler.Delete)
		}
	}

	// Health check route
	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "healthy", "time": time.Now().Format(time.RFC3339)})
	})

	serverAddr := ":" + cfg.Port
	log.Printf("Server listening on http://localhost%s\n", serverAddr)
	if err := r.Run(serverAddr); err != nil {
		log.Fatalf("Server run failed: %v", err)
	}
}

// Helper function to find and run migration and seed scripts
func runMigrationsIfNeeded(db *pgxpool.Pool) error {
	ctx := context.Background()

	// Check if 'users' table exists
	checkQuery := `
		SELECT EXISTS (
			SELECT FROM information_schema.tables 
			WHERE table_schema = 'public' 
			AND table_name = 'users'
		);`
	
	var exists bool
	err := db.QueryRow(ctx, checkQuery).Scan(&exists)
	if err != nil {
		return fmt.Errorf("checking schema existence: %w", err)
	}

	if exists {
		log.Println("Database schema already exists. Skipping migrations.")
		return nil
	}

	log.Println("Database schema not found. Initializing migrations and seeding...")

	// Locate files (checking root and sub-dirs to handle different execution Cwds)
	migrationPaths := []string{
		"./db/migrations/000001_init_schema.up.sql",
		"../db/migrations/000001_init_schema.up.sql",
		"../../db/migrations/000001_init_schema.up.sql",
	}
	seedPaths := []string{
		"./db/seeds/seed_data.sql",
		"../db/seeds/seed_data.sql",
		"../../db/seeds/seed_data.sql",
	}

	var schemaPath, seedPath string
	for _, p := range migrationPaths {
		if _, err := os.Stat(p); err == nil {
			schemaPath = p
			break
		}
	}
	for _, p := range seedPaths {
		if _, err := os.Stat(p); err == nil {
			seedPath = p
			break
		}
	}

	if schemaPath == "" || seedPath == "" {
		// Try dynamic search relative to executable path
		exePath, err := os.Executable()
		if err == nil {
			baseDir := filepath.Dir(exePath)
			p1 := filepath.Join(baseDir, "db/migrations/000001_init_schema.up.sql")
			p2 := filepath.Join(baseDir, "db/seeds/seed_data.sql")
			if _, err := os.Stat(p1); err == nil {
				schemaPath = p1
			}
			if _, err := os.Stat(p2); err == nil {
				seedPath = p2
			}
		}
	}

	if schemaPath == "" || seedPath == "" {
		return fmt.Errorf("migration or seed files could not be located (tried current and parent directories)")
	}

	// Read and run migration file
	log.Printf("Executing schema migration from: %s\n", schemaPath)
	migrationSQL, err := os.ReadFile(schemaPath)
	if err != nil {
		return fmt.Errorf("reading migration schema: %w", err)
	}

	_, err = db.Exec(ctx, string(migrationSQL))
	if err != nil {
		return fmt.Errorf("executing migration SQL: %w", err)
	}
	log.Println("Database schema created successfully!")

	// Read and run seed file
	log.Printf("Executing seed data from: %s\n", seedPath)
	seedSQL, err := os.ReadFile(seedPath)
	if err != nil {
		return fmt.Errorf("reading seed data: %w", err)
	}

	_, err = db.Exec(ctx, string(seedSQL))
	if err != nil {
		return fmt.Errorf("executing seed SQL: %w", err)
	}
	log.Println("Database seeding completed successfully!")

	return nil
}
