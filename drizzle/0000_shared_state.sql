CREATE TABLE profiles (
  user_id TEXT PRIMARY KEY NOT NULL,
  data TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE meetings (
  id TEXT PRIMARY KEY NOT NULL,
  data TEXT NOT NULL,
  revision INTEGER DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE coupons (
  user_id TEXT NOT NULL,
  coupon_id TEXT NOT NULL,
  PRIMARY KEY (user_id, coupon_id)
);
--> statement-breakpoint
CREATE TABLE metadata (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
