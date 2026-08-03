package repository

import (
	"context"
	"errors"
	"fmt"
	"time"

	"backend/internal/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrLeaveRequestNotFound = errors.New("leave request not found")
)

type LeaveRepository interface {
	CreateRequest(ctx context.Context, req *domain.LeaveRequest) error
	GetRequestByID(ctx context.Context, id int) (*domain.LeaveRequest, error)
	ListRequests(ctx context.Context, userID int, department string, role domain.Role, status string) ([]domain.LeaveRequest, error)
	UpdateRequestStatus(ctx context.Context, requestID int, status domain.LeaveRequestStatus, comment string, reviewerID int) error
	GetConflictingRequests(ctx context.Context, userID int, start, end time.Time, excludeID int) ([]domain.LeaveRequest, error)
	ListLeaveTypes(ctx context.Context) ([]domain.LeaveType, error)
	GetLeaveTypeByID(ctx context.Context, id int) (*domain.LeaveType, error)
	GetApprovalHistory(ctx context.Context, requestID int) ([]domain.ApprovalHistory, error)
	
	// Aggregated Dashboard stats
	GetPendingCount(ctx context.Context, department string, isAdmin bool) (int, error)
	GetOnLeaveTodayAndThisWeek(ctx context.Context, department string, isAdmin bool) ([]domain.LeaveRequest, error)
	GetLeaveTrendsByDepartment(ctx context.Context) (map[string]float64, error)
	GetLeaveTrendsByMonth(ctx context.Context) (map[string]float64, error)
}

type postgresLeaveRepository struct {
	db *pgxpool.Pool
}

func NewLeaveRepository(db *pgxpool.Pool) LeaveRepository {
	return &postgresLeaveRepository{db: db}
}

func (r *postgresLeaveRepository) CreateRequest(ctx context.Context, req *domain.LeaveRequest) error {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	query := `
		INSERT INTO leave_requests (user_id, leave_type_id, start_date, end_date, duration_days, reason, status)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, created_at, updated_at`

	err = tx.QueryRow(ctx, query, req.UserID, req.LeaveTypeID, req.StartDate, req.EndDate, req.DurationDays, req.Reason, req.Status).
		Scan(&req.ID, &req.CreatedAt, &req.UpdatedAt)
	if err != nil {
		return fmt.Errorf("create leave request: %w", err)
	}

	// Insert into approval history
	historyQuery := `
		INSERT INTO approval_history (leave_request_id, action, performed_by, comment)
		VALUES ($1, 'submitted', $2, $3)`
	_, err = tx.Exec(ctx, historyQuery, req.ID, req.UserID, req.Reason)
	if err != nil {
		return fmt.Errorf("insert approval history: %w", err)
	}

	return tx.Commit(ctx)
}

func (r *postgresLeaveRepository) GetRequestByID(ctx context.Context, id int) (*domain.LeaveRequest, error) {
	query := `
		SELECT r.id, r.user_id, u.name, u.email, u.department, r.leave_type_id, t.name, 
		       r.start_date, r.end_date, r.duration_days, r.reason, r.status, 
		       r.manager_comment, r.reviewed_by, rev.name, r.reviewed_at, r.created_at, r.updated_at
		FROM leave_requests r
		JOIN users u ON r.user_id = u.id
		JOIN leave_types t ON r.leave_type_id = t.id
		LEFT JOIN users rev ON r.reviewed_by = rev.id
		WHERE r.id = $1`

	var req domain.LeaveRequest
	err := r.db.QueryRow(ctx, query, id).Scan(
		&req.ID, &req.UserID, &req.UserName, &req.UserEmail, &req.Department, &req.LeaveTypeID, &req.LeaveTypeName,
		&req.StartDate, &req.EndDate, &req.DurationDays, &req.Reason, &req.Status,
		&req.ManagerComment, &req.ReviewedBy, &req.ReviewedByName, &req.ReviewedAt, &req.CreatedAt, &req.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrLeaveRequestNotFound
		}
		return nil, err
	}
	return &req, nil
}

