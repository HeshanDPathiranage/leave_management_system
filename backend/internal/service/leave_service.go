package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"backend/internal/domain"
	"backend/internal/repository"
)

var (
	ErrOverlappingLeave     = errors.New("overlapping leave request exists for these dates")
	ErrInsufficientBalance  = errors.New("insufficient leave balance")
	ErrInvalidRequestDates  = errors.New("end date cannot be before start date")
	ErrInvalidStatusChange  = errors.New("invalid status transition: request is not pending")
	ErrUnauthorizedReview   = errors.New("unauthorized to review this request")
)

type LeaveService interface {
	CreateRequest(ctx context.Context, userID int, req *domain.CreateLeaveRequest) (*domain.LeaveRequest, error)
	GetRequestByID(ctx context.Context, id int) (*domain.LeaveRequest, error)
	ListRequests(ctx context.Context, userID int, department string, role domain.Role, status string) ([]domain.LeaveRequest, error)
	ApproveRequest(ctx context.Context, requestID int, reviewer *domain.User, comment string) error
	RejectRequest(ctx context.Context, requestID int, reviewer *domain.User, comment string) error
	CancelRequest(ctx context.Context, requestID int, userID int) error
	ListLeaveTypes(ctx context.Context) ([]domain.LeaveType, error)
	GetApprovalHistory(ctx context.Context, requestID int) ([]domain.ApprovalHistory, error)
	
	// Analytics and Dashboard data
	GetDashboardStats(ctx context.Context, user *domain.User) (map[string]interface{}, error)
}

type leaveService struct {
	leaveRepo repository.LeaveRepository
	userRepo  repository.UserRepository
}

func NewLeaveService(leaveRepo repository.LeaveRepository, userRepo repository.UserRepository) LeaveService {
	return &leaveService{
		leaveRepo: leaveRepo,
		userRepo:  userRepo,
	}
}

// Calculate workdays (skips Saturdays and Sundays)
func CalculateWorkDays(start, end time.Time) float64 {
	// Normalize to midnight UTC
	s := time.Date(start.Year(), start.Month(), start.Day(), 0, 0, 0, 0, time.UTC)
	e := time.Date(end.Year(), end.Month(), end.Day(), 0, 0, 0, 0, time.UTC)

	if e.Before(s) {
		return 0
	}

	days := 0.0
	for d := s; !d.After(e); d = d.AddDate(0, 0, 1) {
		w := d.Weekday()
		if w != time.Saturday && w != time.Sunday {
			days += 1.0
		}
	}
	return days
}

func (s *leaveService) CreateRequest(ctx context.Context, userID int, req *domain.CreateLeaveRequest) (*domain.LeaveRequest, error) {
	if req.EndDate.Before(req.StartDate) {
		return nil, ErrInvalidRequestDates
	}

	duration := CalculateWorkDays(req.StartDate, req.EndDate)
	if duration <= 0 {
		return nil, fmt.Errorf("selected dates do not contain any working days")
	}

	// 1. Check for overlapping requests
	conflicts, err := s.leaveRepo.GetConflictingRequests(ctx, userID, req.StartDate, req.EndDate, 0)
	if err != nil {
		return nil, fmt.Errorf("check overlapping leaves: %w", err)
	}
	if len(conflicts) > 0 {
		return nil, ErrOverlappingLeave
	}

	// 2. Fetch leave type details
	leaveType, err := s.leaveRepo.GetLeaveTypeByID(ctx, req.LeaveTypeID)
	if err != nil {
		return nil, fmt.Errorf("invalid leave type: %w", err)
	}

	// 3. Check leave balance (skip balance checks for unpaid leave or handle appropriately)
	if leaveType.Name != "Unpaid" {
		balances, err := s.userRepo.GetBalances(ctx, userID)
		if err != nil {
			return nil, fmt.Errorf("fetch balances: %w", err)
		}

		var currentBalance *domain.LeaveBalance
		for _, b := range balances {
			if b.LeaveTypeID == req.LeaveTypeID {
				currentBalance = &b
				break
			}
		}

		if currentBalance == nil {
			return nil, fmt.Errorf("leave balance record not found for type %s", leaveType.Name)
		}

		available := currentBalance.Allocated - currentBalance.Used
		if available < duration {
			return nil, fmt.Errorf("%w: requested %.1f days, but only %.1f days available for %s leave", 
				ErrInsufficientBalance, duration, available, leaveType.Name)
		}
	}

	// Create request
	leaveReq := &domain.LeaveRequest{
		UserID:       userID,
		LeaveTypeID:  req.LeaveTypeID,
		StartDate:    req.StartDate,
		EndDate:      req.EndDate,
		DurationDays: duration,
		Reason:       req.Reason,
		Status:       domain.StatusPending,
	}

	err = s.leaveRepo.CreateRequest(ctx, leaveReq)
	if err != nil {
		return nil, fmt.Errorf("save leave request: %w", err)
	}

	return leaveReq, nil
}

