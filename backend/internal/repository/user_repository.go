package repository

import (
	"context"
	"errors"
	"fmt"

	"backend/internal/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrUserNotFound = errors.New("user not found")
	ErrEmailExists  = errors.New("email already exists")
)

type UserRepository interface {
	Create(ctx context.Context, user *domain.User, passwordHash string) error
	GetByID(ctx context.Context, id int) (*domain.User, error)
	GetByEmail(ctx context.Context, email string) (*domain.User, error)
	List(ctx context.Context) ([]domain.User, error)
	Update(ctx context.Context, user *domain.User) error
	Delete(ctx context.Context, id int) error
	GetBalances(ctx context.Context, userID int) ([]domain.LeaveBalance, error)
	UpdateBalance(ctx context.Context, userID int, leaveTypeID int, usedDelta float64) error
}

type postgresUserRepository struct {
	db *pgxpool.Pool
}

func NewUserRepository(db *pgxpool.Pool) UserRepository {
	return &postgresUserRepository{db: db}
}

func (r *postgresUserRepository) Create(ctx context.Context, user *domain.User, passwordHash string) error {
	// Start transaction so we create user and insert initial leave balances atomically
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	// Insert user
	query := `
		INSERT INTO users (name, email, password_hash, role, department, join_date)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, created_at, updated_at`

	err = tx.QueryRow(ctx, query, user.Name, user.Email, passwordHash, user.Role, user.Department, user.JoinDate).
		Scan(&user.ID, &user.CreatedAt, &user.UpdatedAt)
	if err != nil {
		// Check for duplicate key error (23505 standard pg code)
		return fmt.Errorf("create user: %w", err)
	}

	// Fetch all leave types to seed default balances
	rows, err := tx.Query(ctx, "SELECT id, default_days FROM leave_types")
	if err != nil {
		return fmt.Errorf("fetch leave types: %w", err)
	}
	defer rows.Close()

	type balanceSeed struct {
		typeID      int
		defaultDays float64
	}
	var seeds []balanceSeed
	for rows.Next() {
		var s balanceSeed
		if err := rows.Scan(&s.typeID, &s.defaultDays); err != nil {
			return err
		}
		seeds = append(seeds, s)
	}

	// Insert leave balances
	for _, seed := range seeds {
		balanceQuery := `
			INSERT INTO leave_balances (user_id, leave_type_id, allocated, used)
			VALUES ($1, $2, $3, 0.00)`
		_, err = tx.Exec(ctx, balanceQuery, user.ID, seed.typeID, seed.defaultDays)
		if err != nil {
			return fmt.Errorf("insert leave balance: %w", err)
		}
	}

	return tx.Commit(ctx)
}

func (r *postgresUserRepository) GetByID(ctx context.Context, id int) (*domain.User, error) {
	query := `
		SELECT id, name, email, password_hash, role, department, join_date, created_at, updated_at
		FROM users
		WHERE id = $1`

	var u domain.User
	err := r.db.QueryRow(ctx, query, id).Scan(
		&u.ID, &u.Name, &u.Email, &u.PasswordHash, &u.Role, &u.Department, &u.JoinDate, &u.CreatedAt, &u.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, err
	}
	return &u, nil
}

func (r *postgresUserRepository) GetByEmail(ctx context.Context, email string) (*domain.User, error) {
	query := `
		SELECT id, name, email, password_hash, role, department, join_date, created_at, updated_at
		FROM users
		WHERE email = $1`

	var u domain.User
	err := r.db.QueryRow(ctx, query, email).Scan(
		&u.ID, &u.Name, &u.Email, &u.PasswordHash, &u.Role, &u.Department, &u.JoinDate, &u.CreatedAt, &u.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, err
	}
	return &u, nil
}

func (r *postgresUserRepository) List(ctx context.Context) ([]domain.User, error) {
	query := `
		SELECT id, name, email, role, department, join_date, created_at, updated_at
		FROM users
		ORDER BY name ASC`

	rows, err := r.db.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var users []domain.User
	for rows.Next() {
		var u domain.User
		err := rows.Scan(&u.ID, &u.Name, &u.Email, &u.Role, &u.Department, &u.JoinDate, &u.CreatedAt, &u.UpdatedAt)
		if err != nil {
			return nil, err
		}
		users = append(users, u)
	}
	return users, nil
}

func (r *postgresUserRepository) Update(ctx context.Context, user *domain.User) error {
	query := `
		UPDATE users
		SET name = $1, email = $2, role = $3, department = $4, updated_at = CURRENT_TIMESTAMP
		WHERE id = $5`

	cmdTag, err := r.db.Exec(ctx, query, user.Name, user.Email, user.Role, user.Department, user.ID)
	if err != nil {
		return err
	}
	if cmdTag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (r *postgresUserRepository) Delete(ctx context.Context, id int) error {
	query := `DELETE FROM users WHERE id = $1`
	cmdTag, err := r.db.Exec(ctx, query, id)
	if err != nil {
		return err
	}
	if cmdTag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (r *postgresUserRepository) GetBalances(ctx context.Context, userID int) ([]domain.LeaveBalance, error) {
	query := `
		SELECT b.id, b.user_id, b.leave_type_id, t.name, b.allocated, b.used
		FROM leave_balances b
		JOIN leave_types t ON b.leave_type_id = t.id
		WHERE b.user_id = $1`

	rows, err := r.db.Query(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var balances []domain.LeaveBalance
	for rows.Next() {
		var b domain.LeaveBalance
		err := rows.Scan(&b.ID, &b.UserID, &b.LeaveTypeID, &b.LeaveType, &b.Allocated, &b.Used)
		if err != nil {
			return nil, err
		}
		balances = append(balances, b)
	}
	return balances, nil
}

func (r *postgresUserRepository) UpdateBalance(ctx context.Context, userID int, leaveTypeID int, usedDelta float64) error {
	query := `
		UPDATE leave_balances
		SET used = used + $1
		WHERE user_id = $2 AND leave_type_id = $3`

	cmdTag, err := r.db.Exec(ctx, query, usedDelta, userID, leaveTypeID)
	if err != nil {
		return err
	}
	if cmdTag.RowsAffected() == 0 {
		return fmt.Errorf("leave balance record not found for user %d and type %d", userID, leaveTypeID)
	}
	return nil
}
