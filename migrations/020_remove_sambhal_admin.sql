-- Remove the retired sambhal-admin placeholder tenant.
-- Super admin access is a portal_users role (account_id is null), not an account row.
delete from accounts where slug = 'sambhal-admin';