func (r *postgresLeaveRepository) ListRequests(ctx context.Context, userID int, department string, role domain.Role, status string) ([]domain.LeaveRequest, error) {
	// Base query
	query := `
		SELECT r.id, r.user_id, u.name, u.email, u.department, r.leave_type_id, t.name, 
		       r.start_date, r.end_date, r.duration_days, r.reason, r.status, 
		       r.manager_comment, r.reviewed_by, rev.name, r.reviewed_at, r.created_at, r.updated_at
		FROM leave_requests r
		JOIN users u ON r.user_id = u.id
		JOIN leave_types t ON r.leave_type_id = t.id
		LEFT JOIN users rev ON r.reviewed_by = rev.id
		WHERE 1=1`

	var args []interface{}
	argIdx := 1

	// Filter by role scope
	if role == domain.RoleEmployee {
		query += fmt.Sprintf(" AND r.user_id = $%d", argIdx)
		args = append(args, userID)
		argIdx++
	} else if role == domain.RoleManager {
		// Manager sees department requests
		query += fmt.Sprintf(" AND u.department = $%d", argIdx)
		args = append(args, department)
		argIdx++
	} // Admin sees everything

	// Filter by status if provided
	if status != "" {
		query += fmt.Sprintf(" AND r.status = $%d", argIdx)
		args = append(args, status)
		argIdx++
	}

	query += " ORDER BY r.created_at DESC"

	rows, err := r.db.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var reqs []domain.LeaveRequest
	for rows.Next() {
		var req domain.LeaveRequest
		err := rows.Scan(
			&req.ID, &req.UserID, &req.UserName, &req.UserEmail, &req.Department, &req.LeaveTypeID, &req.LeaveTypeName,
			&req.StartDate, &req.EndDate, &req.DurationDays, &req.Reason, &req.Status,
			&req.ManagerComment, &req.ReviewedBy, &req.ReviewedByName, &req.ReviewedAt, &req.CreatedAt, &req.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		reqs = append(reqs, req)
	}
	return reqs, nil
}

func (r *postgresLeaveRepository) UpdateRequestStatus(ctx context.Context, requestID int, status domain.LeaveRequestStatus, comment string, reviewerID int) error {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	// Fetch request to ensure it exists and to get leave type details for balance modification
	var userID, leaveTypeID int
	var duration float64
	var currentStatus domain.LeaveRequestStatus
	fetchQuery := "SELECT user_id, leave_type_id, duration_days, status FROM leave_requests WHERE id = $1 FOR UPDATE"
	err = tx.QueryRow(ctx, fetchQuery, requestID).Scan(&userID, &leaveTypeID, &duration, &currentStatus)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrLeaveRequestNotFound
		}
		return err
	}

	// Update leave request status
	updateQuery := `
		UPDATE leave_requests
		SET status = $1, manager_comment = $2, reviewed_by = $3, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
		WHERE id = $4`
	_, err = tx.Exec(ctx, updateQuery, status, comment, reviewerID, requestID)
	if err != nil {
		return err
	}

	// Insert into approval history
	action := string(status)
	historyQuery := `
		INSERT INTO approval_history (leave_request_id, action, performed_by, comment)
		VALUES ($1, $2, $3, $4)`
	_, err = tx.Exec(ctx, historyQuery, requestID, action, reviewerID, comment)
	if err != nil {
		return err
	}

	// If transitioning to APPROVED and current status was not approved:
	if status == domain.StatusApproved && currentStatus != domain.StatusApproved {
		// Deduct from leave balance
		deductQuery := `
			UPDATE leave_balances
			SET used = used + $1
			WHERE user_id = $2 AND leave_type_id = $3`
		_, err = tx.Exec(ctx, deductQuery, duration, userID, leaveTypeID)
		if err != nil {
			return fmt.Errorf("deduct leave balance: %w", err)
		}
	} else if status != domain.StatusApproved && currentStatus == domain.StatusApproved {
		// If previously approved but now rejected/cancelled, restore balance
		restoreQuery := `
			UPDATE leave_balances
			SET used = used - $1
			WHERE user_id = $2 AND leave_type_id = $3`
		_, err = tx.Exec(ctx, restoreQuery, duration, userID, leaveTypeID)
		if err != nil {
			return fmt.Errorf("restore leave balance: %w", err)
		}
	}

	return tx.Commit(ctx)
}

func (r *postgresLeaveRepository) GetConflictingRequests(ctx context.Context, userID int, start, end time.Time, excludeID int) ([]domain.LeaveRequest, error) {
	query := `
		SELECT id, start_date, end_date, status
		FROM leave_requests
		WHERE user_id = $1
		  AND status IN ('pending', 'approved')
		  AND start_date <= $2
		  AND end_date >= $3
		  AND ($4 = 0 OR id != $4)`

	rows, err := r.db.Query(ctx, query, userID, end, start, excludeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var conflicts []domain.LeaveRequest
	for rows.Next() {
		var req domain.LeaveRequest
		err := rows.Scan(&req.ID, &req.StartDate, &req.EndDate, &req.Status)
		if err != nil {
			return nil, err
		}
		conflicts = append(conflicts, req)
	}
	return conflicts, nil
}

func (r *postgresLeaveRepository) ListLeaveTypes(ctx context.Context) ([]domain.LeaveType, error) {
	query := `SELECT id, name, default_days FROM leave_types ORDER BY name ASC`
	rows, err := r.db.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []domain.LeaveType
	for rows.Next() {
		var t domain.LeaveType
		if err := rows.Scan(&t.ID, &t.Name, &t.DefaultDays); err != nil {
			return nil, err
		}
		list = append(list, t)
	}
	return list, nil
}

func (r *postgresLeaveRepository) GetLeaveTypeByID(ctx context.Context, id int) (*domain.LeaveType, error) {
	query := `SELECT id, name, default_days FROM leave_types WHERE id = $1`
	var t domain.LeaveType
	err := r.db.QueryRow(ctx, query, id).Scan(&t.ID, &t.Name, &t.DefaultDays)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("leave type not found")
		}
		return nil, err
	}
	return &t, nil
}

