"""align enterprise uuid columns with sqlalchemy models

Revision ID: k7d8e9f0a1b2
Revises: j6c7d8e9f0a1
Create Date: 2026-12-19 14:45:00.000000

"""

import uuid
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "k7d8e9f0a1b2"
down_revision: Union[str, Sequence[str], None] = "j6c7d8e9f0a1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

UUID_REGEX = (
    "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
)

# Verified UUID columns to align from VARCHAR(36) to PostgreSQL UUID.
# Deliberately excludes non-UUID identifiers (stripe_webhook_events.id,
# stripe_customer_id, stripe_subscription_id, stripe_price_id, provider_user_id,
# key_hash, invitation token) and core project/dataset/evaluation String(36) IDs.
UUID_COLUMNS: tuple[tuple[str, str], ...] = (
    ("organizations", "id"),
    ("workspaces", "id"),
    ("workspaces", "organization_id"),
    ("roles", "id"),
    ("roles", "organization_id"),
    ("memberships", "id"),
    ("memberships", "organization_id"),
    ("memberships", "workspace_id"),
    ("memberships", "user_id"),
    ("memberships", "role_id"),
    ("invitations", "id"),
    ("invitations", "organization_id"),
    ("invitations", "invited_by"),
    ("plans", "id"),
    ("subscriptions", "id"),
    ("subscriptions", "organization_id"),
    ("subscriptions", "plan_id"),
    ("invoices", "id"),
    ("invoices", "organization_id"),
    ("usage_records", "id"),
    ("usage_records", "organization_id"),
    ("usage_records", "workspace_id"),
    ("quotas", "id"),
    ("quotas", "organization_id"),
    ("quotas", "workspace_id"),
    ("audit_logs", "id"),
    ("audit_logs", "organization_id"),
    ("audit_logs", "workspace_id"),
    ("audit_logs", "user_id"),
    ("enterprise_notifications", "id"),
    ("enterprise_notifications", "organization_id"),
    ("enterprise_notifications", "recipient_id"),
    ("enterprise_api_keys", "id"),
    ("enterprise_api_keys", "organization_id"),
    ("enterprise_api_keys", "workspace_id"),
    ("oauth_identities", "id"),
    ("oauth_identities", "user_id"),
    ("user_credentials", "id"),
    ("user_credentials", "user_id"),
    ("projects", "workspace_id"),
    ("plugin_descriptors", "workspace_id"),
)

# Explicit FK definitions preserving original ON DELETE semantics.
FOREIGN_KEYS: tuple[tuple[str, str, list[str], str, list[str], str | None], ...] = (
    (
        "fk_projects_workspace_id_workspaces",
        "projects",
        ["workspace_id"],
        "workspaces",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_plugin_descriptors_workspace_id_workspaces",
        "plugin_descriptors",
        ["workspace_id"],
        "workspaces",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_workspaces_organization_id_organizations",
        "workspaces",
        ["organization_id"],
        "organizations",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_roles_organization_id_organizations",
        "roles",
        ["organization_id"],
        "organizations",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_memberships_organization_id_organizations",
        "memberships",
        ["organization_id"],
        "organizations",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_memberships_workspace_id_workspaces",
        "memberships",
        ["workspace_id"],
        "workspaces",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_memberships_role_id_roles",
        "memberships",
        ["role_id"],
        "roles",
        ["id"],
        "SET NULL",
    ),
    (
        "fk_invitations_organization_id_organizations",
        "invitations",
        ["organization_id"],
        "organizations",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_subscriptions_organization_id_organizations",
        "subscriptions",
        ["organization_id"],
        "organizations",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_subscriptions_plan_id_plans",
        "subscriptions",
        ["plan_id"],
        "plans",
        ["id"],
        None,
    ),
    (
        "fk_invoices_organization_id_organizations",
        "invoices",
        ["organization_id"],
        "organizations",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_usage_records_organization_id_organizations",
        "usage_records",
        ["organization_id"],
        "organizations",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_usage_records_workspace_id_workspaces",
        "usage_records",
        ["workspace_id"],
        "workspaces",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_quotas_organization_id_organizations",
        "quotas",
        ["organization_id"],
        "organizations",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_quotas_workspace_id_workspaces",
        "quotas",
        ["workspace_id"],
        "workspaces",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_audit_logs_organization_id_organizations",
        "audit_logs",
        ["organization_id"],
        "organizations",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_audit_logs_workspace_id_workspaces",
        "audit_logs",
        ["workspace_id"],
        "workspaces",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_enterprise_notifications_organization_id_organizations",
        "enterprise_notifications",
        ["organization_id"],
        "organizations",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_enterprise_api_keys_organization_id_organizations",
        "enterprise_api_keys",
        ["organization_id"],
        "organizations",
        ["id"],
        "CASCADE",
    ),
    (
        "fk_enterprise_api_keys_workspace_id_workspaces",
        "enterprise_api_keys",
        ["workspace_id"],
        "workspaces",
        ["id"],
        "CASCADE",
    ),
)

