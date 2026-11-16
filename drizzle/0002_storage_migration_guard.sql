CREATE TRIGGER storage_guard_profiles_insert BEFORE INSERT ON profiles WHEN EXISTS (SELECT 1 FROM metadata WHERE key = 'storage_migration_lock') BEGIN SELECT RAISE(ABORT, 'Storage migration in progress'); END;
--> statement-breakpoint
CREATE TRIGGER storage_guard_profiles_update BEFORE UPDATE ON profiles WHEN EXISTS (SELECT 1 FROM metadata WHERE key = 'storage_migration_lock') BEGIN SELECT RAISE(ABORT, 'Storage migration in progress'); END;
--> statement-breakpoint
CREATE TRIGGER storage_guard_profiles_delete BEFORE DELETE ON profiles WHEN EXISTS (SELECT 1 FROM metadata WHERE key = 'storage_migration_lock') BEGIN SELECT RAISE(ABORT, 'Storage migration in progress'); END;
--> statement-breakpoint
CREATE TRIGGER storage_guard_meetings_insert BEFORE INSERT ON meetings WHEN EXISTS (SELECT 1 FROM metadata WHERE key = 'storage_migration_lock') BEGIN SELECT RAISE(ABORT, 'Storage migration in progress'); END;
--> statement-breakpoint
CREATE TRIGGER storage_guard_meetings_update BEFORE UPDATE ON meetings WHEN EXISTS (SELECT 1 FROM metadata WHERE key = 'storage_migration_lock') BEGIN SELECT RAISE(ABORT, 'Storage migration in progress'); END;
--> statement-breakpoint
CREATE TRIGGER storage_guard_meetings_delete BEFORE DELETE ON meetings WHEN EXISTS (SELECT 1 FROM metadata WHERE key = 'storage_migration_lock') BEGIN SELECT RAISE(ABORT, 'Storage migration in progress'); END;
--> statement-breakpoint
CREATE TRIGGER storage_guard_coupons_insert BEFORE INSERT ON coupons WHEN EXISTS (SELECT 1 FROM metadata WHERE key = 'storage_migration_lock') BEGIN SELECT RAISE(ABORT, 'Storage migration in progress'); END;
--> statement-breakpoint
CREATE TRIGGER storage_guard_coupons_update BEFORE UPDATE ON coupons WHEN EXISTS (SELECT 1 FROM metadata WHERE key = 'storage_migration_lock') BEGIN SELECT RAISE(ABORT, 'Storage migration in progress'); END;
--> statement-breakpoint
CREATE TRIGGER storage_guard_coupons_delete BEFORE DELETE ON coupons WHEN EXISTS (SELECT 1 FROM metadata WHERE key = 'storage_migration_lock') BEGIN SELECT RAISE(ABORT, 'Storage migration in progress'); END;
--> statement-breakpoint
CREATE TRIGGER storage_guard_sessions_insert BEFORE INSERT ON guest_sessions WHEN EXISTS (SELECT 1 FROM metadata WHERE key = 'storage_migration_lock') BEGIN SELECT RAISE(ABORT, 'Storage migration in progress'); END;
--> statement-breakpoint
CREATE TRIGGER storage_guard_sessions_update BEFORE UPDATE ON guest_sessions WHEN EXISTS (SELECT 1 FROM metadata WHERE key = 'storage_migration_lock') BEGIN SELECT RAISE(ABORT, 'Storage migration in progress'); END;
--> statement-breakpoint
CREATE TRIGGER storage_guard_sessions_delete BEFORE DELETE ON guest_sessions WHEN EXISTS (SELECT 1 FROM metadata WHERE key = 'storage_migration_lock') BEGIN SELECT RAISE(ABORT, 'Storage migration in progress'); END;
