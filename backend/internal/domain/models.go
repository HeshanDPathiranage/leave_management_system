package domain

import (
	"time"
)

type Role string

const (
	RoleEmployee Role = "employee"
	RoleManager  Role = "manager"
	RoleAdmin    Role = "admin"
)

type User struct {
	ID           int       `json:"id"`
	Name         string    `json:"name"`
	Email        string    `json:"email"`
	PasswordHash string    `json:"-"`
	Role         Role      `json:"role"`
	Department   string    `json:"department"`
	JoinDate     time.Time `json:"join_date"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

type LeaveType struct {
	ID          int    `json:"id"`
	Name        string `json:"name"`
	DefaultDays int    `json:"default_days"`
}

type LeaveBalance struct {
	ID          int     `json:"id"`
	UserID      int     `json:"user_id"`
	LeaveTypeID int     `json:"leave_type_id"`
	LeaveType   string  `json:"leave_type_name,omitempty"`
	Allocated   float64 `json:"allocated"`
	Used        float64 `json:"used"`
}

type LeaveRequestStatus string

const (
	StatusPending   LeaveRequestStatus = "pending"
	StatusApproved  LeaveRequestStatus = "approved"
	StatusRejected  LeaveRequestStatus = "rejected"
	StatusCancelled LeaveRequestStatus = "cancelled"
)

type LeaveRequest struct {
	ID             int                `json:"id"`
	UserID         int                `json:"user_id"`
	UserName       string             `json:"user_name,omitempty"`
	UserEmail      string             `json:"user_email,omitempty"`
	Department     string             `json:"department,omitempty"`
	LeaveTypeID    int                `json:"leave_type_id"`
	LeaveTypeName  string             `json:"leave_type_name,omitempty"`
	StartDate      time.Time          `json:"start_date"`
	EndDate        time.Time          `json:"end_date"`
	DurationDays   float64            `json:"duration_days"`
	Reason         string             `json:"reason"`
	Status         LeaveRequestStatus `json:"status"`
	ManagerComment *string            `json:"manager_comment,omitempty"`
	ReviewedBy     *int               `json:"reviewed_by,omitempty"`
	ReviewedByName *string            `json:"reviewed_by_name,omitempty"`
	ReviewedAt     *time.Time         `json:"reviewed_at,omitempty"`
	CreatedAt      time.Time          `json:"created_at"`
	UpdatedAt      time.Time          `json:"updated_at"`
}

type ApprovalHistory struct {
	ID             int       `json:"id"`
	LeaveRequestID int       `json:"leave_request_id"`
	Action         string    `json:"action"`
	PerformedBy    int       `json:"performed_by"`
	PerformedByName string   `json:"performed_by_name,omitempty"`
	Comment        string    `json:"comment"`
	CreatedAt      time.Time `json:"created_at"`
}

// Request and Response payloads
type LoginRequest struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type CreateUserRequest struct {
	Name       string    `json:"name" binding:"required"`
	Email      string    `json:"email" binding:"required,email"`
	Password   string    `json:"password" binding:"required,min=6"`
	Role       Role      `json:"role" binding:"required,oneof=employee manager admin"`
	Department string    `json:"department" binding:"required"`
	JoinDate   time.Time `json:"join_date" binding:"required"`
}

type UpdateUserRequest struct {
	Name       string `json:"name" binding:"required"`
	Email      string `json:"email" binding:"required,email"`
	Role       Role   `json:"role" binding:"required,oneof=employee manager admin"`
	Department string `json:"department" binding:"required"`
}

type CreateLeaveRequest struct {
	LeaveTypeID int       `json:"leave_type_id" binding:"required"`
	StartDate   time.Time `json:"start_date" binding:"required"`
	EndDate     time.Time `json:"end_date" binding:"required"`
	Reason      string    `json:"reason" binding:"required"`
}

type ReviewLeaveRequest struct {
	Comment string `json:"comment"`
}