FK_TARGET_PAIRS: set[tuple[str, str]] = {
    (src_table, src_cols[0]) for _, src_table, src_cols, _, _, _ in FOREIGN_KEYS
}

SUPPORTED_PG_SOURCE_TYPES: frozenset[str] = frozenset(
    {"character varying", "varchar", "character", "char", "text", "uuid"}
)
TRACKING_TABLE = "_k7d8e9f0a1b2_converted_columns"
_PG_FK_ACTION_MAP: dict[str, str] = {
    "a": "NO ACTION",
    "r": "RESTRICT",
    "c": "CASCADE",
    "n": "SET NULL",
    "d": "SET DEFAULT",
}


def _quote_ident(ident: str) -> str:
    return '"' + ident.replace('"', '""') + '"'


def _get_current_schema(conn: sa.Connection) -> str:
    schema = conn.execute(sa.text("SELECT current_schema()")).scalar_one_or_none()
    if not schema:
        raise RuntimeError("Unable to determine active PostgreSQL current_schema().")
    return str(schema)


def _get_postgres_column_types(
    conn: sa.Connection, schema: str
) -> dict[tuple[str, str], str]:
    """Return {(table_name, column_name): data_type} for the active PostgreSQL schema."""
    rows = conn.execute(
        sa.text(
            "SELECT table_name, column_name, data_type "
            "FROM information_schema.columns "
            "WHERE table_schema = :schema"
        ),
        {"schema": schema},
    ).fetchall()
    return {(r[0], r[1]): r[2] for r in rows}


def _validate_schema_and_types(
    conn: sa.Connection, dialect_name: str, schema: str | None = None
) -> dict[tuple[str, str], str]:
    """Ensure all target tables/columns exist and have supported source types before DDL."""
    if dialect_name == "postgresql":
        assert schema is not None
        col_types = _get_postgres_column_types(conn, schema)
        for table, col in UUID_COLUMNS:
            dtype = col_types.get((table, col))
            if dtype is None:
                raise ValueError(
                    f"Required column {schema}.{table}.{col} does not exist."
                )
            if dtype not in SUPPORTED_PG_SOURCE_TYPES:
                raise ValueError(
                    f"Unsupported source type '{dtype}' for {schema}.{table}.{col}; "
                    f"expected one of {sorted(SUPPORTED_PG_SOURCE_TYPES)}."
                )
        return col_types

    inspector = sa.inspect(conn)
    existing_tables = set(inspector.get_table_names())
    sqlite_types: dict[tuple[str, str], str] = {}
    for table, col in UUID_COLUMNS:
        if table not in existing_tables:
            raise ValueError(f"Required table '{table}' does not exist.")
        cols_meta = {c["name"]: c for c in inspector.get_columns(table)}
        if col not in cols_meta:
            raise ValueError(f"Required column '{table}.{col}' does not exist.")
        col_type_str = str(cols_meta[col]["type"]).lower()
        if not any(
            tok in col_type_str for tok in ("char", "text", "varchar", "uuid", "string")
        ):
            raise ValueError(
                f"Unsupported source type '{cols_meta[col]['type']}' for {table}.{col}."
            )
        sqlite_types[(table, col)] = col_type_str
    return sqlite_types


def _validate_uuid_values(
    conn: sa.Connection, dialect_name: str, schema: str | None = None
) -> None:
    """Fail before any schema change if any non-null target column contains invalid or empty UUID text."""
    for table, col in UUID_COLUMNS:
        if dialect_name == "postgresql":
            assert schema is not None
            q_schema = _quote_ident(schema)
            q_table = _quote_ident(table)
            q_col = _quote_ident(col)
            invalid_count = conn.execute(
                sa.text(
                    f"SELECT count(*) FROM {q_schema}.{q_table} "
                    f"WHERE {q_col} IS NOT NULL AND {q_col}::text !~ :pat"
                ),
                {"pat": UUID_REGEX},
            ).scalar_one()
            if invalid_count:
                raise ValueError(
                    f"Cannot convert {schema}.{table}.{col} to uuid: found {invalid_count} invalid UUID value(s)."
                )
        else:
            q_table = _quote_ident(table)
            q_col = _quote_ident(col)
            rows = conn.execute(
                sa.text(f"SELECT {q_col} FROM {q_table} WHERE {q_col} IS NOT NULL")
            ).fetchall()
            for (val,) in rows:
                if not isinstance(val, str) or val != val.strip():
                    raise ValueError(
                        f"Cannot convert {table}.{col} to uuid: invalid UUID value '{val}'."
                    )
                try:
                    uuid.UUID(val)
                except (ValueError, TypeError) as exc:
                    raise ValueError(
                        f"Cannot convert {table}.{col} to uuid: invalid UUID value '{val}'."
                    ) from exc


