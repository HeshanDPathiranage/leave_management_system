package service

import (
	"context"
	"errors"
	"testing"
	"time"

	"backend/internal/domain"
)

// Define mock UserRepository
type mockUserRepo struct {
	getBalancesFunc func(ctx context.Context, userID int) ([]domain.LeaveBalance, error)
}

func (m *mockUserRepo) Create(ctx context.Context, user *domain.User, passwordHash string) error {
	return nil
}
func (m *mockUserRepo) GetByID(ctx context.Context, id int) (*domain.User, error) {
	return nil, nil
}
func (m *mockUserRepo) GetByEmail(ctx context.Context, email string) (*domain.User, error) {
	return nil, nil
}
func (m *mockUserRepo) List(ctx context.Context) ([]domain.User, error) {
	return nil, nil
}
func (m *mockUserRepo) Update(ctx context.Context, user *domain.User) error {
	return nil
}
func (m *mockUserRepo) Delete(ctx context.Context, id int) error {
	return nil
}
func (m *mockUserRepo) GetBalances(ctx context.Context, userID int) ([]domain.LeaveBalance, error) {
	if m.getBalancesFunc != nil {
		return m.getBalancesFunc(ctx, userID)
	}
	return nil, nil
}
func (m *mockUserRepo) UpdateBalance(ctx context.Context, userID int, leaveTypeID int, usedDelta float64) error {
	return nil
}

// Define mock LeaveRepository
type mockLeaveRepo struct {
	getConflictingRequestsFunc func(ctx context.Context, userID int, start, end time.Time, excludeID int) ([]domain.LeaveRequest, error)
	getLeaveTypeByIDFunc       func(ctx context.Context, id int) (*domain.LeaveType, error)
	createRequestFunc          func(ctx context.Context, req *domain.LeaveRequest) error
}

func (m *mockLeaveRepo) CreateRequest(ctx context.Context, req *domain.LeaveRequest) error {
	if m.createRequestFunc != nil {
		return m.createRequestFunc(req)
	}
	return nil
}
func (m *mockLeaveRepo) GetRequestByID(ctx context.Context, id int) (*domain.LeaveRequest, error) {
	return nil, nil
}
func (m *mockLeaveRepo) ListRequests(ctx context.Context, userID int, department string, role domain.Role, status string) ([]domain.LeaveRequest, error) {
	return nil, nil
}
func (m *mockLeaveRepo) UpdateRequestStatus(ctx context.Context, requestID int, status domain.LeaveRequestStatus, comment string, reviewerID int) error {
	return nil
}
func (m *mockLeaveRepo) GetConflictingRequests(ctx context.Context, userID int, start, end time.Time, excludeID int) ([]domain.LeaveRequest, error) {
	if m.getConflictingRequestsFunc != nil {
		return m.getConflictingRequestsFunc(ctx, userID, start, end, excludeID)
	}
	return nil, nil
}
func (m *mockLeaveRepo) ListLeaveTypes(ctx context.Context) ([]domain.LeaveType, error) {
	return nil, nil
}
func (m *mockLeaveRepo) GetLeaveTypeByID(ctx context.Context, id int) (*domain.LeaveType, error) {
	if m.getLeaveTypeByIDFunc != nil {
		return m.getLeaveTypeByIDFunc(ctx, id)
	}
	return nil, nil
}
func (m *mockLeaveRepo) GetApprovalHistory(ctx context.Context, requestID int) ([]domain.ApprovalHistory, error) {
	return nil, nil
}
func (m *mockLeaveRepo) GetPendingCount(ctx context.Context, department string, isAdmin bool) (int, error) {
	return 0, nil
}
func (m *mockLeaveRepo) GetOnLeaveTodayAndThisWeek(ctx context.Context, department string, isAdmin bool) ([]domain.LeaveRequest, error) {
	return nil, nil
}
func (m *mockLeaveRepo) GetLeaveTrendsByDepartment(ctx context.Context) (map[string]float64, error) {
	return nil, nil
}
func (m *mockLeaveRepo) GetLeaveTrendsByMonth(ctx context.Context) (map[string]float64, error) {
	return nil, nil
}

