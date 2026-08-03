-- Seed Data

-- Insert Leave Types
INSERT INTO leave_types (name, default_days) VALUES
('Annual', 15),
('Sick', 10),
('Casual', 10),
('Unpaid', 365)
ON CONFLICT (name) DO UPDATE SET default_days = EXCLUDED.default_days;

-- Insert Users (Password is 'password123' for all)
-- Hash: $2b$10$GSpoFRO1FixZlEzwPIEYjueZBP381pOSg9g2mEDzd..Y5drvMjrga
INSERT INTO users (id, name, email, password_hash, role, department, join_date) VALUES
(1, 'Alice Admin', 'admin@abc.com', '$2b$10$GSpoFRO1FixZlEzwPIEYjueZBP381pOSg9g2mEDzd..Y5drvMjrga', 'admin', 'HR', '2020-01-01'),
(2, 'Bob Manager', 'manager@abc.com', '$2b$10$GSpoFRO1FixZlEzwPIEYjueZBP381pOSg9g2mEDzd..Y5drvMjrga', 'manager', 'Engineering', '2021-06-01'),
(3, 'Charlie Employee', 'employee1@abc.com', '$2b$10$GSpoFRO1FixZlEzwPIEYjueZBP381pOSg9g2mEDzd..Y5drvMjrga', 'employee', 'Engineering', '2022-03-15'),
(4, 'Diana Employee', 'employee2@abc.com', '$2b$10$GSpoFRO1FixZlEzwPIEYjueZBP381pOSg9g2mEDzd..Y5drvMjrga', 'employee', 'HR', '2023-01-10'),
(5, 'Ethan Employee', 'employee3@abc.com', '$2b$10$GSpoFRO1FixZlEzwPIEYjueZBP381pOSg9g2mEDzd..Y5drvMjrga', 'employee', 'Engineering', '2024-05-01')
ON CONFLICT (email) DO NOTHING;

-- Reset SERIAL sequence for users table
SELECT setval('users_id_seq', COALESCE((SELECT MAX(id)+1 FROM users), 1), false);

-- Insert Leave Balances for Users
-- We will insert default balances for all users and leave types
INSERT INTO leave_balances (user_id, leave_type_id, allocated, used) VALUES
-- Alice Admin
(1, 1, 15.00, 0.00), (1, 2, 10.00, 0.00), (1, 3, 10.00, 0.00), (1, 4, 365.00, 0.00),
-- Bob Manager
(2, 1, 15.00, 0.00), (2, 2, 10.00, 0.00), (2, 3, 10.00, 0.00), (2, 4, 365.00, 0.00),
-- Charlie Employee (used 3 days of Annual)
(3, 1, 15.00, 3.00), (3, 2, 10.00, 0.00), (3, 3, 10.00, 0.00), (3, 4, 365.00, 0.00),
-- Diana Employee
(4, 1, 15.00, 0.00), (4, 2, 10.00, 0.00), (4, 3, 10.00, 0.00), (4, 4, 365.00, 0.00),
-- Ethan Employee
(5, 1, 15.00, 0.00), (5, 2, 10.00, 0.00), (5, 3, 10.00, 0.00), (5, 4, 365.00, 0.00)
ON CONFLICT (user_id, leave_type_id) DO NOTHING;

-- Insert Leave Requests
-- Charlie's Past Approved Leave (3 days)
INSERT INTO leave_requests (id, user_id, leave_type_id, start_date, end_date, duration_days, reason, status, manager_comment, reviewed_by, reviewed_at, created_at) VALUES
(1, 3, 1, '2026-07-10', '2026-07-12', 3.00, 'Family trip', 'approved', 'Approved, enjoy!', 2, '2026-07-08 10:00:00+00', '2026-07-07 09:00:00+00')
ON CONFLICT (id) DO NOTHING;

-- Diana's Past Rejected Leave (2 days)
INSERT INTO leave_requests (id, user_id, leave_type_id, start_date, end_date, duration_days, reason, status, manager_comment, reviewed_by, reviewed_at, created_at) VALUES
(2, 4, 2, '2026-07-20', '2026-07-21', 2.00, 'Flu', 'rejected', 'Rejected: Please provide medical certificate for subsequent requests', 1, '2026-07-20 09:00:00+00', '2026-07-20 08:00:00+00')
ON CONFLICT (id) DO NOTHING;

-- Charlie's Future Pending Leave (3 days)
INSERT INTO leave_requests (id, user_id, leave_type_id, start_date, end_date, duration_days, reason, status, created_at) VALUES
(3, 3, 3, '2026-08-10', '2026-08-12', 3.00, 'Personal work', 'pending', '2026-07-28 14:00:00+00')
ON CONFLICT (id) DO NOTHING;

-- Ethan's Future Pending Leave (4 days)
INSERT INTO leave_requests (id, user_id, leave_type_id, start_date, end_date, duration_days, reason, status, created_at) VALUES
(4, 5, 1, '2026-08-15', '2026-08-20', 4.00, 'Summer vacation', 'pending', '2026-07-29 11:30:00+00')
ON CONFLICT (id) DO NOTHING;

SELECT setval('leave_requests_id_seq', COALESCE((SELECT MAX(id)+1 FROM leave_requests), 1), false);

-- Insert Approval History
INSERT INTO approval_history (leave_request_id, action, performed_by, comment, created_at) VALUES
(1, 'submitted', 3, 'Requesting annual leave for family trip', '2026-07-07 09:00:00+00'),
(1, 'approved', 2, 'Approved, enjoy!', '2026-07-08 10:00:00+00'),
(2, 'submitted', 4, 'Sick leave request', '2026-07-20 08:00:00+00'),
(2, 'rejected', 1, 'Rejected: Please provide medical certificate for subsequent requests', '2026-07-20 09:00:00+00'),
(3, 'submitted', 3, 'Personal work', '2026-07-28 14:00:00+00'),
(4, 'submitted', 5, 'Summer vacation', '2026-07-29 11:30:00+00')
ON CONFLICT DO NOTHING;