def _discover_postgres_foreign_keys(
    conn: sa.Connection, schema: str, target_pairs: set[tuple[str, str]]
) -> list[dict]:
    """Discover all inbound and outbound FKs in `schema` involving `target_pairs`."""
    if not target_pairs:
        return []

    rows = conn.execute(
        sa.text("""
            SELECT
                c.conname,
                src_ns.nspname AS src_schema,
                src_cls.relname AS src_table,
                ARRAY(
                    SELECT a.attname
                    FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
                    JOIN pg_attribute a
                      ON a.attrelid = c.conrelid AND a.attnum = k.attnum
                    ORDER BY k.ord
                ) AS src_cols,
                ref_ns.nspname AS ref_schema,
                ref_cls.relname AS ref_table,
                ARRAY(
                    SELECT a.attname
                    FROM unnest(c.confkey) WITH ORDINALITY AS k(attnum, ord)
                    JOIN pg_attribute a
                      ON a.attrelid = c.confrelid AND a.attnum = k.attnum
                    ORDER BY k.ord
                ) AS ref_cols,
                c.confupdtype::text AS on_update_code,
                c.confdeltype::text AS on_delete_code,
                c.condeferrable,
                c.condeferred
            FROM pg_constraint c
            JOIN pg_class src_cls ON src_cls.oid = c.conrelid
            JOIN pg_namespace src_ns ON src_ns.oid = src_cls.relnamespace
            JOIN pg_class ref_cls ON ref_cls.oid = c.confrelid
            JOIN pg_namespace ref_ns ON ref_ns.oid = ref_cls.relnamespace
            WHERE c.contype = 'f'
              AND (src_ns.nspname = :schema OR ref_ns.nspname = :schema)
            ORDER BY c.conname
            """),
        {"schema": schema},
    ).fetchall()

    matched: list[dict] = []
    for row in rows:
        (
            conname,
            src_schema,
            src_table,
            src_cols,
            ref_schema,
            ref_table,
            ref_cols,
            on_update_code,
            on_delete_code,
            deferrable,
            initially_deferred,
        ) = row
        src_hit = src_schema == schema and any(
            (src_table, col) in target_pairs for col in src_cols
        )
        ref_hit = ref_schema == schema and any(
            (ref_table, col) in target_pairs for col in ref_cols
        )
        if src_hit or ref_hit:
            matched.append(
                {
                    "name": conname,
                    "src_schema": src_schema,
                    "src_table": src_table,
                    "src_cols": list(src_cols),
                    "ref_schema": ref_schema,
                    "ref_table": ref_table,
                    "ref_cols": list(ref_cols),
                    "on_update": _PG_FK_ACTION_MAP.get(on_update_code, "NO ACTION"),
                    "on_delete": _PG_FK_ACTION_MAP.get(on_delete_code, "NO ACTION"),
                    "deferrable": bool(deferrable),
                    "initially_deferred": bool(initially_deferred),
                }
            )
    return matched


def _drop_postgres_foreign_keys(conn: sa.Connection, fks: list[dict]) -> None:
    """Explicitly drop each discovered FK constraint without CASCADE."""
    for fk in fks:
        q_src = f"{_quote_ident(fk['src_schema'])}.{_quote_ident(fk['src_table'])}"
        q_name = _quote_ident(fk["name"])
        conn.execute(sa.text(f"ALTER TABLE {q_src} DROP CONSTRAINT {q_name}"))


def _recreate_postgres_foreign_keys(conn: sa.Connection, fks: list[dict]) -> None:
    """Recreate each dropped FK with exact name, columns, actions, and deferrability."""
    for fk in fks:
        q_src = f"{_quote_ident(fk['src_schema'])}.{_quote_ident(fk['src_table'])}"
        q_ref = f"{_quote_ident(fk['ref_schema'])}.{_quote_ident(fk['ref_table'])}"
        q_name = _quote_ident(fk["name"])
        src_cols_sql = ", ".join(_quote_ident(c) for c in fk["src_cols"])
        ref_cols_sql = ", ".join(_quote_ident(c) for c in fk["ref_cols"])
        defer_sql = ""
        if fk["deferrable"]:
            defer_sql = (
                " DEFERRABLE INITIALLY DEFERRED"
                if fk["initially_deferred"]
                else " DEFERRABLE INITIALLY IMMEDIATE"
            )
        conn.execute(
            sa.text(
                f"ALTER TABLE {q_src} ADD CONSTRAINT {q_name} "
                f"FOREIGN KEY ({src_cols_sql}) REFERENCES {q_ref} ({ref_cols_sql}) "
                f"ON UPDATE {fk['on_update']} ON DELETE {fk['on_delete']}{defer_sql}"
            )
        )