func (s *leaveService) GetRequestByID(ctx context.Context, id int) (*domain.LeaveRequest, error) {
	return s.leaveRepo.GetRequestByID(ctx, id)
}

func (s *leaveService) ListRequests(ctx context.Context, userID int, department string, role domain.Role, status string) ([]domain.LeaveRequest, error) {
	return s.leaveRepo.ListRequests(ctx, userID, department, role, status)
}

func (s *leaveService) ApproveRequest(ctx context.Context, requestID int, reviewer *domain.User, comment string) error {
	req, err := s.leaveRepo.GetRequestByID(ctx, requestID)
	if err != nil {
		return err
	}

	if req.Status != domain.StatusPending {
		return ErrInvalidStatusChange
	}

	// Check permissions:
	// Admin can review any request.
	// Manager can review requests of users in their own department.
	if reviewer.Role == domain.RoleManager && reviewer.Department != req.Department {
		return ErrUnauthorizedReview
	}

	return s.leaveRepo.UpdateRequestStatus(ctx, requestID, domain.StatusApproved, comment, reviewer.ID)
}

func (s *leaveService) RejectRequest(ctx context.Context, requestID int, reviewer *domain.User, comment string) error {
	req, err := s.leaveRepo.GetRequestByID(ctx, requestID)
	if err != nil {
		return err
	}

	if req.Status != domain.StatusPending && req.Status != domain.StatusApproved {
		return ErrInvalidStatusChange
	}

	// Check permissions
	if reviewer.Role == domain.RoleManager && reviewer.Department != req.Department {
		return ErrUnauthorizedReview
	}

	return s.leaveRepo.UpdateRequestStatus(ctx, requestID, domain.StatusRejected, comment, reviewer.ID)
}

func (s *leaveService) CancelRequest(ctx context.Context, requestID int, userID int) error {
	req, err := s.leaveRepo.GetRequestByID(ctx, requestID)
	if err != nil {
		return err
	}

	if req.UserID != userID {
		return errors.New("unauthorized: you can only cancel your own leave requests")
	}

	if req.Status != domain.StatusPending && req.Status != domain.StatusApproved {
		return errors.New("cannot cancel a request that is already rejected or cancelled")
	}

	return s.leaveRepo.UpdateRequestStatus(ctx, requestID, domain.StatusCancelled, "Cancelled by employee", userID)
}

func (s *leaveService) ListLeaveTypes(ctx context.Context) ([]domain.LeaveType, error) {
	return s.leaveRepo.ListLeaveTypes(ctx)
}

func (s *leaveService) GetApprovalHistory(ctx context.Context, requestID int) ([]domain.ApprovalHistory, error) {
	return s.leaveRepo.GetApprovalHistory(ctx, requestID)
}

func (s *leaveService) GetDashboardStats(ctx context.Context, user *domain.User) (map[string]interface{}, error) {
	stats := make(map[string]interface{})

	if user.Role == domain.RoleEmployee {
		// Employee specific dashboard
		balances, err := s.userRepo.GetBalances(ctx, user.ID)
		if err != nil {
			return nil, err
		}
		stats["balances"] = balances

		// Fetch all requests for recent history
		requests, err := s.leaveRepo.ListRequests(ctx, user.ID, user.Department, user.Role, "")
		if err != nil {
			return nil, err
		}
		stats["recent_requests"] = requests

		// Extract upcoming approved leaves
		var upcoming []domain.LeaveRequest
		now := time.Now()
		today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
		for _, req := range requests {
			if req.Status == domain.StatusApproved && (req.StartDate.After(today) || req.StartDate.Equal(today)) {
				upcoming = append(upcoming, req)
			}
		}
		stats["upcoming_leaves"] = upcoming

	} else {
		// Manager and Admin dashboard
		isAdmin := user.Role == domain.RoleAdmin

		// 1. Pending approvals count
		pendingCount, err := s.leaveRepo.GetPendingCount(ctx, user.Department, isAdmin)
		if err != nil {
			return nil, err
		}
		stats["pending_approvals_count"] = pendingCount

		// 2. Who is on leave today/this week
		onLeave, err := s.leaveRepo.GetOnLeaveTodayAndThisWeek(ctx, user.Department, isAdmin)
		if err != nil {
			return nil, err
		}
		stats["on_leave_team"] = onLeave

		// 3. Trends (Admins see global trends, managers can see global trends for simplicity or department trends)
		deptTrends, err := s.leaveRepo.GetLeaveTrendsByDepartment(ctx)
		if err != nil {
			return nil, err
		}
		stats["trends_by_department"] = deptTrends

		monthTrends, err := s.leaveRepo.GetLeaveTrendsByMonth(ctx)
		if err != nil {
			return nil, err
		}
		stats["trends_by_month"] = monthTrends
	}

	return stats, nil
}
