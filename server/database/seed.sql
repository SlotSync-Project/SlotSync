
-- Insert the three system roles
INSERT INTO roles (id, role_name)
VALUES
    (1, 'ADMIN'),
    (2, 'HOD'),
    (3, 'FACULTY')
ON CONFLICT (role_name) DO NOTHING;

-- Keep the role ID sequence in sync
SELECT setval(
    pg_get_serial_sequence('roles', 'id'),
    COALESCE((SELECT MAX(id) FROM roles), 1)
);