def _pg_revert_type_sql(original_type: str) -> str:
    if original_type == "text":
        return "text"
    if original_type in ("character", "char"):
        return "char(36)"
    return "varchar(36)"


def upgrade() -> None:
    conn = op.get_bind()
    dialect_name = conn.dialect.name
    schema = _get_current_schema(conn) if dialect_name == "postgresql" else None

    # 1. Pre-flight: verify all required tables/columns exist and have supported types.
    col_types = _validate_schema_and_types(conn, dialect_name, schema)

    # 2. Pre-flight: validate all non-null UUID values (rejecting empty/invalid strings).
    _validate_uuid_values(conn, dialect_name, schema)

    if dialect_name != "postgresql":
        return

    assert schema is not None
    columns_to_convert = [
        (table, col, col_types[(table, col)])
        for table, col in UUID_COLUMNS
        if col_types[(table, col)] != "uuid"
    ]
    if not columns_to_convert:
        return

    target_pairs = {(table, col) for table, col, _ in columns_to_convert}
    fks = _discover_postgres_foreign_keys(conn, schema, target_pairs)
    _drop_postgres_foreign_keys(conn, fks)

    q_schema = _quote_ident(schema)
    for table, col, _ in columns_to_convert:
        q_table = _quote_ident(table)
        q_col = _quote_ident(col)
        conn.execute(
            sa.text(
                f"ALTER TABLE {q_schema}.{q_table} "
                f"ALTER COLUMN {q_col} TYPE uuid USING {q_col}::text::uuid"
            )
        )

    _recreate_postgres_foreign_keys(conn, fks)

    # Record exactly which columns this migration converted so downgrade never touches pre-existing UUIDs.
    q_track = _quote_ident(TRACKING_TABLE)
    conn.execute(
        sa.text(
            f"CREATE TABLE IF NOT EXISTS {q_schema}.{q_track} ("
            "table_name text NOT NULL, "
            "column_name text NOT NULL, "
            "original_type text NOT NULL, "
            "PRIMARY KEY (table_name, column_name)"
            ")"
        )
    )
    for table, col, orig_type in columns_to_convert:
        conn.execute(
            sa.text(
                f"INSERT INTO {q_schema}.{q_track} (table_name, column_name, original_type) "
                "VALUES (:t, :c, :o) ON CONFLICT (table_name, column_name) DO NOTHING"
            ),
            {"t": table, "c": col, "o": orig_type},
        )


def downgrade() -> None:
    conn = op.get_bind()
    if conn.dialect.name != "postgresql":
        return

    schema = _get_current_schema(conn)
    has_tracking = conn.execute(
        sa.text(
            "SELECT EXISTS ("
            "SELECT 1 FROM information_schema.tables "
            "WHERE table_schema = :schema AND table_name = :tbl"
            ")"
        ),
        {"schema": schema, "tbl": TRACKING_TABLE},
    ).scalar_one()

    if not has_tracking:
        return

    q_schema = _quote_ident(schema)
    q_track = _quote_ident(TRACKING_TABLE)
    tracked_rows = conn.execute(
        sa.text(
            f"SELECT table_name, column_name, original_type FROM {q_schema}.{q_track}"
        )
    ).fetchall()

    col_types = _get_postgres_column_types(conn, schema)
    columns_to_revert = [
        (table, col, orig_type)
        for table, col, orig_type in tracked_rows
        if col_types.get((table, col)) == "uuid"
    ]

    if columns_to_revert:
        target_pairs = {(table, col) for table, col, _ in columns_to_revert}
        fks = _discover_postgres_foreign_keys(conn, schema, target_pairs)
        _drop_postgres_foreign_keys(conn, fks)

        for table, col, orig_type in columns_to_revert:
            q_table = _quote_ident(table)
            q_col = _quote_ident(col)
            sql_type = _pg_revert_type_sql(orig_type)
            conn.execute(
                sa.text(
                    f"ALTER TABLE {q_schema}.{q_table} "
                    f"ALTER COLUMN {q_col} TYPE {sql_type} USING {q_col}::{sql_type}"
                )
            )

        _recreate_postgres_foreign_keys(conn, fks)

    conn.execute(sa.text(f"DROP TABLE IF EXISTS {q_schema}.{q_track}"))
