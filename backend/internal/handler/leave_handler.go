package handler

import (
	"errors"
	"net/http"
	"strconv"

	"backend/internal/domain"
	"backend/internal/repository"
	"backend/internal/service"
	"github.com/gin-gonic/gin"
)

type LeaveHandler struct {
	leaveService service.LeaveService
	userService  service.UserService
}

func NewLeaveHandler(leaveService service.LeaveService, userService service.UserService) *LeaveHandler {
	return &LeaveHandler{
		leaveService: leaveService,
		userService:  userService,
	}
}

func (h *LeaveHandler) CreateRequest(c *gin.Context) {
	val, _ := c.Get("user")
	currUser := val.(*domain.User)

	var req domain.CreateLeaveRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	leaveReq, err := h.leaveService.CreateRequest(c.Request.Context(), currUser.ID, &req)
	if err != nil {
		if errors.Is(err, service.ErrOverlappingLeave) || 
		   errors.Is(err, service.ErrInsufficientBalance) || 
		   errors.Is(err, service.ErrInvalidRequestDates) {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, leaveReq)
}

func (h *LeaveHandler) GetByID(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request ID"})
		return
	}

	val, _ := c.Get("user")
	currUser := val.(*domain.User)

	req, err := h.leaveService.GetRequestByID(c.Request.Context(), id)
	if err != nil {
		if errors.Is(err, repository.ErrLeaveRequestNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Leave request not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch request"})
		return
	}

	// Permission checks
	if currUser.Role == domain.RoleEmployee && req.UserID != currUser.ID {
		c.JSON(http.StatusForbidden, gin.H{"error": "You do not have permission to view this request"})
		return
	}

	if currUser.Role == domain.RoleManager && req.Department != currUser.Department {
		c.JSON(http.StatusForbidden, gin.H{"error": "Managers can only view requests in their own department"})
		return
	}

	// Fetch history as well
	history, err := h.leaveService.GetApprovalHistory(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch approval history"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"request": req,
		"history": history,
	})
}

func (h *LeaveHandler) ListRequests(c *gin.Context) {
	val, _ := c.Get("user")
	currUser := val.(*domain.User)

	status := c.Query("status")
	
	// Fresh database fetch for details
	user, err := h.userService.GetUserByID(c.Request.Context(), currUser.ID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch user context"})
		return
	}

	reqs, err := h.leaveService.ListRequests(c.Request.Context(), user.ID, user.Department, user.Role, status)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to list requests"})
		return
	}

	c.JSON(http.StatusOK, reqs)
}

func (h *LeaveHandler) Approve(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request ID"})
		return
	}

	var reqBody domain.ReviewLeaveRequest
	if err := c.ShouldBindJSON(&reqBody); err != nil {
		// Comment is optional, but bind JSON to get it
	}

	val, _ := c.Get("user")
	currUser := val.(*domain.User)
	
	reviewer, err := h.userService.GetUserByID(c.Request.Context(), currUser.ID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch reviewer profile"})
		return
	}

	err = h.leaveService.ApproveRequest(c.Request.Context(), id, reviewer, reqBody.Comment)
	if err != nil {
		if errors.Is(err, repository.ErrLeaveRequestNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Leave request not found"})
			return
		}
		if errors.Is(err, service.ErrInvalidStatusChange) || 
		   errors.Is(err, service.ErrUnauthorizedReview) {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Leave request approved successfully"})
}

func (h *LeaveHandler) Reject(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request ID"})
		return
	}

	var reqBody domain.ReviewLeaveRequest
	if err := c.ShouldBindJSON(&reqBody); err != nil {
		// Comment is optional
	}

	val, _ := c.Get("user")
	currUser := val.(*domain.User)

	reviewer, err := h.userService.GetUserByID(c.Request.Context(), currUser.ID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch reviewer profile"})
		return
	}

	err = h.leaveService.RejectRequest(c.Request.Context(), id, reviewer, reqBody.Comment)
	if err != nil {
		if errors.Is(err, repository.ErrLeaveRequestNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Leave request not found"})
			return
		}
		if errors.Is(err, service.ErrInvalidStatusChange) || 
		   errors.Is(err, service.ErrUnauthorizedReview) {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Leave request rejected successfully"})
}

func (h *LeaveHandler) Cancel(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request ID"})
		return
	}

	val, _ := c.Get("user")
	currUser := val.(*domain.User)

	err = h.leaveService.CancelRequest(c.Request.Context(), id, currUser.ID)
	if err != nil {
		if errors.Is(err, repository.ErrLeaveRequestNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Leave request not found"})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Leave request cancelled successfully"})
}

func (h *LeaveHandler) ListLeaveTypes(c *gin.Context) {
	types, err := h.leaveService.ListLeaveTypes(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch leave types"})
		return
	}
	c.JSON(http.StatusOK, types)
}

func (h *LeaveHandler) GetDashboardSummary(c *gin.Context) {
	val, _ := c.Get("user")
	currUser := val.(*domain.User)

	user, err := h.userService.GetUserByID(c.Request.Context(), currUser.ID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch user context"})
		return
	}

	stats, err := h.leaveService.GetDashboardStats(c.Request.Context(), user)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, stats)
}
