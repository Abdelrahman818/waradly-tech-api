CREATE TABLE "admin_roles" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_roles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "admin_permissions" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_permissions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "admin_role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_role_permissions_pkey"
        PRIMARY KEY ("role_id", "permission_id")
);

CREATE TABLE "admin_user_roles" (
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "assigned_by_user_id" UUID NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_user_roles_pkey" PRIMARY KEY ("user_id", "role_id")
);

CREATE UNIQUE INDEX "admin_roles_name_key" ON "admin_roles"("name");
CREATE UNIQUE INDEX "admin_permissions_key_key" ON "admin_permissions"("key");
CREATE INDEX "admin_role_permissions_permission_id_idx"
    ON "admin_role_permissions"("permission_id");
CREATE INDEX "admin_user_roles_role_id_idx" ON "admin_user_roles"("role_id");
CREATE INDEX "admin_user_roles_assigned_by_user_id_assigned_at_idx"
    ON "admin_user_roles"("assigned_by_user_id", "assigned_at");

ALTER TABLE "admin_role_permissions"
    ADD CONSTRAINT "admin_role_permissions_role_id_fkey"
    FOREIGN KEY ("role_id") REFERENCES "admin_roles"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "admin_role_permissions"
    ADD CONSTRAINT "admin_role_permissions_permission_id_fkey"
    FOREIGN KEY ("permission_id") REFERENCES "admin_permissions"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "admin_user_roles"
    ADD CONSTRAINT "admin_user_roles_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "admin_user_roles"
    ADD CONSTRAINT "admin_user_roles_role_id_fkey"
    FOREIGN KEY ("role_id") REFERENCES "admin_roles"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "admin_user_roles"
    ADD CONSTRAINT "admin_user_roles_assigned_by_user_id_fkey"
    FOREIGN KEY ("assigned_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "admin_permissions" ("id", "key", "description") VALUES
    ('00000000-0000-4000-8000-000000000101', 'catalog.manage', 'Manage catalog'),
    ('00000000-0000-4000-8000-000000000102', 'products.moderate', 'Moderate products'),
    ('00000000-0000-4000-8000-000000000103', 'suppliers.manage', 'Manage suppliers'),
    ('00000000-0000-4000-8000-000000000104', 'users.manage', 'Manage users'),
    ('00000000-0000-4000-8000-000000000105', 'orders.manage', 'Manage orders and disputes'),
    ('00000000-0000-4000-8000-000000000106', 'content.moderate', 'Moderate content and reports'),
    ('00000000-0000-4000-8000-000000000107', 'plans.manage', 'Manage supplier plans'),
    ('00000000-0000-4000-8000-000000000108', 'finance.manage', 'Review service payments'),
    ('00000000-0000-4000-8000-000000000109', 'verification.review', 'Review supplier identity'),
    ('00000000-0000-4000-8000-000000000110', 'marketing.manage', 'Manage marketing and promotions'),
    ('00000000-0000-4000-8000-000000000111', 'support.manage', 'Manage support tickets'),
    ('00000000-0000-4000-8000-000000000112', 'settings.manage', 'Manage platform settings'),
    ('00000000-0000-4000-8000-000000000113', 'analytics.read', 'Read analytics'),
    ('00000000-0000-4000-8000-000000000114', 'audit.read', 'Read audit logs'),
    ('00000000-0000-4000-8000-000000000115', 'activity.read', 'Read activity feed');