func (r *postgresLeaveRepository) GetApprovalHistory(ctx context.Context, requestID int) ([]domain.ApprovalHistory, error) {
	query := `
		SELECT h.id, h.leave_request_id, h.action, h.performed_by, u.name, h.comment, h.created_at
		FROM approval_history h
		JOIN users u ON h.performed_by = u.id
		WHERE h.leave_request_id = $1
		ORDER BY h.created_at ASC`

	rows, err := r.db.Query(ctx, query, requestID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []domain.ApprovalHistory
	for rows.Next() {
		var h domain.ApprovalHistory
		err := rows.Scan(&h.ID, &h.LeaveRequestID, &h.Action, &h.PerformedBy, &h.PerformedByName, &h.Comment, &h.CreatedAt)
		if err != nil {
			return nil, err
		}
		list = append(list, h)
	}
	return list, nil
}

func (r *postgresLeaveRepository) GetPendingCount(ctx context.Context, department string, isAdmin bool) (int, error) {
	query := `
		SELECT COUNT(*)
		FROM leave_requests r
		JOIN users u ON r.user_id = u.id
		WHERE r.status = 'pending'`
	
	var args []interface{}
	if !isAdmin {
		query += " AND u.department = $1"
		args = append(args, department)
	}

	var count int
	err := r.db.QueryRow(ctx, query, args...).Scan(&count)
	return count, err
}

func (r *postgresLeaveRepository) GetOnLeaveTodayAndThisWeek(ctx context.Context, department string, isAdmin bool) ([]domain.LeaveRequest, error) {
	// Let's find leaves that cover 'today' (which is timezone independent or based on the db date)
	// and leaves that fall within this week.
	// This week is from Monday to Sunday. Let's make it start_date <= end of week AND end_date >= start of week
	now := time.Now()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	
	// Start of week (Monday)
	offset := int(today.Weekday()) - 1
	if offset < 0 {
		offset = 6 // Sunday
	}
	startOfWeek := today.AddDate(0, 0, -offset)
	endOfWeek := startOfWeek.AddDate(0, 0, 6)

	query := `
		SELECT r.id, r.user_id, u.name, u.email, u.department, r.leave_type_id, t.name, 
		       r.start_date, r.end_date, r.duration_days, r.reason, r.status
		FROM leave_requests r
		JOIN users u ON r.user_id = u.id
		JOIN leave_types t ON r.leave_type_id = t.id
		WHERE r.status = 'approved'
		  AND r.start_date <= $1
		  AND r.end_date >= $2`

	var args []interface{}
	args = append(args, endOfWeek, startOfWeek)
	
	if !isAdmin {
		query += " AND u.department = $3"
		args = append(args, department)
	}

	query += " ORDER BY r.start_date ASC"

	rows, err := r.db.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var reqs []domain.LeaveRequest
	for rows.Next() {
		var req domain.LeaveRequest
		err := rows.Scan(
			&req.ID, &req.UserID, &req.UserName, &req.UserEmail, &req.Department, &req.LeaveTypeID, &req.LeaveTypeName,
			&req.StartDate, &req.EndDate, &req.DurationDays, &req.Reason, &req.Status,
		)
		if err != nil {
			return nil, err
		}
		reqs = append(reqs, req)
	}
	return reqs, nil
}

func (r *postgresLeaveRepository) GetLeaveTrendsByDepartment(ctx context.Context) (map[string]float64, error) {
	query := `
		SELECT u.department, COALESCE(SUM(r.duration_days), 0)
		FROM leave_requests r
		JOIN users u ON r.user_id = u.id
		WHERE r.status = 'approved'
		GROUP BY u.department`

	rows, err := r.db.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	trends := make(map[string]float64)
	for rows.Next() {
		var dept string
		var count float64
		if err := rows.Scan(&dept, &count); err != nil {
			return nil, err
		}
		trends[dept] = count
	}
	return trends, nil
}

func (r *postgresLeaveRepository) GetLeaveTrendsByMonth(ctx context.Context) (map[string]float64, error) {
	// Get total duration of approved leaves grouped by month name/number in the last 12 months
	query := `
		SELECT TO_CHAR(r.start_date, 'YYYY-MM') as month, COALESCE(SUM(r.duration_days), 0)
		FROM leave_requests r
		WHERE r.status = 'approved'
		  AND r.start_date >= CURRENT_DATE - INTERVAL '12 months'
		GROUP BY month
		ORDER BY month ASC`

	rows, err := r.db.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	trends := make(map[string]float64)
	for rows.Next() {
		var month string
		var count float64
		if err := rows.Scan(&month, &count); err != nil {
			return nil, err
		}
		trends[month] = count
	}
	return trends, nil
}