func TestCalculateWorkDays(t *testing.T) {
	tests := []struct {
		name  string
		start time.Time
		end   time.Time
		want  float64
	}{
		{
			name:  "Same day weekday",
			start: time.Date(2026, 8, 3, 0, 0, 0, 0, time.UTC), // Monday
			end:   time.Date(2026, 8, 3, 0, 0, 0, 0, time.UTC), // Monday
			want:  1,
		},
		{
			name:  "Same day weekend",
			start: time.Date(2026, 8, 1, 0, 0, 0, 0, time.UTC), // Saturday
			end:   time.Date(2026, 8, 1, 0, 0, 0, 0, time.UTC), // Saturday
			want:  0,
		},
		{
			name:  "Friday to Monday",
			start: time.Date(2026, 7, 31, 0, 0, 0, 0, time.UTC), // Friday
			end:   time.Date(2026, 8, 3, 0, 0, 0, 0, time.UTC),   // Monday
			want:  2, // Friday, Monday
		},
		{
			name:  "Full week",
			start: time.Date(2026, 8, 3, 0, 0, 0, 0, time.UTC), // Monday
			end:   time.Date(2026, 8, 9, 0, 0, 0, 0, time.UTC), // Sunday
			want:  5, // Mon, Tue, Wed, Thu, Fri
		},
		{
			name:  "End date before start",
			start: time.Date(2026, 8, 3, 0, 0, 0, 0, time.UTC),
			end:   time.Date(2026, 8, 2, 0, 0, 0, 0, time.UTC),
			want:  0,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := CalculateWorkDays(tt.start, tt.end); got != tt.want {
				t.Errorf("CalculateWorkDays() = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestCreateRequest(t *testing.T) {
	ctx := context.TODO()

	t.Run("invalid date ranges return error", func(t *testing.T) {
		service := NewLeaveService(&mockLeaveRepo{}, &mockUserRepo{})
		req := &domain.CreateLeaveRequest{
			LeaveTypeID: 1,
			StartDate:   time.Date(2026, 8, 10, 0, 0, 0, 0, time.UTC),
			EndDate:     time.Date(2026, 8, 9, 0, 0, 0, 0, time.UTC),
			Reason:      "Vacation",
		}
		_, err := service.CreateRequest(ctx, 1, req)
		if !errors.Is(err, ErrInvalidRequestDates) {
			t.Errorf("expected ErrInvalidRequestDates, got %v", err)
		}
	})

	t.Run("overlapping requests return error", func(t *testing.T) {
		mockLeave := &mockLeaveRepo{
			getConflictingRequestsFunc: func(ctx context.Context, userID int, start, end time.Time, excludeID int) ([]domain.LeaveRequest, error) {
				return []domain.LeaveRequest{{ID: 99}}, nil // return simulated conflict
			},
		}
		service := NewLeaveService(mockLeave, &mockUserRepo{})
		req := &domain.CreateLeaveRequest{
			LeaveTypeID: 1,
			StartDate:   time.Date(2026, 8, 10, 0, 0, 0, 0, time.UTC),
			EndDate:     time.Date(2026, 8, 12, 0, 0, 0, 0, time.UTC),
			Reason:      "Vacation",
		}
		_, err := service.CreateRequest(ctx, 1, req)
		if !errors.Is(err, ErrOverlappingLeave) {
			t.Errorf("expected ErrOverlappingLeave, got %v", err)
		}
	})

	t.Run("insufficient leave balance returns error", func(t *testing.T) {
		mockLeave := &mockLeaveRepo{
			getConflictingRequestsFunc: func(ctx context.Context, userID int, start, end time.Time, excludeID int) ([]domain.LeaveRequest, error) {
				return nil, nil // no overlap
			},
			getLeaveTypeByIDFunc: func(ctx context.Context, id int) (*domain.LeaveType, error) {
				return &domain.LeaveType{ID: 1, Name: "Annual"}, nil
			},
		}
		mockUser := &mockUserRepo{
			getBalancesFunc: func(ctx context.Context, userID int) ([]domain.LeaveBalance, error) {
				return []domain.LeaveBalance{
					{LeaveTypeID: 1, Allocated: 10, Used: 9}, // 1 day remaining
				}, nil
			},
		}
		service := NewLeaveService(mockLeave, mockUser)
		req := &domain.CreateLeaveRequest{
			LeaveTypeID: 1,
			StartDate:   time.Date(2026, 8, 10, 0, 0, 0, 0, time.UTC), // Monday
			EndDate:     time.Date(2026, 8, 11, 0, 0, 0, 0, time.UTC), // Tuesday (2 days)
			Reason:      "Vacation",
		}
		_, err := service.CreateRequest(ctx, 1, req)
		if !errors.Is(err, ErrInsufficientBalance) {
			t.Errorf("expected ErrInsufficientBalance, got %v", err)
		}
	})

	t.Run("successful request creation", func(t *testing.T) {
		created := false
		mockLeave := &mockLeaveRepo{
			getConflictingRequestsFunc: func(ctx context.Context, userID int, start, end time.Time, excludeID int) ([]domain.LeaveRequest, error) {
				return nil, nil
			},
			getLeaveTypeByIDFunc: func(ctx context.Context, id int) (*domain.LeaveType, error) {
				return &domain.LeaveType{ID: 1, Name: "Annual"}, nil
			},
			createRequestFunc: func(req *domain.LeaveRequest) error {
				created = true
				return nil
			},
		}
		mockUser := &mockUserRepo{
			getBalancesFunc: func(ctx context.Context, userID int) ([]domain.LeaveBalance, error) {
				return []domain.LeaveBalance{
					{LeaveTypeID: 1, Allocated: 10, Used: 2}, // 8 days remaining
				}, nil
			},
		}
		service := NewLeaveService(mockLeave, mockUser)
		req := &domain.CreateLeaveRequest{
			LeaveTypeID: 1,
			StartDate:   time.Date(2026, 8, 10, 0, 0, 0, 0, time.UTC), // Monday
			EndDate:     time.Date(2026, 8, 12, 0, 0, 0, 0, time.UTC), // Wednesday (3 days)
			Reason:      "Vacation",
		}
		res, err := service.CreateRequest(ctx, 1, req)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if !created {
			t.Errorf("expected repository CreateRequest to be called")
		}
		if res.DurationDays != 3 {
			t.Errorf("expected duration to be 3 days, got %v", res.DurationDays)
		}
		if res.Status != domain.StatusPending {
			t.Errorf("expected status to be pending, got %v", res.Status)
		}
	})
}
