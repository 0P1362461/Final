import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import smtplib
import ssl
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from email import policy
from email.parser import BytesParser
from email.utils import formataddr
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, urlencode, urlparse

import pymysql
from pymysql.cursors import DictCursor


ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "orbit.db"
MYSQL_CONFIG = {
    "host": os.environ.get("ORBIT_DB_HOST", "127.0.0.1"),
    "port": int(os.environ.get("ORBIT_DB_PORT", "3306")),
    "user": os.environ.get("ORBIT_DB_USER", "root"),
    "password": os.environ.get("ORBIT_DB_PASSWORD", ""),
    "database": os.environ.get("ORBIT_DB_NAME", "International_db"),
    "charset": "utf8mb4",
    "cursorclass": DictCursor,
    "autocommit": True,
    "connect_timeout": 5,
}
MAX_UPLOAD_BYTES = 8 * 1024 * 1024
MAX_PASSPORT_PHOTO_BYTES = 293 * 1024
MAX_UPLOAD_COUNT = 5
MAX_UPLOAD_REQUEST_BYTES = MAX_UPLOAD_BYTES * MAX_UPLOAD_COUNT + 65536
MAX_MESSAGE_REQUEST_BYTES = MAX_UPLOAD_BYTES + 65536
MAX_PAYMENT_REQUEST_BYTES = MAX_UPLOAD_BYTES + 65536
PASSPORT_PHOTO_CATEGORY = "Two recent passport-size color photos"
VISA_CASE_STATUSES = {
    "documents_pending",
    "ready_for_submission",
    "submitted_to_ecitizen",
    "under_review",
    "action_required",
    "approved",
    "refused",
}
VISA_CASE_STATUS_LABELS = {
    "documents_pending": "Documents being prepared",
    "ready_for_submission": "Ready for eCitizen submission",
    "submitted_to_ecitizen": "Submitted to eCitizen",
    "under_review": "Under review",
    "action_required": "Additional documents required",
    "approved": "Approved",
    "refused": "Refused",
}
IMMIGRATION_TYPE_LABELS = {
    "student_pass": "Student Pass",
    "visitor_pass_extension": "Visitor's Pass (Extension)",
    "special_pass": "Special Pass",
    "work_permit": "Work Permit",
    "dependent_pass": "Dependant's Pass",
    "other": "Other",
}
DOCUMENT_CATEGORIES = {
    "Form 30 (institution signed/stamped)",
    "Institution cover letter (course and duration)",
    "Sponsor commitment letter",
    "Sponsor passport copy",
    "Proof of funds (self-sponsored)",
    "Parent consent letter (minor)",
    "Parent passport + birth certificate (minor)",
    "Applicant passport bio-data page",
    "Current immigration status (if in Kenya)",
    "Two recent passport-size color photos",
    "Certified academic certificates (new student)",
    "Certified academic certificates (internship/research)",
    "CV (internship/research)",
    "Research permit (if applicable)",
    "Certified progress report/transcripts (renewal)",
    "Previous student pass (renewal)",
    "Institution registration certificate (new student)",
    "English translation of foreign-language documents",
    "Refugee Affairs clearance (if applicable)",
    "Parent Kenya residence permit (minor, non-boarder)",
    "Police clearance certificate",
    "Official student pass checklist",
    "Other immigration form",
    "Other supporting document",
}


def connect_legacy_db():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def connect_auth_db():
    return pymysql.connect(**MYSQL_CONFIG)


DEFAULT_PORTAL_BRANDING = {
    "system_name": "Orbit",
    "theme_preset": "default",
    "primary_color": "#207c75",
    "accent_color": "#e3a06f",
    "sign_in_heading": "",
    "sign_in_message": "Sign in with your email and password. Your account role is applied automatically.",
    "support_name": "",
    "support_email": "",
    "support_phone": "",
    "support_url": "",
    "notification_sender_name": "",
    "notification_footer": "",
}
BRANDING_ASSET_LIMITS = {"logo": 2 * 1024 * 1024, "favicon": 512 * 1024}
PORTAL_THEME_PRESETS = {
    "default": {"primary_color": "#207c75", "accent_color": "#e3a06f"},
    "ocean": {"primary_color": "#2563a6", "accent_color": "#53b8c5"},
    "forest": {"primary_color": "#2f7958", "accent_color": "#d6aa59"},
    "plum": {"primary_color": "#6b58a6", "accent_color": "#df9d7a"},
    "sunset": {"primary_color": "#b75a3d", "accent_color": "#e0a04b"},
}


def set_university_name(cursor, university_name):
    cursor.execute(
        """
        INSERT INTO orbit_settings (setting_key, setting_value)
        VALUES ('university_name', %s)
        ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)
        """,
        (university_name,),
    )


def load_portal_branding():
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            setting_keys = tuple(DEFAULT_PORTAL_BRANDING)
            placeholders = ", ".join(["%s"] * len(setting_keys))
            cursor.execute(
                f"""
                SELECT setting_key, setting_value
                FROM orbit_settings
                WHERE setting_key IN ({placeholders})
                """,
                setting_keys,
            )
            stored_settings = {
                row["setting_key"]: row["setting_value"] for row in cursor.fetchall()
            }
            cursor.execute(
                """
                SELECT asset_key,
                       DATE_FORMAT(updated_at, '%Y%m%d%H%i%s%f') AS version
                FROM orbit_branding_assets
                """
            )
            asset_versions = {
                row["asset_key"]: row["version"] for row in cursor.fetchall()
            }
    branding = {
        key: stored_settings.get(key, value)
        for key, value in DEFAULT_PORTAL_BRANDING.items()
    }
    branding["logo_version"] = asset_versions.get("logo")
    branding["favicon_version"] = asset_versions.get("favicon")
    return branding


def initialize_auth_db():
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    full_name VARCHAR(100) NOT NULL,
                    email VARCHAR(150) NOT NULL,
                    password VARCHAR(255) NOT NULL,
                    university VARCHAR(150) NOT NULL DEFAULT '',
                    program VARCHAR(150) NOT NULL DEFAULT '',
                    program_start_date DATE NULL,
                    academic_term VARCHAR(40) NULL,
                    creted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE KEY users_email_unique (email)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_settings (
                    setting_key VARCHAR(50) NOT NULL PRIMARY KEY,
                    setting_value TEXT NOT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute("SHOW COLUMNS FROM orbit_settings LIKE 'setting_value'")
            setting_value_column = cursor.fetchone()
            if setting_value_column and setting_value_column["Type"].lower().startswith("varchar("):
                cursor.execute(
                    "ALTER TABLE orbit_settings MODIFY setting_value TEXT NOT NULL"
                )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_branding_assets (
                    asset_key VARCHAR(16) NOT NULL PRIMARY KEY,
                    media_type VARCHAR(30) NOT NULL,
                    file_data MEDIUMBLOB NOT NULL,
                    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
                        ON UPDATE CURRENT_TIMESTAMP(6)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                INSERT IGNORE INTO orbit_settings (setting_key, setting_value)
                VALUES ('university_name', 'Northbridge University')
                """
            )
            cursor.executemany(
                """
                INSERT IGNORE INTO orbit_settings (setting_key, setting_value)
                VALUES (%s, %s)
                """,
                tuple(DEFAULT_PORTAL_BRANDING.items()),
            )
            for column, definition in (
                ("university", "VARCHAR(150) NOT NULL DEFAULT ''"),
                ("program", "VARCHAR(150) NOT NULL DEFAULT ''"),
                ("program_start_date", "DATE NULL"),
                ("academic_term", "VARCHAR(40) NULL"),
            ):
                cursor.execute(f"SHOW COLUMNS FROM users LIKE '{column}'")
                if cursor.fetchone() is None:
                    cursor.execute(
                        f"ALTER TABLE users ADD COLUMN {column} {definition}"
                    )
            for column, definition in (
                ("account_role", "VARCHAR(20) NOT NULL DEFAULT 'student'"),
                ("access_status", "VARCHAR(20) NOT NULL DEFAULT 'approved'"),
            ):
                cursor.execute(f"SHOW COLUMNS FROM users LIKE '{column}'")
                if cursor.fetchone() is None:
                    cursor.execute(
                        f"ALTER TABLE users ADD COLUMN {column} {definition}"
                    )
            cursor.execute(
                "SHOW TABLE STATUS WHERE Name = 'users'"
            )
            table_status = cursor.fetchone()
            if table_status and table_status["Collation"] != "utf8mb4_unicode_ci":
                cursor.execute(
                    "ALTER TABLE users CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
                )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_sessions (
                    token_hash CHAR(64) NOT NULL PRIMARY KEY,
                    user_id INT NOT NULL,
                    expires_at DATETIME NOT NULL,
                    CONSTRAINT orbit_sessions_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_immigration_officers (
                    user_id INT NOT NULL PRIMARY KEY,
                    approved_by INT NULL,
                    approved_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    CONSTRAINT orbit_immigration_officers_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE,
                    CONSTRAINT orbit_immigration_officers_approver_fk
                        FOREIGN KEY (approved_by) REFERENCES users(id)
                        ON DELETE SET NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_officer_access (
                    email VARCHAR(150) NOT NULL PRIMARY KEY,
                    granted_by INT NULL,
                    granted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    CONSTRAINT orbit_officer_access_granted_by_fk
                        FOREIGN KEY (granted_by) REFERENCES users(id)
                        ON DELETE SET NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_migrations (
                    migration_key VARCHAR(100) NOT NULL PRIMARY KEY,
                    completed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                "SELECT 1 FROM orbit_migrations WHERE migration_key = %s",
                ("sqlite_auth_to_mysql_v1",),
            )
            migration_complete = cursor.fetchone() is not None

    if not migration_complete:
        migrate_sqlite_auth()
        with connect_auth_db() as db:
            with db.cursor() as cursor:
                cursor.execute(
                    "INSERT IGNORE INTO orbit_migrations (migration_key) VALUES (%s)",
                    ("sqlite_auth_to_mysql_v1",),
                )
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            cursor.execute(
                """
                UPDATE users
                JOIN orbit_officer_access access
                    ON LOWER(access.email) = LOWER(users.email)
                SET users.account_role = 'officer',
                    users.access_status = 'approved'
                WHERE users.account_role = 'student'
                """
            )
            initial_admin_email = os.environ.get(
                "ORBIT_INITIAL_ADMIN_EMAIL", ""
            ).strip().lower()
            if initial_admin_email:
                cursor.execute(
                    """
                    UPDATE users
                    SET account_role = 'admin', access_status = 'approved'
                    WHERE LOWER(email) = %s
                    """,
                    (initial_admin_email,),
                )
            cursor.execute(
                """
                DELETE officer
                FROM orbit_immigration_officers officer
                JOIN users ON users.id = officer.user_id
                WHERE users.account_role <> 'officer'
                   OR users.access_status <> 'approved'
                """
            )
            cursor.execute(
                """
                INSERT INTO orbit_immigration_officers (user_id)
                SELECT id FROM users
                WHERE account_role = 'officer' AND access_status = 'approved'
                ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)
                """
            )


def migrate_sqlite_auth():
    if not DB_PATH.is_file():
        return

    with connect_legacy_db() as sqlite_db:
        sqlite_users = sqlite_db.execute(
            "SELECT id, name, email, password_hash, created_at FROM users"
        ).fetchall()
        sqlite_sessions = sqlite_db.execute(
            """
            SELECT sessions.token_hash, users.email, sessions.expires_at
            FROM sessions
            JOIN users ON users.id = sessions.user_id
            """
        ).fetchall()

    with connect_auth_db() as mysql_db:
        with mysql_db.cursor() as cursor:
            for user in sqlite_users:
                cursor.execute(
                    """
                    INSERT IGNORE INTO users (id, full_name, email, password, creted_at)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (
                        user["id"],
                        user["name"],
                        user["email"],
                        user["password_hash"],
                        user["created_at"],
                    ),
                )

            for session in sqlite_sessions:
                cursor.execute(
                    "SELECT id FROM users WHERE email = %s",
                    (session["email"],),
                )
                user = cursor.fetchone()
                if user:
                    cursor.execute(
                        """
                        INSERT IGNORE INTO orbit_sessions (token_hash, user_id, expires_at)
                        VALUES (%s, %s, %s)
                        """,
                        (session["token_hash"], user["id"], session["expires_at"]),
                    )


def initialize_portal_db():
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_messages (
                    id INT NOT NULL PRIMARY KEY,
                    initials VARCHAR(10) NOT NULL,
                    sender VARCHAR(100) NOT NULL,
                    role VARCHAR(150) NOT NULL,
                    subject VARCHAR(255) NOT NULL,
                    preview TEXT NOT NULL,
                    date VARCHAR(50) NOT NULL,
                    unread TINYINT(1) NOT NULL DEFAULT 1,
                    color VARCHAR(30) NOT NULL,
                    body LONGTEXT NOT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_replies (
                    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    message_id INT NOT NULL,
                    body LONGTEXT NOT NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    CONSTRAINT orbit_replies_message_fk
                        FOREIGN KEY (message_id) REFERENCES orbit_messages(id)
                        ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_documents (
                    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    user_id INT NOT NULL,
                    category VARCHAR(80) NOT NULL,
                    filename VARCHAR(255) NOT NULL,
                    media_type VARCHAR(40) NOT NULL,
                    file_size INT UNSIGNED NOT NULL,
                    file_data MEDIUMBLOB NOT NULL,
                    uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    KEY orbit_documents_user_uploaded_idx (user_id, uploaded_at),
                    CONSTRAINT orbit_documents_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_document_reviews (
                    user_id INT NOT NULL PRIMARY KEY,
                    status ENUM('pending', 'complete', 'action_required') NOT NULL
                        DEFAULT 'pending',
                    feedback TEXT NULL,
                    reviewer_id INT NULL,
                    reviewed_at DATETIME NULL,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                        ON UPDATE CURRENT_TIMESTAMP,
                    CONSTRAINT orbit_document_reviews_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE,
                    CONSTRAINT orbit_document_reviews_reviewer_fk
                        FOREIGN KEY (reviewer_id) REFERENCES users(id)
                        ON DELETE SET NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_visa_cases (
                    user_id INT NOT NULL PRIMARY KEY,
                    status ENUM(
                        'documents_pending', 'ready_for_submission',
                        'submitted_to_ecitizen', 'under_review',
                        'action_required', 'approved', 'refused'
                    ) NOT NULL DEFAULT 'documents_pending',
                    application_type VARCHAR(40) NULL,
                    application_type_other VARCHAR(120) NULL,
                    application_reference VARCHAR(150) NULL,
                    status_note TEXT NULL,
                    updated_by INT NULL,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                        ON UPDATE CURRENT_TIMESTAMP,
                    CONSTRAINT orbit_visa_cases_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE,
                    CONSTRAINT orbit_visa_cases_updater_fk
                        FOREIGN KEY (updated_by) REFERENCES users(id)
                        ON DELETE SET NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_case_messages (
                    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    user_id INT NOT NULL,
                    sender_id INT NULL,
                    sender_role ENUM('student', 'admin') NOT NULL,
                    body TEXT NOT NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    student_read_at DATETIME NULL,
                    admin_read_at DATETIME NULL,
                    KEY orbit_case_messages_user_created_idx (user_id, created_at),
                    CONSTRAINT orbit_case_messages_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE,
                    CONSTRAINT orbit_case_messages_sender_fk
                        FOREIGN KEY (sender_id) REFERENCES users(id)
                        ON DELETE SET NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_private_messages (
                    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    sender_id INT NOT NULL,
                    recipient_id INT NOT NULL,
                    body TEXT NOT NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    read_at DATETIME NULL,
                    KEY orbit_private_messages_sender_idx (sender_id, recipient_id, id),
                    KEY orbit_private_messages_recipient_idx (recipient_id, sender_id, id),
                    CONSTRAINT orbit_private_messages_sender_fk
                        FOREIGN KEY (sender_id) REFERENCES users(id)
                        ON DELETE CASCADE,
                    CONSTRAINT orbit_private_messages_recipient_fk
                        FOREIGN KEY (recipient_id) REFERENCES users(id)
                        ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_private_message_attachments (
                    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    message_id BIGINT UNSIGNED NOT NULL,
                    filename VARCHAR(255) NOT NULL,
                    media_type VARCHAR(40) NOT NULL,
                    file_size INT UNSIGNED NOT NULL,
                    file_data MEDIUMBLOB NOT NULL,
                    UNIQUE KEY orbit_private_message_attachment_message_unique (message_id),
                    CONSTRAINT orbit_private_message_attachment_message_fk
                        FOREIGN KEY (message_id) REFERENCES orbit_private_messages(id)
                        ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_visa_payment_instructions (
                    user_id INT NOT NULL PRIMARY KEY,
                    guidance TEXT NOT NULL,
                    filename VARCHAR(255) NOT NULL,
                    media_type VARCHAR(40) NOT NULL,
                    file_size INT UNSIGNED NOT NULL,
                    file_data MEDIUMBLOB NOT NULL,
                    uploaded_by INT NULL,
                    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
                        ON UPDATE CURRENT_TIMESTAMP(6),
                    CONSTRAINT orbit_visa_payment_instructions_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE,
                    CONSTRAINT orbit_visa_payment_instructions_officer_fk
                        FOREIGN KEY (uploaded_by) REFERENCES users(id)
                        ON DELETE SET NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_visa_payment_receipts (
                    user_id INT NOT NULL PRIMARY KEY,
                    filename VARCHAR(255) NOT NULL,
                    media_type VARCHAR(40) NOT NULL,
                    file_size INT UNSIGNED NOT NULL,
                    file_data MEDIUMBLOB NOT NULL,
                    uploaded_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
                        ON UPDATE CURRENT_TIMESTAMP(6),
                    CONSTRAINT orbit_visa_payment_receipts_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_user_profiles (
                    user_id INT NOT NULL PRIMARY KEY,
                    profile_image_data MEDIUMBLOB NULL,
                    profile_image_type VARCHAR(30) NULL,
                    profile_image_updated_at DATETIME NULL,
                    CONSTRAINT orbit_user_profiles_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_student_visa_profiles (
                    user_id INT NOT NULL PRIMARY KEY,
                    visa_expiry_date DATE NOT NULL,
                    immigration_status_type VARCHAR(40) NOT NULL
                        DEFAULT 'student_pass',
                    immigration_status_other VARCHAR(120) NULL,
                    phone_number VARCHAR(20) NULL,
                    notify_email TINYINT(1) NOT NULL DEFAULT 0,
                    notify_sms TINYINT(1) NOT NULL DEFAULT 0,
                    notify_whatsapp TINYINT(1) NOT NULL DEFAULT 0,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                        ON UPDATE CURRENT_TIMESTAMP,
                    CONSTRAINT orbit_student_visa_profiles_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_visa_notifications (
                    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    user_id INT NOT NULL,
                    visa_expiry_date DATE NOT NULL,
                    days_before SMALLINT NOT NULL,
                    channel ENUM('in_app', 'email', 'sms', 'whatsapp') NOT NULL,
                    body TEXT NOT NULL,
                    status ENUM('pending', 'sent', 'failed', 'cancelled') NOT NULL
                        DEFAULT 'pending',
                    attempt_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
                    next_attempt_at DATETIME NULL,
                    last_error VARCHAR(1000) NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    sent_at DATETIME NULL,
                    read_at DATETIME NULL,
                    UNIQUE KEY orbit_visa_notifications_dedupe_idx
                        (user_id, visa_expiry_date, days_before, channel),
                    KEY orbit_visa_notifications_dispatch_idx
                        (channel, status, next_attempt_at),
                    CONSTRAINT orbit_visa_notifications_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_assistant_reminder_preferences (
                    user_id INT NOT NULL PRIMARY KEY,
                    enabled TINYINT(1) NOT NULL DEFAULT 0,
                    notify_email TINYINT(1) NOT NULL DEFAULT 0,
                    notify_sms TINYINT(1) NOT NULL DEFAULT 0,
                    notify_whatsapp TINYINT(1) NOT NULL DEFAULT 0,
                    phone_number VARCHAR(20) NULL,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                        ON UPDATE CURRENT_TIMESTAMP,
                    CONSTRAINT orbit_assistant_reminder_preferences_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS orbit_assistant_reminder_deliveries (
                    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    user_id INT NOT NULL,
                    reminder_date DATE NOT NULL,
                    channel ENUM('email', 'sms', 'whatsapp') NOT NULL,
                    body TEXT NOT NULL,
                    status ENUM('pending', 'sent', 'failed', 'cancelled') NOT NULL
                        DEFAULT 'pending',
                    attempt_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
                    next_attempt_at DATETIME NULL,
                    last_error VARCHAR(1000) NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    sent_at DATETIME NULL,
                    UNIQUE KEY orbit_assistant_reminder_daily_idx
                        (user_id, reminder_date, channel),
                    KEY orbit_assistant_reminder_dispatch_idx
                        (channel, status, next_attempt_at),
                    CONSTRAINT orbit_assistant_reminder_deliveries_user_fk
                        FOREIGN KEY (user_id) REFERENCES users(id)
                        ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
            cursor.execute(
                "SELECT 1 FROM orbit_migrations WHERE migration_key = %s",
                ("sqlite_portal_to_mysql_v1",),
            )
            migration_complete = cursor.fetchone() is not None

    if not migration_complete:
        migrate_sqlite_portal()
        with connect_auth_db() as db:
            with db.cursor() as cursor:
                cursor.execute(
                    "INSERT IGNORE INTO orbit_migrations (migration_key) VALUES (%s)",
                    ("sqlite_portal_to_mysql_v1",),
                )

    with connect_auth_db() as db:
        with db.cursor() as cursor:
            cursor.execute(
                "SHOW COLUMNS FROM orbit_visa_cases LIKE %s",
                ("application_type",),
            )
            if not cursor.fetchone():
                cursor.execute(
                    """
                    ALTER TABLE orbit_visa_cases
                    ADD COLUMN application_type VARCHAR(40) NULL
                    """
                )
                cursor.execute(
                    """
                    UPDATE orbit_visa_cases
                    SET application_type = 'student_pass'
                    WHERE application_type IS NULL
                    """
                )
            cursor.execute(
                "SHOW COLUMNS FROM orbit_visa_cases LIKE %s",
                ("application_type_other",),
            )
            if not cursor.fetchone():
                cursor.execute(
                    """
                    ALTER TABLE orbit_visa_cases
                    ADD COLUMN application_type_other VARCHAR(120) NULL
                    """
                )
            cursor.execute(
                "SHOW COLUMNS FROM orbit_student_visa_profiles LIKE %s",
                ("immigration_status_type",),
            )
            if not cursor.fetchone():
                cursor.execute(
                    """
                    ALTER TABLE orbit_student_visa_profiles
                    ADD COLUMN immigration_status_type VARCHAR(40) NOT NULL
                        DEFAULT 'student_pass'
                    """
                )
            cursor.execute(
                "SHOW COLUMNS FROM orbit_student_visa_profiles LIKE %s",
                ("immigration_status_other",),
            )
            if not cursor.fetchone():
                cursor.execute(
                    """
                    ALTER TABLE orbit_student_visa_profiles
                    ADD COLUMN immigration_status_other VARCHAR(120) NULL
                    """
                )


def migrate_sqlite_portal():
    if not DB_PATH.is_file():
        return

    with connect_legacy_db() as sqlite_db:
        messages = sqlite_db.execute(
            """
            SELECT id, initials, sender, role, subject, preview, date,
                   unread, color, body
            FROM messages
            """
        ).fetchall()
        replies = sqlite_db.execute(
            "SELECT id, message_id, body, created_at FROM replies"
        ).fetchall()

    with connect_auth_db() as mysql_db:
        with mysql_db.cursor() as cursor:
            for message in messages:
                cursor.execute(
                    """
                    INSERT IGNORE INTO orbit_messages
                        (id, initials, sender, role, subject, preview, date,
                         unread, color, body)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    tuple(message),
                )
            for reply in replies:
                cursor.execute(
                    """
                    INSERT IGNORE INTO orbit_replies (id, message_id, body, created_at)
                    VALUES (%s, %s, %s, %s)
                    """,
                    tuple(reply),
                )


def load_case_messages(user_id, viewer_role, mark_read=False):
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            if viewer_role == "student":
                unread_column = "student_read_at"
                unread_role = "admin"
            else:
                unread_column = "admin_read_at"
                unread_role = "student"
            if mark_read:
                cursor.execute(
                    f"""
                    UPDATE orbit_case_messages
                    SET {unread_column} = UTC_TIMESTAMP()
                    WHERE user_id = %s AND sender_role = %s
                      AND {unread_column} IS NULL
                    """,
                    (user_id, unread_role),
                )

            cursor.execute(
                f"""
                SELECT m.id, m.sender_role, m.body,
                       DATE_FORMAT(m.created_at, '%%Y-%%m-%%dT%%H:%%i:%%sZ') AS created_at,
                       DATE_FORMAT(m.created_at, '%%b %%e, %%Y %%l:%%i %%p') AS date,
                       sender.full_name AS sender_name,
                       (m.sender_role = %s AND m.{unread_column} IS NULL) AS unread
                FROM orbit_case_messages m
                LEFT JOIN users sender ON sender.id = m.sender_id
                WHERE m.user_id = %s
                ORDER BY m.id
                """,
                (unread_role, user_id),
            )
            rows = cursor.fetchall()

    messages = []
    for row in rows:
        is_mine = row["sender_role"] == viewer_role
        is_admin = row["sender_role"] == "admin"
        sender = "You" if is_mine else (
            row["sender_name"] or ("Immigration officer" if is_admin else "Student")
        )
        messages.append(
            {
                "id": row["id"],
                "sender": sender,
                "role": "You" if is_mine else ("Immigration officer" if is_admin else "Student"),
                "subject": "Visa application update" if is_admin else "Message to immigration team",
                "preview": row["body"][:180],
                "date": row["date"],
                "unread": bool(row["unread"]),
                "color": "lavender" if is_admin else "peach",
                "body": row["body"],
                "sender_role": row["sender_role"],
                "is_mine": is_mine,
                "created_at": row["created_at"],
            }
        )
    return messages


def load_private_conversations(user):
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            cursor.execute(
                """
                SELECT peer.id AS peer_id, peer.full_name AS peer_name, peer.email AS peer_email,
                       latest.body AS latest_body, latest.sender_id,
                       DATE_FORMAT(latest.created_at, '%%Y-%%m-%%dT%%H:%%i:%%sZ') AS created_at,
                       DATE_FORMAT(latest.created_at, '%%b %%e, %%Y %%l:%%i %%p') AS date,
                       (SELECT COUNT(*) FROM orbit_private_messages incoming
                        WHERE incoming.sender_id = peer.id
                          AND incoming.recipient_id = %s
                          AND incoming.read_at IS NULL) AS unread_count
                FROM (
                    SELECT CASE WHEN sender_id = %s THEN recipient_id ELSE sender_id END
                               AS peer_id,
                           MAX(id) AS latest_id
                    FROM orbit_private_messages
                    WHERE sender_id = %s OR recipient_id = %s
                    GROUP BY peer_id
                ) conversations
                JOIN orbit_private_messages latest ON latest.id = conversations.latest_id
                JOIN users peer ON peer.id = conversations.peer_id
                ORDER BY latest.created_at DESC, latest.id DESC
                """,
                (user["id"], user["id"], user["id"], user["id"]),
            )
            rows = cursor.fetchall()

    admin_emails = configured_staff_emails()
    conversations = []
    for row in rows:
        peer_is_admin = row["peer_email"].strip().lower() in admin_emails
        conversations.append(
            {
                "id": f"direct-{row['peer_id']}",
                "kind": "direct",
                "peer_id": row["peer_id"],
                "peer_name": row["peer_name"],
                "peer_email": row["peer_email"],
                "peer_role": "admin" if peer_is_admin else "student",
                "sender": "You" if row["sender_id"] == user["id"] else row["peer_name"],
                "subject": "Private conversation",
                "preview": row["latest_body"][:180] or "File attachment",
                "date": row["date"],
                "created_at": row["created_at"],
                "unread": bool(row["unread_count"]),
                "unread_count": int(row["unread_count"] or 0),
                "color": "lavender" if peer_is_admin else "peach",
            }
        )

    if not user["is_admin"]:
        case_messages = load_case_messages(user["id"], "student")
        if case_messages:
            latest = case_messages[-1]
            unread_count = sum(message["unread"] for message in case_messages)
            conversations.append(
                {
                    "id": "case-history",
                    "kind": "case",
                    "peer_id": None,
                    "peer_name": "Immigration team",
                    "peer_email": None,
                    "peer_role": "team",
                    "sender": latest["sender"],
                    "subject": "Previous case conversation",
                    "preview": latest["body"][:180],
                    "date": latest["date"],
                    "created_at": latest["created_at"],
                    "unread": bool(unread_count),
                    "unread_count": unread_count,
                    "color": "lavender",
                }
            )
    conversations.sort(key=lambda item: item["created_at"] or "", reverse=True)
    return conversations


def load_private_thread(user_id, recipient_id, mark_read=True):
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            if mark_read:
                cursor.execute(
                    """
                    UPDATE orbit_private_messages
                    SET read_at = UTC_TIMESTAMP()
                    WHERE sender_id = %s AND recipient_id = %s AND read_at IS NULL
                    """,
                    (recipient_id, user_id),
                )
            cursor.execute(
                """
                SELECT m.id, m.sender_id, m.body,
                       DATE_FORMAT(m.created_at, '%%Y-%%m-%%dT%%H:%%i:%%sZ') AS created_at,
                       DATE_FORMAT(m.created_at, '%%b %%e, %%Y %%l:%%i %%p') AS date,
                       sender.full_name AS sender_name, sender.email AS sender_email,
                       attachment.id AS attachment_id,
                       attachment.filename AS attachment_filename,
                       attachment.media_type AS attachment_media_type,
                       attachment.file_size AS attachment_file_size
                FROM orbit_private_messages m
                JOIN users sender ON sender.id = m.sender_id
                LEFT JOIN orbit_private_message_attachments attachment
                    ON attachment.message_id = m.id
                WHERE (m.sender_id = %s AND m.recipient_id = %s)
                   OR (m.sender_id = %s AND m.recipient_id = %s)
                ORDER BY m.id
                """,
                (user_id, recipient_id, recipient_id, user_id),
            )
            rows = cursor.fetchall()

    admin_emails = configured_staff_emails()
    messages = []
    for row in rows:
        sender_is_admin = row["sender_email"].strip().lower() in admin_emails
        attachment = None
        if row["attachment_id"] is not None:
            attachment = {
                "id": row["attachment_id"],
                "filename": row["attachment_filename"],
                "media_type": row["attachment_media_type"],
                "file_size": row["attachment_file_size"],
            }
        messages.append(
            {
                "id": row["id"],
                "sender": row["sender_name"],
                "sender_email": row["sender_email"],
                "sender_role": "admin" if sender_is_admin else "student",
                "is_mine": row["sender_id"] == user_id,
                "body": row["body"],
                "created_at": row["created_at"],
                "date": row["date"],
                "attachment": attachment,
            }
        )
    return messages


def verify_password(password, stored_hash):
    try:
        algorithm, iterations, salt_hex, digest_hex = stored_hash.split("$")
        if algorithm != "pbkdf2_sha256":
            return False
        expected_digest = bytes.fromhex(digest_hex)
        actual_digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iterations)
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(actual_digest, expected_digest)


def hash_password(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 600_000)
    return f"pbkdf2_sha256$600000${salt.hex()}${digest.hex()}"


def decode_profile_picture(data_url):
    match = re.fullmatch(
        r"data:(image/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]*={0,2})",
        data_url if isinstance(data_url, str) else "",
    )
    if not match:
        raise ValueError("Choose a PNG, JPEG, or WebP image.")

    content_type, encoded = match.groups()
    try:
        image_data = base64.b64decode(encoded, validate=True)
    except ValueError as error:
        raise ValueError("The selected profile picture is invalid.") from error
    if not image_data or len(image_data) > 2 * 1024 * 1024:
        raise ValueError("Profile pictures must be 2 MB or smaller.")

    if image_data.startswith(b"\x89PNG\r\n\x1a\n"):
        detected_type = "image/png"
    elif image_data.startswith(b"\xff\xd8\xff"):
        detected_type = "image/jpeg"
    elif image_data.startswith(b"RIFF") and image_data[8:12] == b"WEBP":
        detected_type = "image/webp"
    else:
        raise ValueError("The selected file is not a supported image.")
    if content_type != detected_type:
        raise ValueError("The selected image type does not match the file.")
    return image_data, detected_type


def configured_staff_emails():
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            cursor.execute(
                """
                SELECT users.email
                FROM users
                LEFT JOIN orbit_immigration_officers officer
                    ON officer.user_id = users.id
                WHERE users.access_status = 'approved'
                  AND (
                    users.account_role = 'admin'
                    OR officer.user_id IS NOT NULL
                  )
                """
            )
            return {row["email"].strip().lower() for row in cursor.fetchall()}


def can_direct_message(sender, recipient):
    if sender["id"] == recipient["id"]:
        return False
    staff_emails = configured_staff_emails()
    sender_is_staff = sender["email"].strip().lower() in staff_emails
    recipient_is_staff = recipient["email"].strip().lower() in staff_emails
    return sender_is_staff or recipient_is_staff


def kenya_today():
    return datetime.now(timezone(timedelta(hours=3))).date()


def notification_channel_configured(channel):
    if channel == "email":
        host = os.environ.get("ORBIT_SMTP_HOST", "").strip()
        sender = os.environ.get("ORBIT_SMTP_FROM", "").strip()
        username = os.environ.get("ORBIT_SMTP_USERNAME", "").strip()
        password = os.environ.get("ORBIT_SMTP_PASSWORD", "")
        return bool(host and sender and (bool(username) == bool(password)))
    if channel == "sms":
        return bool(
            os.environ.get("ORBIT_AT_USERNAME", "").strip()
            and os.environ.get("ORBIT_AT_API_KEY", "").strip()
        )
    if channel == "whatsapp":
        required = (
            "ORBIT_META_GRAPH_VERSION",
            "ORBIT_META_WHATSAPP_TOKEN",
            "ORBIT_META_WHATSAPP_PHONE_NUMBER_ID",
            "ORBIT_META_WHATSAPP_TEMPLATE_NAME",
        )
        return all(os.environ.get(name, "").strip() for name in required)
    return channel == "in_app"


def assistant_reminder_channel_configured(channel):
    if channel == "whatsapp":
        required = (
            "ORBIT_META_GRAPH_VERSION",
            "ORBIT_META_WHATSAPP_TOKEN",
            "ORBIT_META_WHATSAPP_PHONE_NUMBER_ID",
            "ORBIT_META_WHATSAPP_REMINDER_TEMPLATE_NAME",
        )
        return all(os.environ.get(name, "").strip() for name in required)
    return notification_channel_configured(channel)


def send_notification_email(recipient, subject, body):
    host = os.environ["ORBIT_SMTP_HOST"].strip()
    sender = os.environ["ORBIT_SMTP_FROM"].strip()
    port = int(os.environ.get("ORBIT_SMTP_PORT", "587"))
    username = os.environ.get("ORBIT_SMTP_USERNAME", "").strip()
    password = os.environ.get("ORBIT_SMTP_PASSWORD", "")
    branding = load_portal_branding()
    display_name = branding["notification_sender_name"].strip() or branding["system_name"]
    footer_lines = [branding["notification_footer"].strip()]
    contact_details = [
        detail
        for detail in (
            branding["support_email"].strip(),
            branding["support_phone"].strip(),
            branding["support_url"].strip(),
        )
        if detail
    ]
    if contact_details:
        footer_lines.append(f"Contact {branding['support_name'].strip() or branding['system_name']}:")
        footer_lines.extend(contact_details)
    footer = "\n".join(line for line in footer_lines if line)
    if footer:
        body = f"{body.rstrip()}\n\n{footer}"

    message = EmailMessage()
    message["Subject"] = f"{branding['system_name']}: {subject}"
    message["From"] = formataddr((display_name, sender))
    message["To"] = recipient
    if branding["support_email"]:
        message["Reply-To"] = branding["support_email"]
    message.set_content(body)
    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=15, context=ssl.create_default_context()) as client:
            if username:
                client.login(username, password)
            client.send_message(message)
    else:
        with smtplib.SMTP(host, port, timeout=15) as client:
            client.starttls(context=ssl.create_default_context())
            if username:
                client.login(username, password)
            client.send_message(message)


def send_expiry_email(recipient, body):
    send_notification_email(recipient, "Kenya Student Pass expiry reminder", body)


def send_assistant_reminder_email(recipient, body):
    send_notification_email(recipient, "Reminder", body)


def send_expiry_sms(phone_number, body):
    username = os.environ["ORBIT_AT_USERNAME"].strip()
    api_key = os.environ["ORBIT_AT_API_KEY"].strip()
    values = {"username": username, "to": phone_number, "message": body}
    sender_id = os.environ.get("ORBIT_AT_SENDER_ID", "").strip()
    if sender_id:
        values["from"] = sender_id
    request = urllib.request.Request(
        "https://api.africastalking.com/version1/messaging",
        data=urlencode(values).encode("utf-8"),
        headers={
            "apiKey": api_key,
            "Accept": "application/json",
            "Content-Type": "application/x-www-form-urlencoded",
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        result = json.loads(response.read().decode("utf-8"))
    recipients = result.get("SMSMessageData", {}).get("Recipients", [])
    if not recipients or any(str(item.get("statusCode")) not in {"100", "101", "102"} for item in recipients):
        raise RuntimeError("Africa's Talking did not accept the SMS")


def send_expiry_whatsapp(phone_number, expiry_date, body):
    version = os.environ["ORBIT_META_GRAPH_VERSION"].strip()
    phone_number_id = os.environ["ORBIT_META_WHATSAPP_PHONE_NUMBER_ID"].strip()
    template_name = os.environ["ORBIT_META_WHATSAPP_TEMPLATE_NAME"].strip()
    language = os.environ.get("ORBIT_META_WHATSAPP_TEMPLATE_LANGUAGE", "en_US").strip()
    token = os.environ["ORBIT_META_WHATSAPP_TOKEN"].strip()
    payload = {
        "messaging_product": "whatsapp",
        "to": phone_number.lstrip("+"),
        "type": "template",
        "template": {
            "name": template_name,
            "language": {"code": language},
            "components": [
                {
                    "type": "body",
                    "parameters": [
                        {"type": "text", "text": expiry_date.strftime("%d %B %Y")},
                        {"type": "text", "text": body},
                    ],
                }
            ],
        },
    }
    request = urllib.request.Request(
        f"https://graph.facebook.com/{version}/{phone_number_id}/messages",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        result = json.loads(response.read().decode("utf-8"))
    if not result.get("messages"):
        raise RuntimeError("Meta WhatsApp did not accept the template message")


def send_assistant_reminder_whatsapp(phone_number, body):
    version = os.environ["ORBIT_META_GRAPH_VERSION"].strip()
    phone_number_id = os.environ["ORBIT_META_WHATSAPP_PHONE_NUMBER_ID"].strip()
    template_name = os.environ["ORBIT_META_WHATSAPP_REMINDER_TEMPLATE_NAME"].strip()
    language = os.environ.get("ORBIT_META_WHATSAPP_REMINDER_TEMPLATE_LANGUAGE", "en_US").strip()
    token = os.environ["ORBIT_META_WHATSAPP_TOKEN"].strip()
    payload = {
        "messaging_product": "whatsapp",
        "to": phone_number.lstrip("+"),
        "type": "template",
        "template": {
            "name": template_name,
            "language": {"code": language},
            "components": [
                {
                    "type": "body",
                    "parameters": [{"type": "text", "text": body}],
                }
            ],
        },
    }
    request = urllib.request.Request(
        f"https://graph.facebook.com/{version}/{phone_number_id}/messages",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        result = json.loads(response.read().decode("utf-8"))
    if not result.get("messages"):
        raise RuntimeError("Meta WhatsApp did not accept the reminder template")


def expiry_reminder_body(expiry_date, remaining_days):
    formatted_date = expiry_date.strftime("%d %B %Y")
    if remaining_days < 0:
        return (
            f"Your Kenya Student Pass expired on {formatted_date}. "
            "Please contact the immigration office or visit the office promptly "
            "to confirm renewal steps."
        )
    if remaining_days == 0:
        return (
            f"Your Kenya Student Pass expires today ({formatted_date}). "
            "Please contact the immigration office to confirm renewal steps."
        )
    return (
        f"Your Kenya Student Pass expires on {formatted_date} "
        f"({remaining_days} days remaining). Please prepare for renewal and "
        "contact the immigration office if you need assistance."
    )


def load_assistant_reminders(user_id):
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            cursor.execute(
                """
                SELECT u.full_name, u.university,
                       c.status AS case_status,
                       p.visa_expiry_date,
                       (SELECT COUNT(*) FROM orbit_documents d
                        WHERE d.user_id = u.id) AS document_count,
                       r.status AS document_review_status,
                       i.user_id AS payment_instructions_user_id,
                       receipt.user_id AS payment_receipt_user_id,
                       (receipt.uploaded_at < i.updated_at)
                           AS payment_receipt_needs_reupload
                FROM users u
                LEFT JOIN orbit_visa_cases c ON c.user_id = u.id
                LEFT JOIN orbit_student_visa_profiles p ON p.user_id = u.id
                LEFT JOIN orbit_document_reviews r ON r.user_id = u.id
                LEFT JOIN orbit_visa_payment_instructions i ON i.user_id = u.id
                LEFT JOIN orbit_visa_payment_receipts receipt ON receipt.user_id = u.id
                WHERE u.id = %s
                """,
                (user_id,),
            )
            account = cursor.fetchone()

    if not account:
        return []

    today = kenya_today()
    name_parts = (account["full_name"] or "").strip().split()
    first_name = name_parts[0] if name_parts else "there"
    university = (account["university"] or "").strip() or "your university"
    reminders = []
    if not account["visa_expiry_date"]:
        reminders.append(
            {
                "key": "incomplete_visa_profile",
                "title": "Complete your visa profile",
                "body": (
                    f"Hi {first_name}, add your current pass type and expiry date "
                    "so Orbit can keep your visa tracker and reminders up to date."
                ),
                "section": "visa",
            }
        )

    if not account["document_count"]:
        reminders.append(
            {
                "key": "documents_missing",
                "title": "Upload your required documents",
                "body": (
                    f"Your {university} application has no documents uploaded yet. "
                    "Review the checklist and upload the documents requested by your institution."
                ),
                "section": "documents",
            }
        )
    elif account["document_review_status"] == "action_required":
        reminders.append(
            {
                "key": "documents_action_required",
                "title": "Documents need your attention",
                "body": (
                    "The immigration team requested additional or replacement documents. "
                    "Review the feedback and upload the requested files."
                ),
                "section": "documents",
            }
        )

    if account["case_status"] == "action_required":
        reminders.append(
            {
                "key": "application_action_required",
                "title": "Your application needs attention",
                "body": "Open your visa tracker to review the latest application update.",
                "section": "visa",
            }
        )

    expiry_date = account["visa_expiry_date"]
    if expiry_date and expiry_date <= today + timedelta(days=60):
        remaining_days = (expiry_date - today).days
        if remaining_days < 0:
            expiry_message = (
                f"Your pass expired on {expiry_date.strftime('%d %B %Y')}. "
                "Contact the immigration team to confirm your next steps."
            )
        elif remaining_days == 0:
            expiry_message = "Your pass expires today. Contact the immigration team to confirm your next steps."
        else:
            expiry_message = (
                f"Your pass expires on {expiry_date.strftime('%d %B %Y')} "
                f"({remaining_days} days from today). Plan your renewal and ask your "
                "immigration team if you need help."
            )
        reminders.append(
            {
                "key": "visa_expiry_approaching",
                "title": "Your pass expiry is approaching",
                "body": expiry_message,
                "section": "visa",
            }
        )

    payment_needs_action = (
        account["case_status"] == "approved"
        and account["payment_instructions_user_id"] is not None
        and (
            account["payment_receipt_user_id"] is None
            or account["payment_receipt_needs_reupload"]
        )
    )
    if payment_needs_action:
        reminders.append(
            {
                "key": "payment_action_pending",
                "title": "Payment receipt needed",
                "body": (
                    "Payment instructions are available, but a receipt is missing "
                    "or needs to be replaced. Review the instructions and upload the current receipt."
                ),
                "section": "visa",
            }
        )
    return reminders


def assistant_reminder_message(first_name, university, reminders):
    reminder_lines = "\n".join(
        f"- {reminder['title']}: {reminder['body']}" for reminder in reminders
    )
    return (
        f"Hi {first_name}, here are your current Orbit reminders for "
        f"{university or 'your university'}:\n\n{reminder_lines}\n\n"
        "Sign in to Orbit to review the next steps."
    )


def assistant_reminders_for_channel(reminders, channel, visa_notification_preferences):
    if visa_notification_preferences.get(channel):
        return [
            reminder
            for reminder in reminders
            if reminder["key"] != "visa_expiry_approaching"
        ]
    return reminders


def queue_due_visa_notifications():
    today = kenya_today()
    latest_date = today + timedelta(days=60)
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            cursor.execute(
                """
                SELECT p.user_id, p.visa_expiry_date, p.phone_number,
                       p.notify_email, p.notify_sms, p.notify_whatsapp
                FROM orbit_student_visa_profiles AS p
                JOIN users AS u ON u.id = p.user_id
                WHERE p.visa_expiry_date <= %s
                """,
                (latest_date,),
            )
            profiles = cursor.fetchall()
            for profile in profiles:
                expiry_date = profile["visa_expiry_date"]
                remaining_days = (expiry_date - today).days
                if remaining_days < 0:
                    days_before = 0
                elif remaining_days <= 7:
                    days_before = 7
                elif remaining_days <= 30:
                    days_before = 30
                elif remaining_days <= 60:
                    days_before = 60
                else:
                    continue
                body = expiry_reminder_body(expiry_date, remaining_days)
                channels = ["in_app"]
                if profile["notify_email"]:
                    channels.append("email")
                if profile["notify_sms"]:
                    channels.append("sms")
                if profile["notify_whatsapp"]:
                    channels.append("whatsapp")
                for channel in channels:
                    status = "sent" if channel == "in_app" else "pending"
                    cursor.execute(
                        """
                        INSERT IGNORE INTO orbit_visa_notifications
                            (user_id, visa_expiry_date, days_before, channel, body,
                             status, sent_at, next_attempt_at)
                        VALUES (%s, %s, %s, %s, %s, %s,
                                IF(%s = 'in_app', UTC_TIMESTAMP(), NULL),
                                IF(%s = 'in_app', NULL, UTC_TIMESTAMP()))
                        """,
                        (
                            profile["user_id"],
                            expiry_date,
                            days_before,
                            channel,
                            body,
                            status,
                            channel,
                            channel,
                        ),
                    )


def dispatch_pending_visa_notifications():
    available_channels = [
        channel
        for channel in ("email", "sms", "whatsapp")
        if notification_channel_configured(channel)
    ]
    if not available_channels:
        return
    today = kenya_today()
    placeholders = ", ".join(["%s"] * len(available_channels))
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            cursor.execute(
                f"""
                SELECT n.id, n.user_id, n.visa_expiry_date, n.days_before,
                       n.channel, n.body, n.attempt_count,
                       u.email, p.phone_number
                FROM orbit_visa_notifications AS n
                JOIN users AS u ON u.id = n.user_id
                JOIN orbit_student_visa_profiles AS p ON p.user_id = n.user_id
                WHERE n.status = 'pending'
                  AND n.next_attempt_at <= UTC_TIMESTAMP()
                  AND n.channel IN ({placeholders})
                  AND n.visa_expiry_date = p.visa_expiry_date
                  AND (
                      (n.days_before = 0 AND p.visa_expiry_date < %s)
                      OR (
                          n.days_before = 60
                          AND DATEDIFF(p.visa_expiry_date, %s) BETWEEN 31 AND 60
                      )
                      OR (
                          n.days_before = 30
                          AND DATEDIFF(p.visa_expiry_date, %s) BETWEEN 8 AND 30
                      )
                      OR (
                          n.days_before = 7
                          AND DATEDIFF(p.visa_expiry_date, %s) BETWEEN 0 AND 7
                      )
                  )
                ORDER BY n.id
                LIMIT 50
                """,
                (*available_channels, today, today, today, today),
            )
            pending = cursor.fetchall()
    for notification in pending:
        try:
            if notification["channel"] == "email":
                send_expiry_email(notification["email"], notification["body"])
            elif notification["channel"] == "sms":
                send_expiry_sms(notification["phone_number"], notification["body"])
            else:
                send_expiry_whatsapp(
                    notification["phone_number"],
                    notification["visa_expiry_date"],
                    notification["body"],
                )
        except (
            OSError,
            smtplib.SMTPException,
            urllib.error.URLError,
            json.JSONDecodeError,
            RuntimeError,
            ValueError,
        ) as error:
            attempts = notification["attempt_count"] + 1
            status = "failed" if attempts >= 5 else "pending"
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE orbit_visa_notifications
                        SET status = %s, attempt_count = %s, last_error = %s,
                            next_attempt_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 HOUR)
                        WHERE id = %s AND status = 'pending'
                        """,
                        (status, attempts, str(error)[:1000], notification["id"]),
                    )
            print(
                f"[Orbit notifications] Delivery failed for notification "
                f"{notification['id']} ({notification['channel']}), attempt {attempts}: {error}"
            )
        else:
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE orbit_visa_notifications
                        SET status = 'sent', sent_at = UTC_TIMESTAMP(),
                            last_error = NULL
                        WHERE id = %s AND status = 'pending'
                        """,
                        (notification["id"],),
                    )


def queue_daily_assistant_reminders():
    today = kenya_today()
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            cursor.execute(
                """
                UPDATE orbit_assistant_reminder_deliveries
                SET status = 'cancelled'
                WHERE status = 'pending' AND reminder_date < %s
                """,
                (today,),
            )
            cursor.execute(
                """
                SELECT u.id, u.full_name, u.university, p.notify_email,
                       p.notify_sms, p.notify_whatsapp, p.phone_number,
                       v.notify_email AS visa_notify_email,
                       v.notify_sms AS visa_notify_sms,
                       v.notify_whatsapp AS visa_notify_whatsapp
                FROM orbit_assistant_reminder_preferences p
                JOIN users u ON u.id = p.user_id
                LEFT JOIN orbit_student_visa_profiles v ON v.user_id = u.id
                WHERE p.enabled = 1 AND u.access_status = 'approved'
                  AND u.account_role = 'student'
                  AND (
                      p.notify_email = 1 OR p.notify_sms = 1
                      OR p.notify_whatsapp = 1
                  )
                """
            )
            opted_in_users = cursor.fetchall()

    for user in opted_in_users:
        reminders = load_assistant_reminders(user["id"])
        if not reminders:
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE orbit_assistant_reminder_deliveries
                        SET status = 'cancelled'
                        WHERE user_id = %s AND reminder_date = %s
                          AND status = 'pending'
                        """,
                        (user["id"], today),
                    )
            continue

        first_name_parts = (user["full_name"] or "").strip().split()
        first_name = first_name_parts[0] if first_name_parts else "there"
        channels = []
        if user["notify_email"]:
            channels.append("email")
        if user["notify_sms"] and user["phone_number"]:
            channels.append("sms")
        if user["notify_whatsapp"] and user["phone_number"]:
            channels.append("whatsapp")
        if not channels:
            continue

        with connect_auth_db() as db:
            with db.cursor() as cursor:
                for channel in channels:
                    channel_reminders = assistant_reminders_for_channel(
                        reminders,
                        channel,
                        {
                            "email": user["visa_notify_email"],
                            "sms": user["visa_notify_sms"],
                            "whatsapp": user["visa_notify_whatsapp"],
                        },
                    )
                    if not channel_reminders:
                        continue
                    body = assistant_reminder_message(
                        first_name, user["university"], channel_reminders
                    )
                    cursor.execute(
                        """
                        INSERT IGNORE INTO orbit_assistant_reminder_deliveries
                            (user_id, reminder_date, channel, body, status, next_attempt_at)
                        VALUES (%s, %s, %s, %s, 'pending', UTC_TIMESTAMP())
                        """,
                        (user["id"], today, channel, body),
                    )


def dispatch_pending_assistant_reminders():
    available_channels = [
        channel
        for channel in ("email", "sms", "whatsapp")
        if assistant_reminder_channel_configured(channel)
    ]
    if not available_channels:
        return
    today = kenya_today()
    placeholders = ", ".join(["%s"] * len(available_channels))
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            cursor.execute(
                f"""
                SELECT n.id, n.user_id, n.channel, n.attempt_count,
                       u.full_name, u.university, u.email, p.phone_number,
                       v.notify_email AS visa_notify_email,
                       v.notify_sms AS visa_notify_sms,
                       v.notify_whatsapp AS visa_notify_whatsapp
                FROM orbit_assistant_reminder_deliveries n
                JOIN users u ON u.id = n.user_id
                JOIN orbit_assistant_reminder_preferences p ON p.user_id = n.user_id
                LEFT JOIN orbit_student_visa_profiles v ON v.user_id = u.id
                WHERE n.status = 'pending'
                  AND n.reminder_date = %s
                  AND n.next_attempt_at <= UTC_TIMESTAMP()
                  AND n.channel IN ({placeholders})
                  AND p.enabled = 1
                  AND u.access_status = 'approved'
                  AND u.account_role = 'student'
                  AND (
                      (n.channel = 'email' AND p.notify_email = 1)
                      OR (n.channel = 'sms' AND p.notify_sms = 1)
                      OR (n.channel = 'whatsapp' AND p.notify_whatsapp = 1)
                  )
                ORDER BY n.id
                LIMIT 50
                """,
                (today, *available_channels),
            )
            pending = cursor.fetchall()

    for notification in pending:
        reminders = load_assistant_reminders(notification["user_id"])
        reminders = assistant_reminders_for_channel(
            reminders,
            notification["channel"],
            {
                "email": notification["visa_notify_email"],
                "sms": notification["visa_notify_sms"],
                "whatsapp": notification["visa_notify_whatsapp"],
            },
        )
        if not reminders:
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE orbit_assistant_reminder_deliveries
                        SET status = 'cancelled'
                        WHERE id = %s AND status = 'pending'
                        """,
                        (notification["id"],),
                    )
            continue

        first_name_parts = (notification["full_name"] or "").strip().split()
        first_name = first_name_parts[0] if first_name_parts else "there"
        body = assistant_reminder_message(first_name, notification["university"], reminders)
        try:
            if notification["channel"] == "email":
                send_assistant_reminder_email(notification["email"], body)
            elif notification["channel"] == "sms":
                send_expiry_sms(notification["phone_number"], body)
            else:
                send_assistant_reminder_whatsapp(notification["phone_number"], body)
        except (
            OSError,
            smtplib.SMTPException,
            urllib.error.URLError,
            json.JSONDecodeError,
            RuntimeError,
            ValueError,
        ) as error:
            attempts = notification["attempt_count"] + 1
            status = "failed" if attempts >= 5 else "pending"
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE orbit_assistant_reminder_deliveries
                        SET status = %s, attempt_count = %s, last_error = %s,
                            next_attempt_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 HOUR)
                        WHERE id = %s AND status = 'pending'
                        """,
                        (status, attempts, str(error)[:1000], notification["id"]),
                    )
            print(
                f"[Orbit assistant reminders] Delivery failed for notification "
                f"{notification['id']} ({notification['channel']}), attempt {attempts}: {error}"
            )
        else:
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE orbit_assistant_reminder_deliveries
                        SET status = 'sent', sent_at = UTC_TIMESTAMP(), last_error = NULL
                        WHERE id = %s AND status = 'pending'
                        """,
                        (notification["id"],),
                    )


def visa_notification_worker():
    while True:
        try:
            queue_due_visa_notifications()
            dispatch_pending_visa_notifications()
            queue_daily_assistant_reminders()
            dispatch_pending_assistant_reminders()
        except (pymysql.MySQLError, OSError) as error:
            print(f"[Orbit notifications] Scheduler failed: {error}")
        time.sleep(300)


class UploadValidationError(ValueError):
    pass


def parse_document_uploads(content_type, body):
    if not content_type.lower().startswith("multipart/form-data;"):
        raise UploadValidationError("Upload must use a multipart form.")

    try:
        headers = (
            f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n"
        ).encode("ascii")
    except UnicodeEncodeError as error:
        raise UploadValidationError("Invalid upload content type.") from error

    message = BytesParser(policy=policy.default).parsebytes(headers + body)
    if not message.is_multipart():
        raise UploadValidationError("Invalid multipart upload.")

    category = None
    files = []
    photo_requirements_confirmed = False
    photo_confirmation_seen = False
    for part in message.iter_parts():
        if part.get_content_disposition() != "form-data":
            continue
        field_name = part.get_param("name", header="content-disposition")
        if field_name == "category":
            if category is not None:
                raise UploadValidationError("Choose one document type per upload.")
            try:
                payload = part.get_payload(decode=True) or b""
                category = payload.decode("utf-8").strip()
            except UnicodeDecodeError as error:
                raise UploadValidationError("Invalid document type.") from error
            continue
        if field_name == "photo_requirements_confirmed":
            if photo_confirmation_seen:
                raise UploadValidationError("Confirm the photo requirements declaration once.")
            photo_confirmation_seen = True
            try:
                payload = part.get_payload(decode=True) or b""
                confirmation = payload.decode("utf-8").strip()
            except UnicodeDecodeError as error:
                raise UploadValidationError("Invalid photo requirements declaration.") from error
            if confirmation not in {"true", "false"}:
                raise UploadValidationError("Invalid photo requirements declaration.")
            photo_requirements_confirmed = confirmation == "true"
            continue
        if field_name != "files":
            continue

        if not part.get_filename():
            continue
        files.append(parse_uploaded_file(part))
        if len(files) > MAX_UPLOAD_COUNT:
            raise UploadValidationError("Upload up to 5 files at a time.")

    if category not in DOCUMENT_CATEGORIES:
        raise UploadValidationError("Choose a valid immigration document type.")
    if not files:
        raise UploadValidationError("Choose at least one file to upload.")
    if category == PASSPORT_PHOTO_CATEGORY:
        if not photo_requirements_confirmed:
            raise UploadValidationError(
                "Confirm the photo requirements declaration before uploading."
            )
        if any(
            uploaded_file["media_type"] != "image/jpeg"
            or uploaded_file["file_size"] > MAX_PASSPORT_PHOTO_BYTES
            for uploaded_file in files
        ):
            raise UploadValidationError(
                "Passport photos must be JPEG files no larger than 293 KB each."
            )
    return category, files


def parse_uploaded_file(part):
    original_filename = part.get_filename()
    filename = original_filename.replace("\\", "/").rsplit("/", 1)[-1].strip()
    filename = "".join(char for char in filename if char.isprintable())[:255]
    if not filename:
        raise UploadValidationError("Each uploaded file needs a valid filename.")
    payload = part.get_payload(decode=True) or b""
    if len(payload) > MAX_UPLOAD_BYTES:
        raise UploadValidationError("Each file must be 8 MB or smaller.")
    if not payload:
        raise UploadValidationError(f"{filename} is empty.")

    extension = Path(filename).suffix.lower()
    if extension == ".pdf" and payload.startswith(b"%PDF-"):
        media_type = "application/pdf"
    elif extension == ".png" and payload.startswith(b"\x89PNG\r\n\x1a\n"):
        media_type = "image/png"
    elif extension in {".jpg", ".jpeg"} and payload.startswith(b"\xff\xd8\xff"):
        media_type = "image/jpeg"
    else:
        raise UploadValidationError(
            f"{filename} must be a valid PDF, PNG, or JPEG file."
        )
    return {
        "filename": filename,
        "media_type": media_type,
        "file_size": len(payload),
        "file_data": payload,
    }


def parse_private_message_upload(content_type, body):
    if not content_type.lower().startswith("multipart/form-data;"):
        raise UploadValidationError("Message must use a multipart form.")
    try:
        headers = f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("ascii")
    except UnicodeEncodeError as error:
        raise UploadValidationError("Invalid message content type.") from error
    message = BytesParser(policy=policy.default).parsebytes(headers + body)
    if not message.is_multipart():
        raise UploadValidationError("Invalid message upload.")

    fields = {}
    uploaded_file = None
    for part in message.iter_parts():
        if part.get_content_disposition() != "form-data":
            continue
        field_name = part.get_param("name", header="content-disposition")
        if field_name == "attachment":
            if uploaded_file is not None:
                raise UploadValidationError("Attach one file per message.")
            if part.get_filename():
                uploaded_file = parse_uploaded_file(part)
            continue
        if field_name not in {"recipient_email", "body"}:
            raise UploadValidationError("Invalid message field.")
        if field_name in fields:
            raise UploadValidationError("Enter each message detail once.")
        try:
            fields[field_name] = (part.get_payload(decode=True) or b"").decode("utf-8")
        except UnicodeDecodeError as error:
            raise UploadValidationError("Message details must be valid text.") from error

    recipient_email = fields.get("recipient_email", "").strip().lower()
    body_text = fields.get("body", "").strip()
    if not recipient_email or len(recipient_email) > 150 or not re.fullmatch(
        r"[^@\s]+@[^@\s]+\.[^@\s]+", recipient_email
    ):
        raise UploadValidationError("Enter the recipient's valid account email.")
    if len(body_text) > 4000:
        raise UploadValidationError("Message text must be 4,000 characters or fewer.")
    if not body_text and not uploaded_file:
        raise UploadValidationError("Write a message or attach a file.")
    return recipient_email, body_text, uploaded_file


def parse_payment_upload(content_type, body, require_guidance):
    if not content_type.lower().startswith("multipart/form-data;"):
        raise UploadValidationError("Upload must use a multipart form.")
    try:
        headers = f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("ascii")
    except UnicodeEncodeError as error:
        raise UploadValidationError("Invalid upload content type.") from error
    message = BytesParser(policy=policy.default).parsebytes(headers + body)
    if not message.is_multipart():
        raise UploadValidationError("Invalid multipart upload.")

    guidance = None
    uploaded_file = None
    for part in message.iter_parts():
        if part.get_content_disposition() != "form-data":
            continue
        field_name = part.get_param("name", header="content-disposition")
        if field_name == "guidance":
            if guidance is not None:
                raise UploadValidationError("Enter payment guidance once.")
            try:
                payload = part.get_payload(decode=True) or b""
                guidance = payload.decode("utf-8").strip()
            except UnicodeDecodeError as error:
                raise UploadValidationError("Payment guidance must be valid text.") from error
        elif field_name == "file":
            if uploaded_file is not None:
                raise UploadValidationError("Upload one file at a time.")
            if part.get_filename():
                uploaded_file = parse_uploaded_file(part)

    if require_guidance and not guidance:
        raise UploadValidationError("Enter the payment guidance for the student.")
    if guidance and len(guidance) > 4000:
        raise UploadValidationError("Payment guidance must be 4,000 characters or fewer.")
    if uploaded_file is None:
        raise UploadValidationError("Choose a payment instructions file or receipt.")
    return guidance, uploaded_file


def load_student_payment(user_id):
    with connect_auth_db() as db:
        with db.cursor() as cursor:
            cursor.execute(
                """
                SELECT c.status,
                       i.guidance,
                       i.filename AS instructions_filename,
                       i.media_type AS instructions_media_type,
                       i.file_size AS instructions_file_size,
                       DATE_FORMAT(i.updated_at, '%%Y-%%m-%%dT%%H:%%i:%%sZ')
                           AS instructions_updated_at,
                       r.filename AS receipt_filename,
                       r.media_type AS receipt_media_type,
                       r.file_size AS receipt_file_size,
                       DATE_FORMAT(r.uploaded_at, '%%Y-%%m-%%dT%%H:%%i:%%sZ')
                           AS receipt_uploaded_at,
                       (r.uploaded_at < i.updated_at) AS receipt_needs_reupload
                FROM users u
                LEFT JOIN orbit_visa_cases c ON c.user_id = u.id
                LEFT JOIN orbit_visa_payment_instructions i ON i.user_id = u.id
                LEFT JOIN orbit_visa_payment_receipts r ON r.user_id = u.id
                WHERE u.id = %s
                """,
                (user_id,),
            )
            row = cursor.fetchone()

    approved = bool(row and row["status"] == "approved")
    if not approved:
        return {
            "approved": False,
            "instructions": None,
            "receipt": None,
            "receipt_needs_reupload": False,
        }

    instructions = None
    if row["instructions_filename"]:
        instructions = {
            "guidance": row["guidance"],
            "filename": row["instructions_filename"],
            "media_type": row["instructions_media_type"],
            "file_size": row["instructions_file_size"],
            "updated_at": row["instructions_updated_at"],
        }
    receipt = None
    if row["receipt_filename"]:
        receipt = {
            "filename": row["receipt_filename"],
            "media_type": row["receipt_media_type"],
            "file_size": row["receipt_file_size"],
            "uploaded_at": row["receipt_uploaded_at"],
        }
    return {
        "approved": True,
        "instructions": instructions,
        "receipt": receipt,
        "receipt_needs_reupload": bool(row["receipt_needs_reupload"]),
    }


class OrbitAPIHandler(BaseHTTPRequestHandler):
    def send_json(self, status, payload, headers=None):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(data)

    def session_user(self):
        cookies = SimpleCookie(self.headers.get("Cookie", ""))
        session_cookie = cookies.get("orbit_session")
        if not session_cookie:
            return None

        token_hash = hashlib.sha256(session_cookie.value.encode("utf-8")).hexdigest()
        with connect_auth_db() as db:
            with db.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT users.id, users.full_name, users.email,
                           users.university, users.program,
                           DATE_FORMAT(users.program_start_date,
                                       '%%Y-%%m-%%d') AS program_start_date,
                           users.academic_term,
                           (SELECT setting_value FROM orbit_settings
                            WHERE setting_key = 'university_name') AS university_name,
                           CASE
                               WHEN users.account_role = 'admin' THEN 'admin'
                               WHEN officer.user_id IS NOT NULL THEN 'officer'
                               ELSE users.account_role
                           END AS role,
                           users.access_status,
                           (profile.profile_image_type IS NOT NULL) AS has_profile_image,
                           DATE_FORMAT(profile.profile_image_updated_at,
                                       '%%Y-%%m-%%dT%%H:%%i:%%sZ') AS profile_image_version
                    FROM orbit_sessions
                    JOIN users ON users.id = orbit_sessions.user_id
                    LEFT JOIN orbit_user_profiles AS profile
                        ON profile.user_id = users.id
                    LEFT JOIN orbit_immigration_officers officer
                        ON officer.user_id = users.id
                    WHERE orbit_sessions.token_hash = %s
                      AND orbit_sessions.expires_at > UTC_TIMESTAMP()
                      AND users.access_status = 'approved'
                      AND (
                        users.account_role <> 'officer'
                        OR officer.user_id IS NOT NULL
                      )
                    """,
                    (token_hash,),
                )
                row = cursor.fetchone()
                if row:
                    row["name"] = row.pop("full_name")
                    row["has_profile_image"] = bool(row["has_profile_image"])
                    row["is_admin"] = row["role"] in {"admin", "officer"}
                    row["is_system_admin"] = row["role"] == "admin"
                return row

    def admin_user(self):
        user = self.session_user()
        if not user:
            self.send_json(401, {"error": "Sign in with an approved officer account"})
            return None
        if not user["is_admin"]:
            self.send_json(403, {"error": "Officer access is required for this action"})
            return None
        return user

    def system_admin_user(self):
        user = self.session_user()
        if not user:
            self.send_json(401, {"error": "Sign in to access user administration"})
            return None
        if not user["is_system_admin"]:
            self.send_json(403, {"error": "Admin access is required for this action"})
            return None
        return user

    def session_cookie(self, token, max_age):
        secure = "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""
        return (
            f"orbit_session={token}; HttpOnly; SameSite=Lax; Path=/; "
            f"Max-Age={max_age}{secure}"
        )

    def do_OPTIONS(self):
        self.send_json(204, {})

    def do_GET(self):
        path = urlparse(self.path).path
        branding_asset_match = re.fullmatch(r"/api/branding/assets/(logo|favicon)", path)
        if branding_asset_match:
            asset_key = branding_asset_match.group(1)
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT media_type, file_data
                        FROM orbit_branding_assets
                        WHERE asset_key = %s
                        """,
                        (asset_key,),
                    )
                    asset = cursor.fetchone()
            if not asset:
                self.send_json(404, {"error": "Branding image not found"})
                return
            data = asset["file_data"]
            query = parse_qs(urlparse(self.path).query)
            cache_control = (
                "public, max-age=31536000, immutable"
                if query.get("v")
                else "no-cache"
            )
            self.send_response(200)
            self.send_header("Content-Type", asset["media_type"])
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", cache_control)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(data)
            return
        if path == "/api/profile/avatar":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to view your profile picture"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT profile_image_data, profile_image_type
                        FROM orbit_user_profiles
                        WHERE user_id = %s AND profile_image_data IS NOT NULL
                        """,
                        (user["id"],),
                    )
                    image = cursor.fetchone()
            if not image:
                self.send_json(404, {"error": "No profile picture has been set"})
                return
            data = image["profile_image_data"]
            self.send_response(200)
            self.send_header("Content-Type", image["profile_image_type"])
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "private, no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(data)
            return
        if path == "/api/session":
            self.send_json(
                200,
                {
                    "user": self.session_user(),
                    "branding": load_portal_branding(),
                },
            )
            return
        if path == "/api/student/payment":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to view payment details"})
                return
            if user["is_admin"]:
                self.send_json(403, {"error": "Payment details are available to student accounts"})
                return
            self.send_json(200, {"payment": load_student_payment(user["id"])})
            return
        if path == "/api/student/payment-instructions/download":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to download payment instructions"})
                return
            if user["is_admin"]:
                self.send_json(403, {"error": "Payment instructions are for students"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT i.filename, i.media_type, i.file_data
                        FROM orbit_visa_payment_instructions i
                        JOIN orbit_visa_cases c ON c.user_id = i.user_id
                        WHERE i.user_id = %s AND c.status = 'approved'
                        """,
                        (user["id"],),
                    )
                    document = cursor.fetchone()
            if not document:
                self.send_json(404, {"error": "Approved payment instructions are not available"})
                return
            data = document["file_data"]
            self.send_response(200)
            self.send_header("Content-Type", document["media_type"])
            self.send_header("Content-Length", str(len(data)))
            self.send_header(
                "Content-Disposition",
                f"attachment; filename*=UTF-8''{quote(document['filename'], safe='')}",
            )
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "private, no-store")
            self.end_headers()
            self.wfile.write(data)
            return
        payment_receipt_match = re.fullmatch(
            r"/api/admin/cases/(\d+)/payment-receipt/download", path
        )
        if payment_receipt_match:
            admin = self.admin_user()
            if not admin:
                return
            user_id = int(payment_receipt_match.group(1))
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT r.filename, r.media_type, r.file_data, u.email
                        FROM orbit_visa_payment_receipts r
                        JOIN users u ON u.id = r.user_id
                        WHERE r.user_id = %s
                        """,
                        (user_id,),
                    )
                    document = cursor.fetchone()
            if (
                not document
                or document["email"].strip().lower() in configured_staff_emails()
            ):
                self.send_json(404, {"error": "Payment receipt not found"})
                return
            data = document["file_data"]
            self.send_response(200)
            self.send_header("Content-Type", document["media_type"])
            self.send_header("Content-Length", str(len(data)))
            self.send_header(
                "Content-Disposition",
                f"attachment; filename*=UTF-8''{quote(document['filename'], safe='')}",
            )
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "private, no-store")
            self.end_headers()
            self.wfile.write(data)
            return
        if path == "/api/visa-case":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to access your visa case"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT status, application_type, application_type_other,
                               application_reference, status_note,
                               DATE_FORMAT(updated_at, '%%Y-%%m-%%dT%%H:%%i:%%sZ') AS updated_at
                        FROM orbit_visa_cases WHERE user_id = %s
                        """,
                        (user["id"],),
                    )
                    visa_case = cursor.fetchone()
            if not visa_case:
                visa_case = {
                    "status": "documents_pending",
                    "application_type": None,
                    "application_type_other": None,
                    "application_reference": None,
                    "status_note": None,
                    "updated_at": None,
                }
            self.send_json(200, {"case": visa_case})
            return
        if path == "/api/student/visa-profile":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to access visa expiry settings"})
                return
            if user["is_admin"]:
                self.send_json(403, {"error": "Visa expiry settings are for student accounts"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT visa_expiry_date, immigration_status_type,
                               immigration_status_other, phone_number,
                               notify_email, notify_sms, notify_whatsapp
                        FROM orbit_student_visa_profiles
                        WHERE user_id = %s
                        """,
                        (user["id"],),
                    )
                    row = cursor.fetchone()
            profile = None
            if row:
                profile = {
                    "visa_expiry_date": row["visa_expiry_date"].isoformat(),
                    "immigration_status_type": row["immigration_status_type"],
                    "immigration_status_other": row["immigration_status_other"] or "",
                    "visa_status": (
                        "expired"
                        if row["visa_expiry_date"] < kenya_today()
                        else "active"
                    ),
                    "phone_number": row["phone_number"] or "",
                    "notify_email": bool(row["notify_email"]),
                    "notify_sms": bool(row["notify_sms"]),
                    "notify_whatsapp": bool(row["notify_whatsapp"]),
                }
            self.send_json(
                200,
                {
                    "profile": profile,
                    "available_channels": {
                        channel: notification_channel_configured(channel)
                        for channel in ("email", "sms", "whatsapp")
                    },
                },
            )
            return
        if path == "/api/student/visa-notifications":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to access visa notifications"})
                return
            if user["is_admin"]:
                self.send_json(403, {"error": "Visa notifications are for student accounts"})
                return
            queue_due_visa_notifications()
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT id, body,
                               DATE_FORMAT(created_at, '%%Y-%%m-%%dT%%H:%%i:%%sZ')
                                   AS created_at,
                               read_at
                        FROM orbit_visa_notifications
                        WHERE user_id = %s AND channel = 'in_app'
                        ORDER BY created_at DESC, id DESC
                        LIMIT 25
                        """,
                        (user["id"],),
                    )
                    rows = cursor.fetchall()
            self.send_json(
                200,
                {
                    "notifications": [
                        {
                            "id": row["id"],
                            "body": row["body"],
                            "created_at": row["created_at"],
                            "unread": row["read_at"] is None,
                        }
                        for row in rows
                    ]
                },
            )
            return
        if path == "/api/student/assistant-reminders":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to view your Orbit reminders"})
                return
            if user["is_admin"]:
                self.send_json(403, {"error": "Orbit reminders are for student accounts"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT enabled, notify_email, notify_sms, notify_whatsapp,
                               phone_number
                        FROM orbit_assistant_reminder_preferences
                        WHERE user_id = %s
                        """,
                        (user["id"],),
                    )
                    row = cursor.fetchone()
            preferences = {
                "enabled": bool(row and row["enabled"]),
                "notify_email": bool(row and row["notify_email"]),
                "notify_sms": bool(row and row["notify_sms"]),
                "notify_whatsapp": bool(row and row["notify_whatsapp"]),
                "phone_number": row["phone_number"] if row else "",
            }
            self.send_json(
                200,
                {
                    "reminders": load_assistant_reminders(user["id"]),
                    "preferences": preferences,
                    "available_channels": {
                        channel: assistant_reminder_channel_configured(channel)
                        for channel in ("email", "sms", "whatsapp")
                    },
                },
            )
            return
        if path == "/api/admin/reports/document-submissions":
            if not self.admin_user():
                return
            query = parse_qs(urlparse(self.path).query)
            date_from = query.get("from", [""])[0]
            date_to = query.get("to", [""])[0]
            try:
                start_date = datetime.strptime(date_from, "%Y-%m-%d").date()
                end_date = datetime.strptime(date_to, "%Y-%m-%d").date()
            except ValueError:
                self.send_json(400, {"error": "Enter valid start and end dates"})
                return
            if start_date > end_date:
                self.send_json(400, {"error": "Start date must be on or before end date"})
                return

            range_start = f"{start_date.isoformat()} 00:00:00"
            try:
                range_end = f"{(end_date + timedelta(days=1)).isoformat()} 00:00:00"
            except OverflowError:
                self.send_json(400, {"error": "End date is outside the supported range"})
                return
            admin_emails = sorted(configured_staff_emails())
            admin_placeholders = ", ".join(["%s"] * len(admin_emails))
            student_filter = f"LOWER(u.email) NOT IN ({admin_placeholders})"
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        f"""
                        SELECT COUNT(*) AS total_documents,
                               COUNT(DISTINCT user_id) AS student_count
                        FROM orbit_documents AS d
                        JOIN users AS u ON u.id = d.user_id
                        WHERE d.uploaded_at >= %s AND d.uploaded_at < %s
                          AND {student_filter}
                        """,
                        (range_start, range_end, *admin_emails),
                    )
                    totals = cursor.fetchone()
                    cursor.execute(
                        f"""
                        SELECT DATE_FORMAT(d.uploaded_at, '%%Y-%%m-%%d') AS received_date,
                               COUNT(*) AS document_count,
                               COUNT(DISTINCT d.user_id) AS student_count
                        FROM orbit_documents AS d
                        JOIN users AS u ON u.id = d.user_id
                        WHERE d.uploaded_at >= %s AND d.uploaded_at < %s
                          AND {student_filter}
                        GROUP BY DATE(d.uploaded_at)
                        ORDER BY DATE(d.uploaded_at)
                        """,
                        (range_start, range_end, *admin_emails),
                    )
                    daily = cursor.fetchall()
            self.send_json(
                200,
                {
                    "date_from": start_date.isoformat(),
                    "date_to": end_date.isoformat(),
                    "total_documents": int(totals["total_documents"] or 0),
                    "student_count": int(totals["student_count"] or 0),
                    "daily": [
                        {
                            "date": row["received_date"],
                            "documents": int(row["document_count"]),
                            "students": int(row["student_count"]),
                        }
                        for row in daily
                    ],
                },
            )
            return
        if path == "/api/admin/cases":
            admin = self.admin_user()
            if not admin:
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT u.id AS user_id, u.full_name AS user_name, u.email AS user_email,
                               COALESCE(c.status, 'documents_pending') AS status,
                               c.application_type, c.application_type_other,
                               c.application_reference, c.status_note,
                               DATE_FORMAT(c.updated_at, '%Y-%m-%dT%H:%i:%sZ')
                                   AS updated_at,
                               case_admin.full_name AS updated_by,
                               COALESCE(r.status, 'pending') AS review_status,
                               r.feedback AS review_feedback,
                               DATE_FORMAT(r.reviewed_at, '%Y-%m-%dT%H:%i:%sZ')
                                   AS reviewed_at,
                               reviewer.full_name AS reviewer_name,
                               payment.guidance AS payment_guidance,
                               payment.filename AS payment_filename,
                               payment.media_type AS payment_media_type,
                               payment.file_size AS payment_file_size,
                               DATE_FORMAT(payment.updated_at,
                                           '%Y-%m-%dT%H:%i:%sZ')
                                   AS payment_updated_at,
                               receipt.filename AS receipt_filename,
                               receipt.media_type AS receipt_media_type,
                               receipt.file_size AS receipt_file_size,
                               DATE_FORMAT(receipt.uploaded_at,
                                           '%Y-%m-%dT%H:%i:%sZ')
                                   AS receipt_uploaded_at,
                               (receipt.uploaded_at < payment.updated_at)
                                   AS receipt_needs_reupload
                        FROM users u
                        LEFT JOIN orbit_visa_cases c ON c.user_id = u.id
                        LEFT JOIN users case_admin ON case_admin.id = c.updated_by
                        LEFT JOIN orbit_document_reviews r ON r.user_id = u.id
                        LEFT JOIN users reviewer ON reviewer.id = r.reviewer_id
                        LEFT JOIN orbit_visa_payment_instructions payment
                            ON payment.user_id = u.id
                        LEFT JOIN orbit_visa_payment_receipts receipt
                            ON receipt.user_id = u.id
                        ORDER BY u.full_name, u.id
                        """
                    )
                    rows = cursor.fetchall()
                    cursor.execute(
                        """
                        SELECT id, user_id, category, filename, media_type, file_size,
                               DATE_FORMAT(uploaded_at, '%Y-%m-%dT%H:%i:%sZ')
                                   AS uploaded_at
                        FROM orbit_documents
                        ORDER BY uploaded_at DESC, id DESC
                        """
                    )
                    documents = cursor.fetchall()
                    cursor.execute(
                        """
                        SELECT user_id,
                               SUM(sender_role = 'student' AND admin_read_at IS NULL)
                                   AS unread_messages,
                               DATE_FORMAT(MAX(created_at), '%Y-%m-%dT%H:%i:%sZ')
                                   AS latest_message_at
                        FROM orbit_case_messages
                        GROUP BY user_id
                        """
                    )
                    message_summaries = cursor.fetchall()
                    cursor.execute(
                        """
                        SELECT CASE WHEN sender_id = %s THEN recipient_id ELSE sender_id END
                                   AS user_id,
                               SUM(recipient_id = %s AND read_at IS NULL)
                                   AS unread_messages,
                               DATE_FORMAT(MAX(created_at), '%%Y-%%m-%%dT%%H:%%i:%%sZ')
                                   AS latest_message_at
                        FROM orbit_private_messages
                        WHERE sender_id = %s OR recipient_id = %s
                        GROUP BY user_id
                        """,
                        (admin["id"], admin["id"], admin["id"], admin["id"]),
                    )
                    private_message_summaries = cursor.fetchall()

            admin_emails = configured_staff_emails()
            cases = {}
            for row in rows:
                if row["user_email"].strip().lower() in admin_emails:
                    continue
                cases[row["user_id"]] = {
                    "user_id": row["user_id"],
                    "user_name": row["user_name"],
                    "user_email": row["user_email"],
                    "status": row["status"],
                    "application_type": row["application_type"],
                    "application_type_other": row["application_type_other"] or "",
                    "application_reference": row["application_reference"],
                    "status_note": row["status_note"],
                    "updated_at": row["updated_at"],
                    "updated_by": row["updated_by"],
                    "document_review": {
                        "status": row["review_status"],
                        "feedback": row["review_feedback"],
                        "reviewed_at": row["reviewed_at"],
                        "reviewer_name": row["reviewer_name"],
                    },
                    "documents": [],
                    "payment_instructions": (
                        {
                            "guidance": row["payment_guidance"],
                            "filename": row["payment_filename"],
                            "media_type": row["payment_media_type"],
                            "file_size": row["payment_file_size"],
                            "updated_at": row["payment_updated_at"],
                        }
                        if row["payment_filename"]
                        else None
                    ),
                    "payment_receipt": (
                        {
                            "filename": row["receipt_filename"],
                            "media_type": row["receipt_media_type"],
                            "file_size": row["receipt_file_size"],
                            "uploaded_at": row["receipt_uploaded_at"],
                        }
                        if row["receipt_filename"]
                        else None
                    ),
                    "payment_receipt_needs_reupload": bool(row["receipt_needs_reupload"]),
                    "unread_messages": 0,
                    "latest_message_at": None,
                }
            for document in documents:
                case = cases.get(document["user_id"])
                if case:
                    case["documents"].append(
                        {
                            "id": document["id"],
                            "category": document["category"],
                            "filename": document["filename"],
                            "media_type": document["media_type"],
                            "file_size": document["file_size"],
                            "uploaded_at": document["uploaded_at"],
                        }
                    )
            for summary in message_summaries:
                case = cases.get(summary["user_id"])
                if case:
                    case["unread_messages"] = int(summary["unread_messages"] or 0)
                    case["latest_message_at"] = summary["latest_message_at"]
            for summary in private_message_summaries:
                case = cases.get(summary["user_id"])
                if case:
                    case["unread_messages"] += int(summary["unread_messages"] or 0)
                    if (
                        summary["latest_message_at"]
                        and (
                            not case["latest_message_at"]
                            or summary["latest_message_at"] > case["latest_message_at"]
                        )
                    ):
                        case["latest_message_at"] = summary["latest_message_at"]
            self.send_json(200, {"cases": list(cases.values())})
            return
        if path == "/api/admin/users":
            if not self.system_admin_user():
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT id, full_name AS name, email,
                               account_role AS role, access_status
                        FROM users
                        ORDER BY CASE access_status
                                   WHEN 'pending' THEN 0
                                   WHEN 'denied' THEN 1
                                   ELSE 2
                                 END,
                                 id DESC
                        """
                    )
                    users = cursor.fetchall()
            self.send_json(200, {"users": users})
            return
        if path.startswith("/api/admin/cases/") and path.endswith("/messages"):
            admin = self.admin_user()
            if not admin:
                return
            try:
                user_id = int(path.split("/")[-2])
            except ValueError:
                self.send_json(400, {"error": "Invalid student id"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute("SELECT email FROM users WHERE id = %s", (user_id,))
                    student = cursor.fetchone()
                    if (
                        not student
                        or student["email"].strip().lower() in configured_staff_emails()
                    ):
                        self.send_json(404, {"error": "Student not found"})
                        return
            self.send_json(200, {"messages": load_case_messages(user_id, "admin", mark_read=True)})
            return
        if path == "/api/documents/review":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to access your document review"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT r.status, r.feedback,
                               DATE_FORMAT(r.reviewed_at, '%%Y-%%m-%%dT%%H:%%i:%%sZ')
                                   AS reviewed_at,
                               reviewer.full_name AS reviewer_name
                        FROM orbit_document_reviews r
                        LEFT JOIN users reviewer ON reviewer.id = r.reviewer_id
                        WHERE r.user_id = %s
                        """,
                        (user["id"],),
                    )
                    review = cursor.fetchone()
                    if not review:
                        cursor.execute(
                            "SELECT 1 FROM orbit_documents WHERE user_id = %s LIMIT 1",
                            (user["id"],),
                        )
                        if cursor.fetchone():
                            review = {
                                "status": "pending",
                                "feedback": None,
                                "reviewed_at": None,
                                "reviewer_name": None,
                            }
            self.send_json(200, {"review": review})
            return
        if path.startswith("/api/admin/documents/") and path.endswith("/download"):
            admin = self.admin_user()
            if not admin:
                return
            try:
                document_id = int(path.split("/")[-2])
            except ValueError:
                self.send_json(400, {"error": "Invalid document id"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT filename, media_type, file_data
                        FROM orbit_documents WHERE id = %s
                        """,
                        (document_id,),
                    )
                    document = cursor.fetchone()
            if not document:
                self.send_json(404, {"error": "Document not found"})
                return
            data = document["file_data"]
            self.send_response(200)
            self.send_header("Content-Type", document["media_type"])
            self.send_header("Content-Length", str(len(data)))
            self.send_header(
                "Content-Disposition",
                f"attachment; filename*=UTF-8''{quote(document['filename'], safe='')}",
            )
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "private, no-store")
            self.end_headers()
            self.wfile.write(data)
            return
        if path == "/api/documents":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to access your documents"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT id, category, filename, media_type, file_size,
                               DATE_FORMAT(uploaded_at, '%%Y-%%m-%%dT%%H:%%i:%%sZ') AS uploaded_at
                        FROM orbit_documents
                        WHERE user_id = %s
                        ORDER BY uploaded_at DESC, id DESC
                        """,
                        (user["id"],),
                    )
                    documents = cursor.fetchall()
            self.send_json(200, documents)
            return
        if path.startswith("/api/documents/") and path.endswith("/download"):
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to access your documents"})
                return
            try:
                document_id = int(path.split("/")[-2])
            except ValueError:
                self.send_json(400, {"error": "Invalid document id"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT filename, media_type, file_data
                        FROM orbit_documents
                        WHERE id = %s AND user_id = %s
                        """,
                        (document_id, user["id"]),
                    )
                    document = cursor.fetchone()
            if not document:
                self.send_json(404, {"error": "Document not found"})
                return
            data = document["file_data"]
            self.send_response(200)
            self.send_header("Content-Type", document["media_type"])
            self.send_header("Content-Length", str(len(data)))
            self.send_header(
                "Content-Disposition",
                f"attachment; filename*=UTF-8''{quote(document['filename'], safe='')}",
            )
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "private, no-store")
            self.end_headers()
            self.wfile.write(data)
            return
        if path.startswith("/api/messages/attachments/") and path.endswith("/download"):
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to download message attachments"})
                return
            try:
                attachment_id = int(path.split("/")[-2])
            except ValueError:
                self.send_json(400, {"error": "Invalid attachment id"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT attachment.filename, attachment.media_type, attachment.file_data
                        FROM orbit_private_message_attachments attachment
                        JOIN orbit_private_messages message
                            ON message.id = attachment.message_id
                        WHERE attachment.id = %s
                          AND (message.sender_id = %s OR message.recipient_id = %s)
                        """,
                        (attachment_id, user["id"], user["id"]),
                    )
                    attachment = cursor.fetchone()
            if not attachment:
                self.send_json(404, {"error": "Message attachment not found"})
                return
            data = attachment["file_data"]
            self.send_response(200)
            self.send_header("Content-Type", attachment["media_type"])
            self.send_header("Content-Length", str(len(data)))
            self.send_header(
                "Content-Disposition",
                f"attachment; filename*=UTF-8''{quote(attachment['filename'], safe='')}",
            )
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "private, no-store")
            self.end_headers()
            self.wfile.write(data)
            return
        if path == "/api/messages":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to access your messages"})
                return
            query = parse_qs(urlparse(self.path).query)
            recipient_values = query.get("recipient")
            if recipient_values:
                if len(recipient_values) != 1:
                    self.send_json(400, {"error": "Choose one message recipient"})
                    return
                recipient_email = recipient_values[0].strip().lower()
                if recipient_email == "case":
                    if user["is_admin"]:
                        self.send_json(404, {"error": "Previous case conversation not found"})
                        return
                    messages = load_case_messages(user["id"], "student", mark_read=True)
                    self.send_json(
                        200,
                        {
                            "contact": {
                                "id": None,
                                "name": "Immigration team",
                                "email": None,
                                "role": "team",
                            },
                            "messages": messages,
                        },
                    )
                    return
                if len(recipient_email) > 150 or not re.fullmatch(
                    r"[^@\s]+@[^@\s]+\.[^@\s]+", recipient_email
                ):
                    self.send_json(400, {"error": "Enter a valid recipient email"})
                    return
                with connect_auth_db() as db:
                    with db.cursor() as cursor:
                        cursor.execute(
                            """
                            SELECT id, full_name AS name, email
                            FROM users WHERE email = %s
                            """,
                            (recipient_email,),
                        )
                        recipient = cursor.fetchone()
                if not recipient or not can_direct_message(user, recipient):
                    self.send_json(404, {"error": "Recipient not found or unavailable"})
                    return
                recipient["role"] = (
                    "admin"
                    if recipient["email"].strip().lower() in configured_staff_emails()
                    else "student"
                )
                self.send_json(
                    200,
                    {
                        "contact": recipient,
                        "messages": load_private_thread(user["id"], recipient["id"]),
                    },
                )
                return
            self.send_json(200, load_private_conversations(user))
            return
        self.send_json(404, {"error": "Not found"})

    def do_DELETE(self):
        path = urlparse(self.path).path
        if path.startswith("/api/messages/"):
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to delete messages"})
                return
            try:
                message_id = int(path.rsplit("/", 1)[-1])
            except ValueError:
                self.send_json(400, {"error": "Invalid message id"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        DELETE FROM orbit_private_messages
                        WHERE id = %s AND sender_id = %s
                        """,
                        (message_id, user["id"]),
                    )
                    deleted = cursor.rowcount
                    if not deleted:
                        cursor.execute(
                            """
                            DELETE FROM orbit_case_messages
                            WHERE id = %s
                              AND sender_id = %s
                              AND sender_role = %s
                            """,
                            (
                                message_id,
                                user["id"],
                                "admin" if user["is_admin"] else "student",
                            ),
                        )
                        deleted = cursor.rowcount
            if not deleted:
                self.send_json(404, {"error": "Message not found or cannot be deleted"})
                return
            self.send_json(200, {"ok": True})
            return
        if path.startswith("/api/documents/"):
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to delete documents"})
                return
            try:
                document_id = int(path.rsplit("/", 1)[-1])
            except ValueError:
                self.send_json(400, {"error": "Invalid document id"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        "DELETE FROM orbit_documents WHERE id = %s AND user_id = %s",
                        (document_id, user["id"]),
                    )
                    deleted = cursor.rowcount
                    if deleted:
                        cursor.execute(
                            """
                            UPDATE orbit_document_reviews
                            SET status = 'pending', feedback = NULL,
                                reviewer_id = NULL, reviewed_at = NULL
                            WHERE user_id = %s
                            """,
                            (user["id"],),
                        )
            if not deleted:
                self.send_json(404, {"error": "Document not found"})
                return
            self.send_json(200, {"ok": True})
            return
        self.send_json(404, {"error": "Not found"})

    def do_PUT(self):
        path = urlparse(self.path).path
        if path == "/api/student/assistant-reminder-preferences":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to update Orbit reminder preferences"})
                return
            if user["is_admin"]:
                self.send_json(403, {"error": "Orbit reminders are for student accounts"})
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid Orbit reminder preferences"})
                return
            if content_length <= 0 or content_length > 16384:
                self.send_json(400, {"error": "Invalid Orbit reminder preferences"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Invalid Orbit reminder preferences"})
                return
            enabled = payload.get("enabled")
            notify_email = payload.get("notify_email")
            notify_sms = payload.get("notify_sms")
            notify_whatsapp = payload.get("notify_whatsapp")
            phone_number = payload.get("phone_number", "")
            if any(
                type(value) is not bool
                for value in (enabled, notify_email, notify_sms, notify_whatsapp)
            ):
                self.send_json(400, {"error": "Choose valid Orbit reminder preferences"})
                return
            if not isinstance(phone_number, str):
                self.send_json(400, {"error": "Enter a valid mobile number"})
                return
            phone_number = re.sub(r"[\s()-]", "", phone_number.strip())
            if (enabled and (notify_sms or notify_whatsapp)) or phone_number:
                if not re.fullmatch(r"\+[1-9]\d{7,14}", phone_number):
                    self.send_json(
                        400,
                        {"error": "Enter a mobile number with country code for SMS or WhatsApp"},
                    )
                    return

            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        INSERT INTO orbit_assistant_reminder_preferences
                            (user_id, enabled, notify_email, notify_sms,
                             notify_whatsapp, phone_number)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        ON DUPLICATE KEY UPDATE
                            enabled = VALUES(enabled),
                            notify_email = VALUES(notify_email),
                            notify_sms = VALUES(notify_sms),
                            notify_whatsapp = VALUES(notify_whatsapp),
                            phone_number = VALUES(phone_number)
                        """,
                        (
                            user["id"],
                            enabled,
                            notify_email,
                            notify_sms,
                            notify_whatsapp,
                            phone_number or None,
                        ),
                    )
                    cursor.execute(
                        """
                        UPDATE orbit_assistant_reminder_deliveries
                        SET status = 'cancelled'
                        WHERE user_id = %s AND status = 'pending'
                          AND (
                              %s = 0
                              OR (channel = 'email' AND %s = 0)
                              OR (channel = 'sms' AND %s = 0)
                              OR (channel = 'whatsapp' AND %s = 0)
                          )
                        """,
                        (
                            user["id"],
                            enabled,
                            notify_email,
                            notify_sms,
                            notify_whatsapp,
                        ),
                    )
                db.commit()
            self.send_json(
                200,
                {
                    "preferences": {
                        "enabled": enabled,
                        "notify_email": notify_email,
                        "notify_sms": notify_sms,
                        "notify_whatsapp": notify_whatsapp,
                        "phone_number": phone_number,
                    },
                    "available_channels": {
                        channel: assistant_reminder_channel_configured(channel)
                        for channel in ("email", "sms", "whatsapp")
                    },
                },
            )
            return
        if path == "/api/admin/settings/portal-branding/assets":
            admin = self.system_admin_user()
            if not admin:
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid branding image"})
                return
            if content_length <= 0 or content_length > 3 * 1024 * 1024:
                self.send_json(400, {"error": "Branding images must be 2 MB or smaller"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Choose a valid branding image"})
                return
            asset_key = payload.get("asset_key")
            remove_asset = payload.get("remove", False)
            if (
                not isinstance(asset_key, str)
                or asset_key not in BRANDING_ASSET_LIMITS
                or type(remove_asset) is not bool
            ):
                self.send_json(400, {"error": "Choose a valid branding image"})
                return
            if remove_asset:
                if payload.get("file_data_url") is not None:
                    self.send_json(400, {"error": "Choose an image or remove the current image"})
                    return
                image_data = None
                media_type = None
            else:
                try:
                    image_data, media_type = decode_profile_picture(payload.get("file_data_url"))
                except ValueError as error:
                    self.send_json(400, {"error": str(error)})
                    return
                if len(image_data) > BRANDING_ASSET_LIMITS[asset_key]:
                    self.send_json(
                        400,
                        {"error": f"The {asset_key} image must be {BRANDING_ASSET_LIMITS[asset_key] // 1024} KB or smaller"},
                    )
                    return

            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    if remove_asset:
                        cursor.execute(
                            "DELETE FROM orbit_branding_assets WHERE asset_key = %s",
                            (asset_key,),
                        )
                    else:
                        cursor.execute(
                            """
                            INSERT INTO orbit_branding_assets
                                (asset_key, media_type, file_data, updated_at)
                            VALUES (%s, %s, %s, UTC_TIMESTAMP(6))
                            ON DUPLICATE KEY UPDATE
                                media_type = VALUES(media_type),
                                file_data = VALUES(file_data),
                                updated_at = UTC_TIMESTAMP(6)
                            """,
                            (asset_key, media_type, image_data),
                        )
                db.commit()
            self.send_json(200, {"branding": load_portal_branding()})
            return
        if path == "/api/admin/settings/portal-branding":
            admin = self.system_admin_user()
            if not admin:
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid branding settings"})
                return
            if content_length <= 0 or content_length > 16384:
                self.send_json(400, {"error": "Invalid branding settings"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Enter valid branding settings"})
                return

            system_name = payload.get("system_name")
            theme_preset = payload.get("theme_preset")
            primary_color = payload.get("primary_color")
            accent_color = payload.get("accent_color")
            if not isinstance(system_name, str):
                self.send_json(400, {"error": "Enter a valid system name"})
                return
            system_name = system_name.strip()
            if (
                not 2 <= len(system_name) <= 60
                or any(ord(char) < 32 for char in system_name)
            ):
                self.send_json(400, {"error": "System name must be between 2 and 60 characters"})
                return
            if not isinstance(theme_preset, str) or theme_preset not in {
                *PORTAL_THEME_PRESETS,
                "custom",
            }:
                self.send_json(400, {"error": "Choose a valid theme"})
                return
            if (
                not isinstance(primary_color, str)
                or not re.fullmatch(r"#[0-9a-fA-F]{6}", primary_color)
                or not isinstance(accent_color, str)
                or not re.fullmatch(r"#[0-9a-fA-F]{6}", accent_color)
            ):
                self.send_json(400, {"error": "Theme colors must be six-digit hexadecimal colors"})
                return
            if theme_preset in PORTAL_THEME_PRESETS:
                primary_color, accent_color = (
                    PORTAL_THEME_PRESETS[theme_preset]["primary_color"],
                    PORTAL_THEME_PRESETS[theme_preset]["accent_color"],
                )
            branding = {
                "system_name": system_name,
                "theme_preset": theme_preset,
                "primary_color": primary_color.lower(),
                "accent_color": accent_color.lower(),
            }
            text_limits = {
                "sign_in_heading": 100,
                "sign_in_message": 500,
                "support_name": 100,
                "support_email": 254,
                "support_phone": 30,
                "support_url": 500,
                "notification_sender_name": 100,
                "notification_footer": 500,
            }
            existing_branding = load_portal_branding()
            for key, maximum_length in text_limits.items():
                value = payload.get(key, existing_branding[key])
                if not isinstance(value, str):
                    self.send_json(400, {"error": f"Enter a valid {key.replace('_', ' ')}"})
                    return
                value = value.strip()
                if (
                    len(value) > maximum_length
                    or any(ord(char) < 32 and char not in "\n\t" for char in value)
                    or (key in {"sign_in_heading", "support_name", "support_email", "support_phone", "support_url", "notification_sender_name"} and "\n" in value)
                ):
                    self.send_json(400, {"error": f"Check the {key.replace('_', ' ')} value"})
                    return
                branding[key] = value
            if branding["support_email"] and not re.fullmatch(
                r"[^@\s]+@[^@\s]+\.[^@\s]+", branding["support_email"]
            ):
                self.send_json(400, {"error": "Enter a valid support email"})
                return
            if branding["support_phone"] and (
                not re.fullmatch(r"[+0-9(). -]{6,30}", branding["support_phone"])
                or sum(char.isdigit() for char in branding["support_phone"]) < 6
            ):
                self.send_json(400, {"error": "Enter a valid support phone number"})
                return
            if branding["support_url"]:
                support_url = urlparse(branding["support_url"])
                if (
                    support_url.scheme not in {"http", "https"}
                    or not support_url.netloc
                    or support_url.username
                    or support_url.password
                ):
                    self.send_json(400, {"error": "Support website must use an http or https URL"})
                    return

            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    cursor.executemany(
                        """
                        INSERT INTO orbit_settings (setting_key, setting_value)
                        VALUES (%s, %s)
                        ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)
                        """,
                        tuple(branding.items()),
                    )
                db.commit()
            self.send_json(200, {"branding": load_portal_branding()})
            return
        if path == "/api/admin/settings/university-name":
            admin = self.system_admin_user()
            if not admin:
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid university settings"})
                return
            if content_length <= 0 or content_length > 16384:
                self.send_json(400, {"error": "Invalid university settings"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict) or not isinstance(payload.get("university_name"), str):
                self.send_json(400, {"error": "Enter a valid university name"})
                return
            university_name = payload["university_name"].strip()
            if not 2 <= len(university_name) <= 150:
                self.send_json(400, {"error": "University name must be between 2 and 150 characters"})
                return

            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    cursor.execute(
                        "UPDATE users SET university = %s WHERE id = %s",
                        (university_name, admin["id"]),
                    )
                    set_university_name(cursor, university_name)
                db.commit()
            self.send_json(200, {"university_name": university_name})
            return

        access_match = re.fullmatch(r"/api/admin/users/(\d+)/access", path)
        if access_match:
            admin = self.system_admin_user()
            if not admin:
                return
            user_id = int(access_match.group(1))
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid access decision"})
                return
            if content_length <= 0 or content_length > 16384:
                self.send_json(400, {"error": "Invalid access decision"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict) or payload.get("access_status") not in {
                "approved",
                "denied",
            }:
                self.send_json(400, {"error": "Choose Allow or Deny"})
                return
            access_status = payload["access_status"]
            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    cursor.execute(
                        "SELECT account_role FROM users WHERE id = %s FOR UPDATE",
                        (user_id,),
                    )
                    target = cursor.fetchone()
                    if not target:
                        db.rollback()
                        self.send_json(404, {"error": "User not found"})
                        return
                    if target["account_role"] == "admin":
                        db.rollback()
                        self.send_json(403, {"error": "Admin accounts cannot be changed here"})
                        return
                    cursor.execute(
                        "UPDATE users SET access_status = %s WHERE id = %s",
                        (access_status, user_id),
                    )
                    if target["account_role"] == "officer":
                        if access_status == "approved":
                            cursor.execute(
                                """
                                INSERT INTO orbit_immigration_officers
                                    (user_id, approved_by, approved_at)
                                VALUES (%s, %s, UTC_TIMESTAMP())
                                ON DUPLICATE KEY UPDATE
                                    approved_by = VALUES(approved_by),
                                    approved_at = VALUES(approved_at)
                                """,
                                (user_id, admin["id"]),
                            )
                        else:
                            cursor.execute(
                                """
                                DELETE FROM orbit_immigration_officers
                                WHERE user_id = %s
                                """,
                                (user_id,),
                            )
                    if access_status == "denied":
                        cursor.execute(
                            "DELETE FROM orbit_sessions WHERE user_id = %s",
                            (user_id,),
                        )
                db.commit()
            self.send_json(
                200,
                {
                    "user": {
                        "id": user_id,
                        "role": target["account_role"],
                        "access_status": access_status,
                    }
                },
            )
            return
        if path == "/api/profile":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to edit your profile"})
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid profile details"})
                return
            if content_length <= 0 or content_length > 3 * 1024 * 1024:
                self.send_json(400, {"error": "Profile details or picture are too large"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Invalid profile details"})
                return

            name = payload.get("name")
            university = payload.get("university", user["university"])
            program = payload.get("program", user["program"])
            program_start_date = payload.get(
                "program_start_date", user["program_start_date"]
            )
            academic_term = payload.get("academic_term", user["academic_term"])
            picture_data_url = payload.get("profile_picture")
            remove_picture = payload.get("remove_profile_picture", False)
            if not isinstance(name, str):
                self.send_json(400, {"error": "Enter your name"})
                return
            name = name.strip()
            if not 2 <= len(name) <= 80:
                self.send_json(400, {"error": "Name must be between 2 and 80 characters"})
                return
            if not isinstance(university, str) or not isinstance(program, str):
                detail_label = "position" if user["is_admin"] else "program"
                self.send_json(400, {"error": f"Enter a valid university and {detail_label}"})
                return
            university = university.strip()
            program = program.strip()
            if len(university) > 150 or len(program) > 150:
                detail_label = "position" if user["is_admin"] else "program"
                self.send_json(
                    400,
                    {"error": f"University and {detail_label} must be 150 characters or fewer"},
                )
                return
            if program_start_date == "":
                program_start_date = None
            if program_start_date is not None:
                if not isinstance(program_start_date, str):
                    self.send_json(400, {"error": "Enter a valid program start date"})
                    return
                try:
                    program_start_date = datetime.strptime(
                        program_start_date, "%Y-%m-%d"
                    ).date()
                except ValueError:
                    self.send_json(400, {"error": "Enter a valid program start date"})
                    return
            if academic_term is not None:
                if not isinstance(academic_term, str):
                    self.send_json(400, {"error": "Enter a valid academic term"})
                    return
                academic_term = academic_term.strip()
                if not academic_term:
                    academic_term = None
                elif len(academic_term) > 40 or any(
                    ord(char) < 32 for char in academic_term
                ):
                    self.send_json(
                        400,
                        {"error": "Academic term must be 40 characters or fewer"},
                    )
                    return
            if type(remove_picture) is not bool:
                self.send_json(400, {"error": "Choose a valid profile picture setting"})
                return
            if remove_picture and picture_data_url is not None:
                self.send_json(400, {"error": "Choose a picture or remove the current one"})
                return
            try:
                picture_data, picture_type = (
                    decode_profile_picture(picture_data_url)
                    if picture_data_url is not None
                    else (None, None)
                )
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
                return

            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE users
                        SET full_name = %s, university = %s, program = %s,
                            program_start_date = %s, academic_term = %s
                        WHERE id = %s
                        """,
                        (
                            name,
                            university,
                            program,
                            program_start_date,
                            academic_term,
                            user["id"],
                        ),
                    )
                    if user["is_system_admin"]:
                        set_university_name(cursor, university)
                    if picture_data is not None:
                        cursor.execute(
                            """
                            INSERT INTO orbit_user_profiles
                                (user_id, profile_image_data, profile_image_type,
                                 profile_image_updated_at)
                            VALUES (%s, %s, %s, UTC_TIMESTAMP())
                            ON DUPLICATE KEY UPDATE
                                profile_image_data = VALUES(profile_image_data),
                                profile_image_type = VALUES(profile_image_type),
                                profile_image_updated_at = UTC_TIMESTAMP()
                            """,
                            (user["id"], picture_data, picture_type),
                        )
                    elif remove_picture:
                        cursor.execute(
                            """
                            UPDATE orbit_user_profiles
                            SET profile_image_data = NULL,
                                profile_image_type = NULL,
                                profile_image_updated_at = NULL
                            WHERE user_id = %s
                            """,
                            (user["id"],),
                        )
                db.commit()
            self.send_json(200, {"user": self.session_user()})
            return
        if path == "/api/profile/password":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to change your password"})
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid password details"})
                return
            if content_length <= 0 or content_length > 16384:
                self.send_json(400, {"error": "Invalid password details"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Invalid password details"})
                return

            current_password = payload.get("current_password")
            new_password = payload.get("new_password")
            if not isinstance(current_password, str) or not isinstance(new_password, str):
                self.send_json(400, {"error": "Enter your current and new passwords"})
                return
            if not 6 <= len(new_password) <= 128:
                self.send_json(400, {"error": "New password must be between 6 and 128 characters"})
                return
            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    cursor.execute("SELECT password FROM users WHERE id = %s", (user["id"],))
                    account = cursor.fetchone()
                    if not account or not verify_password(current_password, account["password"]):
                        db.rollback()
                        self.send_json(400, {"error": "Current password is incorrect"})
                        return
                    if verify_password(new_password, account["password"]):
                        db.rollback()
                        self.send_json(400, {"error": "Choose a password you have not used before"})
                        return
                    password_hash = hash_password(new_password)
                    cursor.execute(
                        "UPDATE users SET password = %s WHERE id = %s",
                        (password_hash, user["id"]),
                    )
                    cookies = SimpleCookie(self.headers.get("Cookie", ""))
                    session_cookie = cookies.get("orbit_session")
                    token_hash = hashlib.sha256(
                        session_cookie.value.encode("utf-8")
                    ).hexdigest()
                    cursor.execute(
                        """
                        DELETE FROM orbit_sessions
                        WHERE user_id = %s AND token_hash <> %s
                        """,
                        (user["id"], token_hash),
                    )
                db.commit()
            self.send_json(200, {"ok": True})
            return
        if path == "/api/student/visa-profile":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to update visa expiry settings"})
                return
            if user["is_admin"]:
                self.send_json(403, {"error": "Visa expiry settings are for student accounts"})
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid visa expiry details"})
                return
            if content_length <= 0 or content_length > 16384:
                self.send_json(400, {"error": "Invalid visa expiry details"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Invalid visa expiry details"})
                return

            visa_status = payload.get("visa_status")
            expiry_value = payload.get("visa_expiry_date")
            immigration_status_type = payload.get("immigration_status_type")
            immigration_status_other = payload.get("immigration_status_other", "")
            phone_number = payload.get("phone_number", "")
            notify_email = payload.get("notify_email")
            notify_sms = payload.get("notify_sms")
            notify_whatsapp = payload.get("notify_whatsapp")
            if not isinstance(visa_status, str) or visa_status not in {"active", "expired"}:
                self.send_json(400, {"error": "Choose whether your visa is active or expired"})
                return
            if (
                not isinstance(immigration_status_type, str)
                or immigration_status_type not in IMMIGRATION_TYPE_LABELS
            ):
                self.send_json(400, {"error": "Choose a valid current immigration status type"})
                return
            if not isinstance(immigration_status_other, str):
                self.send_json(400, {"error": "Enter a valid description for the other immigration status"})
                return
            immigration_status_other = immigration_status_other.strip()
            if immigration_status_type == "other":
                if not immigration_status_other or len(immigration_status_other) > 120:
                    self.send_json(
                        400,
                        {"error": "Describe the other immigration status in 1-120 characters"},
                    )
                    return
            else:
                immigration_status_other = None
            if not isinstance(expiry_value, str):
                self.send_json(400, {"error": "Enter the visa expiry date"})
                return
            try:
                expiry_date = datetime.strptime(expiry_value, "%Y-%m-%d").date()
            except ValueError:
                self.send_json(400, {"error": "Enter a valid visa expiry date"})
                return
            if (visa_status == "expired") != (expiry_date < kenya_today()):
                self.send_json(
                    400,
                    {"error": "The selected visa status must match the expiry date"},
                )
                return
            if not isinstance(phone_number, str):
                self.send_json(400, {"error": "Enter a valid mobile number"})
                return
            if any(type(value) is not bool for value in (notify_email, notify_sms, notify_whatsapp)):
                self.send_json(400, {"error": "Choose valid notification preferences"})
                return
            phone_number = re.sub(r"[\s()-]", "", phone_number.strip())
            if notify_sms or notify_whatsapp:
                if not re.fullmatch(r"\+[1-9]\d{7,14}", phone_number):
                    self.send_json(
                        400,
                        {"error": "Enter a mobile number with country code for SMS or WhatsApp"},
                    )
                    return
            elif phone_number and not re.fullmatch(r"\+[1-9]\d{7,14}", phone_number):
                self.send_json(400, {"error": "Use international format, for example +254712345678"})
                return
            phone_number = phone_number or None

            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        INSERT INTO orbit_student_visa_profiles
                            (user_id, visa_expiry_date, immigration_status_type,
                             immigration_status_other, phone_number,
                             notify_email, notify_sms, notify_whatsapp)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                        ON DUPLICATE KEY UPDATE
                            visa_expiry_date = VALUES(visa_expiry_date),
                            immigration_status_type = VALUES(immigration_status_type),
                            immigration_status_other = VALUES(immigration_status_other),
                            phone_number = VALUES(phone_number),
                            notify_email = VALUES(notify_email),
                            notify_sms = VALUES(notify_sms),
                            notify_whatsapp = VALUES(notify_whatsapp)
                        """,
                        (
                            user["id"],
                            expiry_date,
                            immigration_status_type,
                            immigration_status_other,
                            phone_number,
                            notify_email,
                            notify_sms,
                            notify_whatsapp,
                        ),
                    )
                    cursor.execute(
                        """
                        UPDATE orbit_visa_notifications
                        SET status = 'cancelled'
                        WHERE user_id = %s AND status = 'pending'
                          AND (
                              visa_expiry_date <> %s
                              OR (channel = 'email' AND %s = 0)
                              OR (channel = 'sms' AND %s = 0)
                              OR (channel = 'whatsapp' AND %s = 0)
                          )
                        """,
                        (
                            user["id"],
                            expiry_date,
                            notify_email,
                            notify_sms,
                            notify_whatsapp,
                        ),
                    )
                db.commit()
            self.send_json(
                200,
                {
                    "profile": {
                        "visa_expiry_date": expiry_date.isoformat(),
                        "immigration_status_type": immigration_status_type,
                        "immigration_status_other": immigration_status_other or "",
                        "visa_status": visa_status,
                        "phone_number": phone_number or "",
                        "notify_email": notify_email,
                        "notify_sms": notify_sms,
                        "notify_whatsapp": notify_whatsapp,
                    }
                },
            )
            return
        if path.startswith("/api/student/visa-notifications/") and path.endswith("/read"):
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to update visa notifications"})
                return
            if user["is_admin"]:
                self.send_json(403, {"error": "Visa notifications are for student accounts"})
                return
            try:
                notification_id = int(path.split("/")[-2])
            except ValueError:
                self.send_json(400, {"error": "Invalid notification id"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE orbit_visa_notifications
                        SET read_at = COALESCE(read_at, UTC_TIMESTAMP())
                        WHERE id = %s AND user_id = %s AND channel = 'in_app'
                        """,
                        (notification_id, user["id"]),
                    )
                    cursor.execute(
                        """
                        SELECT id FROM orbit_visa_notifications
                        WHERE id = %s AND user_id = %s AND channel = 'in_app'
                        """,
                        (notification_id, user["id"]),
                    )
                    if not cursor.fetchone():
                        self.send_json(404, {"error": "Notification not found"})
                        return
            self.send_json(200, {"ok": True})
            return
        payment_instructions_match = re.fullmatch(
            r"/api/admin/cases/(\d+)/payment-instructions", path
        )
        if payment_instructions_match:
            admin = self.admin_user()
            if not admin:
                return
            user_id = int(payment_instructions_match.group(1))
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid payment instructions upload"})
                return
            if content_length <= 0 or content_length > MAX_PAYMENT_REQUEST_BYTES:
                self.send_json(413, {"error": "Upload one PDF, PNG, or JPEG file, 8 MB or smaller."})
                return
            body = self.rfile.read(content_length)
            try:
                guidance, uploaded_file = parse_payment_upload(
                    self.headers.get("Content-Type", ""), body, require_guidance=True
                )
            except UploadValidationError as error:
                self.send_json(400, {"error": str(error)})
                return

            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT u.email, c.status
                        FROM users u
                        LEFT JOIN orbit_visa_cases c ON c.user_id = u.id
                        WHERE u.id = %s
                        FOR UPDATE
                        """,
                        (user_id,),
                    )
                    student = cursor.fetchone()
                    if (
                        not student
                        or student["email"].strip().lower() in configured_staff_emails()
                    ):
                        db.rollback()
                        self.send_json(404, {"error": "Student not found"})
                        return
                    if student["status"] != "approved":
                        db.rollback()
                        self.send_json(
                            409,
                            {"error": "Payment instructions can only be posted after the application is approved"},
                        )
                        return
                    cursor.execute(
                        "SELECT 1 FROM orbit_visa_payment_receipts WHERE user_id = %s",
                        (user_id,),
                    )
                    receipt_exists = cursor.fetchone() is not None
                    cursor.execute(
                        """
                        INSERT INTO orbit_visa_payment_instructions
                            (user_id, guidance, filename, media_type, file_size,
                             file_data, uploaded_by, updated_at)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, UTC_TIMESTAMP(6))
                        ON DUPLICATE KEY UPDATE
                            guidance = VALUES(guidance),
                            filename = VALUES(filename),
                            media_type = VALUES(media_type),
                            file_size = VALUES(file_size),
                            file_data = VALUES(file_data),
                            uploaded_by = VALUES(uploaded_by),
                            updated_at = UTC_TIMESTAMP(6)
                        """,
                        (
                            user_id,
                            guidance,
                            uploaded_file["filename"],
                            uploaded_file["media_type"],
                            uploaded_file["file_size"],
                            uploaded_file["file_data"],
                            admin["id"],
                        ),
                    )
                    message = (
                        "Equity Bank payment instructions are available on your Visa tracker. "
                        "Review the guidance before making the payment, then upload your bank receipt there."
                    )
                    if receipt_exists:
                        message += (
                            " The instructions have been updated since your previous receipt; "
                            "please upload a receipt for the current payment instructions."
                        )
                    cursor.execute(
                        """
                        INSERT INTO orbit_case_messages
                            (user_id, sender_id, sender_role, body, admin_read_at)
                        VALUES (%s, %s, 'admin', %s, UTC_TIMESTAMP())
                        """,
                        (user_id, admin["id"], message),
                    )
                db.commit()
            self.send_json(200, {"ok": True})
            return
        if path.startswith("/api/admin/cases/") and not path.endswith("/messages"):
            admin = self.admin_user()
            if not admin:
                return
            try:
                user_id = int(path.rsplit("/", 1)[-1])
            except ValueError:
                self.send_json(400, {"error": "Invalid student id"})
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid case update"})
                return
            if content_length <= 0 or content_length > 16384:
                self.send_json(400, {"error": "Invalid case update"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Invalid case details"})
                return
            status = payload.get("status")
            application_type = payload.get("application_type")
            application_type_other = payload.get("application_type_other", "")
            reference = payload.get("application_reference", "")
            note = payload.get("status_note", "")
            if not isinstance(status, str) or status not in VISA_CASE_STATUSES:
                self.send_json(400, {"error": "Choose a valid visa application status"})
                return
            if (
                not isinstance(application_type, str)
                or application_type not in IMMIGRATION_TYPE_LABELS
            ):
                self.send_json(400, {"error": "Choose a valid visa application type"})
                return
            if not isinstance(application_type_other, str):
                self.send_json(400, {"error": "Enter a valid description for the other application type"})
                return
            application_type_other = application_type_other.strip()
            if application_type == "other":
                if not application_type_other or len(application_type_other) > 120:
                    self.send_json(
                        400,
                        {"error": "Describe the other application type in 1-120 characters"},
                    )
                    return
            else:
                application_type_other = None
            if not isinstance(reference, str) or len(reference.strip()) > 150:
                self.send_json(400, {"error": "Application reference must be 150 characters or fewer"})
                return
            if not isinstance(note, str) or len(note.strip()) > 2000:
                self.send_json(400, {"error": "Update note must be 2,000 characters or fewer"})
                return
            reference = reference.strip()
            note = note.strip()
            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    cursor.execute(
                        "SELECT email FROM users WHERE id = %s",
                        (user_id,),
                    )
                    student = cursor.fetchone()
                    if not student or student["email"].strip().lower() in configured_staff_emails():
                        self.send_json(404, {"error": "Student not found"})
                        return
                    cursor.execute(
                        """
                        SELECT status, application_type, application_type_other,
                               application_reference, status_note
                        FROM orbit_visa_cases WHERE user_id = %s
                        """,
                        (user_id,),
                    )
                    existing = cursor.fetchone()
                    status_changed = existing is None or existing["status"] != status
                    application_type_changed = (
                        existing is None
                        or existing["application_type"] != application_type
                        or (existing["application_type_other"] or "")
                        != (application_type_other or "")
                    )
                    reference_changed = (
                        existing is None
                        or (existing["application_reference"] or "") != reference
                    )
                    note_changed = (
                        existing is None
                        or (existing["status_note"] or "") != note
                    )
                    changed = (
                        status_changed
                        or application_type_changed
                        or reference_changed
                        or note_changed
                    )
                    cursor.execute(
                        """
                        INSERT INTO orbit_visa_cases
                            (user_id, status, application_type, application_type_other,
                             application_reference, status_note, updated_by)
                        VALUES (%s, %s, %s, %s, %s, %s, %s)
                        ON DUPLICATE KEY UPDATE
                            status = VALUES(status),
                            application_type = VALUES(application_type),
                            application_type_other = VALUES(application_type_other),
                            application_reference = VALUES(application_reference),
                            status_note = VALUES(status_note),
                            updated_by = VALUES(updated_by),
                            updated_at = UTC_TIMESTAMP()
                        """,
                        (
                            user_id,
                            status,
                            application_type,
                            application_type_other,
                            reference or None,
                            note or None,
                            admin["id"],
                        ),
                    )
                    if changed:
                        update_parts = []
                        if status_changed:
                            update_parts.append(
                                "Your visa application status is now "
                                f"{VISA_CASE_STATUS_LABELS[status]}."
                            )
                        if application_type_changed:
                            application_type_label = IMMIGRATION_TYPE_LABELS[
                                application_type
                            ]
                            if application_type == "other":
                                application_type_label += f": {application_type_other}"
                            update_parts.append(
                                f"Your visa application type is now {application_type_label}."
                            )
                        if reference_changed and reference:
                            update_parts.append(
                                f"Application reference: {reference}."
                            )
                        elif existing and existing["application_reference"]:
                            update_parts.append("The application reference was cleared.")
                        if note_changed and note:
                            update_parts.append(note)
                        elif existing and existing["status_note"]:
                            update_parts.append(
                                "The previous status update was cleared."
                            )
                        update_message = "\n\n".join(update_parts)
                        cursor.execute(
                            """
                            INSERT INTO orbit_case_messages
                                (user_id, sender_id, sender_role, body, admin_read_at)
                            VALUES (%s, %s, 'admin', %s, UTC_TIMESTAMP())
                            """,
                            (user_id, admin["id"], update_message),
                        )
                db.commit()
            self.send_json(
                200,
                {
                    "case": {
                        "status": status,
                        "application_type": application_type,
                        "application_type_other": application_type_other or "",
                        "application_reference": reference or None,
                        "status_note": note or None,
                        "updated_by": admin["name"],
                    }
                },
            )
            return
        if path.startswith("/api/admin/document-reviews/"):
            admin = self.admin_user()
            if not admin:
                return
            try:
                user_id = int(path.rsplit("/", 1)[-1])
            except ValueError:
                self.send_json(400, {"error": "Invalid student id"})
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid review request"})
                return
            if content_length <= 0 or content_length > 16384:
                self.send_json(400, {"error": "Invalid review request"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Invalid review details"})
                return
            status = payload.get("status")
            feedback = payload.get("feedback", "")
            if not isinstance(status, str) or status not in {"complete", "action_required"}:
                self.send_json(400, {"error": "Choose complete or action required"})
                return
            if not isinstance(feedback, str):
                self.send_json(400, {"error": "Feedback must be text"})
                return
            feedback = feedback.strip()
            if len(feedback) > 4000:
                self.send_json(400, {"error": "Feedback must be 4,000 characters or fewer"})
                return
            if status == "action_required" and not feedback:
                self.send_json(400, {"error": "List the missing or replacement documents"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        "SELECT 1 FROM orbit_documents WHERE user_id = %s LIMIT 1",
                        (user_id,),
                    )
                    if not cursor.fetchone():
                        self.send_json(404, {"error": "Student documents not found"})
                        return
                    cursor.execute(
                        """
                        INSERT INTO orbit_document_reviews
                            (user_id, status, feedback, reviewer_id, reviewed_at)
                        VALUES (%s, %s, %s, %s, UTC_TIMESTAMP())
                        ON DUPLICATE KEY UPDATE
                            status = VALUES(status),
                            feedback = VALUES(feedback),
                            reviewer_id = VALUES(reviewer_id),
                            reviewed_at = UTC_TIMESTAMP()
                        """,
                        (user_id, status, feedback or None, admin["id"]),
                    )
                    if status == "action_required":
                        cursor.execute(
                            """
                            INSERT INTO orbit_visa_cases
                                (user_id, status, status_note, updated_by)
                            VALUES (%s, 'action_required', %s, %s)
                            ON DUPLICATE KEY UPDATE
                                status = 'action_required',
                                status_note = VALUES(status_note),
                                updated_by = VALUES(updated_by),
                                updated_at = UTC_TIMESTAMP()
                            """,
                            (user_id, feedback, admin["id"]),
                        )
                    review_message = (
                        "The immigration team marked your uploaded documents complete."
                        if status == "complete"
                        else f"The immigration team requested additional documents:\n\n{feedback}"
                    )
                    cursor.execute(
                        """
                        INSERT INTO orbit_case_messages
                            (user_id, sender_id, sender_role, body, admin_read_at)
                        VALUES (%s, %s, 'admin', %s, UTC_TIMESTAMP())
                        """,
                        (user_id, admin["id"], review_message),
                    )
            self.send_json(
                200,
                {
                    "review": {
                        "status": status,
                        "feedback": feedback or None,
                        "reviewer_name": admin["name"],
                    }
                },
            )
            return
        if path.startswith("/api/messages/") and path.endswith("/read"):
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to access your messages"})
                return
            message_id = path.split("/")[-2]
            try:
                message_id = int(message_id)
            except ValueError:
                self.send_json(400, {"error": "Invalid message id"})
                return

            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE orbit_private_messages
                        SET read_at = UTC_TIMESTAMP()
                        WHERE id = %s AND recipient_id = %s AND read_at IS NULL
                        """,
                        (message_id, user["id"]),
                    )
                    if cursor.rowcount:
                        self.send_json(200, {"ok": True})
                        return

                    cursor.execute(
                        """
                        UPDATE orbit_case_messages
                        SET student_read_at = UTC_TIMESTAMP()
                        WHERE id = %s AND user_id = %s
                          AND sender_role = 'admin' AND student_read_at IS NULL
                        """,
                        (message_id, user["id"]),
                    )
                    if cursor.rowcount:
                        self.send_json(200, {"ok": True})
                        return

                    cursor.execute(
                        """
                        SELECT 1
                        FROM orbit_private_messages
                        WHERE id = %s AND recipient_id = %s
                        UNION ALL
                        SELECT 1
                        FROM orbit_case_messages
                        WHERE id = %s AND user_id = %s
                        """,
                        (message_id, user["id"], message_id, user["id"]),
                    )
                    if cursor.fetchone():
                        self.send_json(200, {"ok": True})
                        return
            self.send_json(404, {"error": "Message not found"})
            return
            self.send_json(200, {"ok": True})
            return
        self.send_json(404, {"error": "Not found"})

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/api/admin/users":
            if not self.system_admin_user():
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid Admin account details"})
                return
            if content_length <= 0 or content_length > 16384:
                self.send_json(400, {"error": "Invalid Admin account details"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Invalid Admin account details"})
                return

            name = payload.get("name")
            email = payload.get("email")
            password = payload.get("password")
            university = payload.get("university")
            if not all(isinstance(value, str) for value in (name, email, password)):
                self.send_json(400, {"error": "Name, email, and password are required"})
                return
            if not isinstance(university, str):
                self.send_json(400, {"error": "Enter a valid university name"})
                return
            name = name.strip()
            email = email.strip().lower()
            university = university.strip()
            if not 2 <= len(name) <= 80:
                self.send_json(400, {"error": "Name must be between 2 and 80 characters"})
                return
            if not 2 <= len(university) <= 150:
                self.send_json(400, {"error": "University name must be between 2 and 150 characters"})
                return
            if len(email) > 150 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
                self.send_json(400, {"error": "Enter a valid email address"})
                return
            if not 6 <= len(password) <= 128:
                self.send_json(400, {"error": "Password must be between 6 and 128 characters"})
                return

            try:
                with connect_auth_db() as db:
                    db.begin()
                    with db.cursor() as cursor:
                        cursor.execute(
                            """
                            INSERT INTO users
                                (full_name, email, password, university, account_role, access_status)
                            VALUES (%s, %s, %s, %s, 'admin', 'approved')
                            """,
                            (name, email, hash_password(password), university),
                        )
                        user_id = cursor.lastrowid
                        set_university_name(cursor, university)
                    db.commit()
            except pymysql.err.IntegrityError:
                self.send_json(409, {"error": "An account with this email already exists"})
                return

            self.send_json(
                201,
                {
                    "user": {
                        "id": user_id,
                        "name": name,
                        "email": email,
                        "university_name": university,
                        "role": "admin",
                        "access_status": "approved",
                    }
                },
            )
            return
        if path == "/api/messages":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to send a private message"})
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid message"})
                return
            if content_length <= 0 or content_length > MAX_MESSAGE_REQUEST_BYTES:
                self.send_json(400, {"error": "Invalid message"})
                return
            try:
                recipient_email, body, uploaded_file = parse_private_message_upload(
                    self.headers.get("Content-Type", ""),
                    self.rfile.read(content_length),
                )
            except UploadValidationError as error:
                self.send_json(400, {"error": str(error)})
                return
            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT id, full_name AS name, email
                        FROM users WHERE email = %s
                        FOR UPDATE
                        """,
                        (recipient_email,),
                    )
                    recipient = cursor.fetchone()
                    if not recipient or not can_direct_message(user, recipient):
                        db.rollback()
                        self.send_json(404, {"error": "Recipient not found or unavailable"})
                        return
                    cursor.execute(
                        """
                        INSERT INTO orbit_private_messages
                            (sender_id, recipient_id, body)
                        VALUES (%s, %s, %s)
                        """,
                        (user["id"], recipient["id"], body),
                    )
                    message_id = cursor.lastrowid
                    if uploaded_file:
                        cursor.execute(
                            """
                            INSERT INTO orbit_private_message_attachments
                                (message_id, filename, media_type, file_size, file_data)
                            VALUES (%s, %s, %s, %s, %s)
                            """,
                            (
                                message_id,
                                uploaded_file["filename"],
                                uploaded_file["media_type"],
                                uploaded_file["file_size"],
                                uploaded_file["file_data"],
                            ),
                        )
                db.commit()
            self.send_json(
                201,
                {
                    "ok": True,
                    "message": {
                        "id": message_id,
                        "sender_id": user["id"],
                        "recipient_id": recipient["id"],
                        "body": body,
                        "has_attachment": bool(uploaded_file),
                    },
                },
            )
            return
        if path.startswith("/api/admin/cases/") and path.endswith("/messages"):
            admin = self.admin_user()
            if not admin:
                return
            try:
                user_id = int(path.split("/")[-2])
            except ValueError:
                self.send_json(400, {"error": "Invalid student id"})
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid message"})
                return
            if content_length <= 0 or content_length > 16384:
                self.send_json(400, {"error": "Invalid message"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict) or not isinstance(payload.get("body"), str):
                self.send_json(400, {"error": "Message text is required"})
                return
            body = payload["body"].strip()
            if not body or len(body) > 4000:
                self.send_json(400, {"error": "Message must be between 1 and 4,000 characters"})
                return
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        "SELECT email FROM users WHERE id = %s",
                        (user_id,),
                    )
                    student = cursor.fetchone()
                    if not student or student["email"].strip().lower() in configured_staff_emails():
                        self.send_json(404, {"error": "Student not found"})
                        return
                    cursor.execute(
                        """
                        INSERT INTO orbit_private_messages
                            (sender_id, recipient_id, body)
                        VALUES (%s, %s, %s)
                        """,
                        (admin["id"], user_id, body),
                    )
            self.send_json(201, {"ok": True})
            return
        if path == "/api/student/payment-receipt":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to upload your bank receipt"})
                return
            if user["is_admin"]:
                self.send_json(403, {"error": "Payment receipts are for student accounts"})
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid payment receipt upload"})
                return
            if content_length <= 0 or content_length > MAX_PAYMENT_REQUEST_BYTES:
                self.send_json(413, {"error": "Upload one PDF, PNG, or JPEG receipt, 8 MB or smaller."})
                return
            body = self.rfile.read(content_length)
            try:
                _, uploaded_file = parse_payment_upload(
                    self.headers.get("Content-Type", ""), body, require_guidance=False
                )
            except UploadValidationError as error:
                self.send_json(400, {"error": str(error)})
                return

            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT c.status, i.user_id AS has_instructions
                        FROM orbit_visa_cases c
                        LEFT JOIN orbit_visa_payment_instructions i
                            ON i.user_id = c.user_id
                        WHERE c.user_id = %s
                        FOR UPDATE
                        """,
                        (user["id"],),
                    )
                    payment_case = cursor.fetchone()
                    if not payment_case or payment_case["status"] != "approved":
                        db.rollback()
                        self.send_json(
                            403,
                            {"error": "A bank receipt can only be uploaded after visa application approval"},
                        )
                        return
                    if not payment_case["has_instructions"]:
                        db.rollback()
                        self.send_json(
                            409,
                            {"error": "Wait for the immigration officer to provide payment instructions"},
                        )
                        return
                    cursor.execute(
                        """
                        INSERT INTO orbit_visa_payment_receipts
                            (user_id, filename, media_type, file_size, file_data, uploaded_at)
                        VALUES (%s, %s, %s, %s, %s, UTC_TIMESTAMP(6))
                        ON DUPLICATE KEY UPDATE
                            filename = VALUES(filename),
                            media_type = VALUES(media_type),
                            file_size = VALUES(file_size),
                            file_data = VALUES(file_data),
                            uploaded_at = UTC_TIMESTAMP(6)
                        """,
                        (
                            user["id"],
                            uploaded_file["filename"],
                            uploaded_file["media_type"],
                            uploaded_file["file_size"],
                            uploaded_file["file_data"],
                        ),
                    )
                    cursor.execute(
                        """
                        SELECT filename, media_type, file_size,
                               DATE_FORMAT(uploaded_at, '%%Y-%%m-%%dT%%H:%%i:%%sZ')
                                   AS uploaded_at
                        FROM orbit_visa_payment_receipts
                        WHERE user_id = %s
                        """,
                        (user["id"],),
                    )
                    receipt = cursor.fetchone()
                db.commit()
            self.send_json(201, {"receipt": receipt})
            return
        if path == "/api/documents":
            user = self.session_user()
            if not user:
                self.send_json(401, {"error": "Sign in to upload documents"})
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_json(400, {"error": "Invalid upload size"})
                return
            if content_length <= 0 or content_length > MAX_UPLOAD_REQUEST_BYTES:
                self.send_json(413, {"error": "Upload up to 5 files, each 8 MB or smaller."})
                return
            body = self.rfile.read(content_length)
            try:
                category, files = parse_document_uploads(
                    self.headers.get("Content-Type", ""), body
                )
            except UploadValidationError as error:
                self.send_json(400, {"error": str(error)})
                return

            created = []
            with connect_auth_db() as db:
                db.begin()
                with db.cursor() as cursor:
                    for uploaded_file in files:
                        cursor.execute(
                            """
                            INSERT INTO orbit_documents
                                (user_id, category, filename, media_type, file_size, file_data)
                            VALUES (%s, %s, %s, %s, %s, %s)
                            """,
                            (
                                user["id"],
                                category,
                                uploaded_file["filename"],
                                uploaded_file["media_type"],
                                uploaded_file["file_size"],
                                uploaded_file["file_data"],
                            ),
                        )
                        created.append(
                            {
                                "id": cursor.lastrowid,
                                "category": category,
                                "filename": uploaded_file["filename"],
                                "media_type": uploaded_file["media_type"],
                                "file_size": uploaded_file["file_size"],
                            }
                        )
                    cursor.execute(
                        """
                        INSERT INTO orbit_document_reviews
                            (user_id, status, feedback, reviewer_id, reviewed_at)
                        VALUES (%s, 'pending', NULL, NULL, NULL)
                        ON DUPLICATE KEY UPDATE
                            status = 'pending', feedback = NULL,
                            reviewer_id = NULL, reviewed_at = NULL
                        """,
                        (user["id"],),
                    )
                    cursor.execute(
                        """
                        UPDATE orbit_visa_cases
                        SET status = 'documents_pending',
                            status_note = 'Additional files received and waiting for review.',
                            updated_by = NULL,
                            updated_at = UTC_TIMESTAMP()
                        WHERE user_id = %s AND status = 'action_required'
                        """,
                        (user["id"],),
                    )
                db.commit()
            self.send_json(201, {"documents": created})
            return

        if path == "/api/signin":
            content_length = int(self.headers.get("Content-Length", "0"))
            if content_length <= 0 or content_length > 16384:
                self.send_json(400, {"error": "Invalid sign-in request"})
                return
            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Invalid sign-in details"})
                return

            email = payload.get("email")
            password = payload.get("password")
            if not isinstance(email, str) or not isinstance(password, str):
                self.send_json(400, {"error": "Email and password are required"})
                return
            email = email.strip().lower()
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT users.id, users.full_name AS name, users.email,
                               users.university, users.program, users.academic_term,
                               (SELECT setting_value FROM orbit_settings
                                WHERE setting_key = 'university_name') AS university_name,
                               users.account_role AS role, users.access_status,
                               users.password AS password_hash,
                               (profile.profile_image_type IS NOT NULL) AS has_profile_image,
                               DATE_FORMAT(profile.profile_image_updated_at,
                                           '%%Y-%%m-%%dT%%H:%%i:%%sZ') AS profile_image_version
                        FROM users
                        LEFT JOIN orbit_user_profiles AS profile
                            ON profile.user_id = users.id
                        WHERE email = %s
                        """,
                        (email,),
                    )
                    account = cursor.fetchone()
            if not account or not verify_password(password, account["password_hash"]):
                self.send_json(401, {"error": "Email or password is incorrect"})
                return
            if account["access_status"] == "pending":
                self.send_json(
                    403,
                    {"error": "Your immigration officer access request is waiting for Admin approval"},
                )
                return
            if account["access_status"] == "denied":
                self.send_json(
                    403,
                    {"error": "Your account access has been denied. Contact an Admin for help"},
                )
                return

            token = secrets.token_urlsafe(32)
            token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
            with connect_auth_db() as db:
                with db.cursor() as cursor:
                    cursor.execute(
                        """
                        INSERT INTO orbit_sessions (token_hash, user_id, expires_at)
                        VALUES (%s, %s, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY))
                        """,
                        (token_hash, account["id"]),
                    )
            user = {key: account[key] for key in ("id", "name", "email")}
            user["has_profile_image"] = bool(account["has_profile_image"])
            user["profile_image_version"] = account["profile_image_version"]
            user["role"] = account["role"]
            user["university_name"] = account["university_name"]
            user["academic_term"] = account["academic_term"]
            user["is_admin"] = account["role"] in {"admin", "officer"}
            user["is_system_admin"] = account["role"] == "admin"
            self.send_json(
                200,
                {"user": user},
                {"Set-Cookie": self.session_cookie(token, 7 * 24 * 60 * 60)},
            )
            return

        if path == "/api/signout":
            cookies = SimpleCookie(self.headers.get("Cookie", ""))
            session_cookie = cookies.get("orbit_session")
            if session_cookie:
                token_hash = hashlib.sha256(
                    session_cookie.value.encode("utf-8")
                ).hexdigest()
                with connect_auth_db() as db:
                    with db.cursor() as cursor:
                        cursor.execute(
                            "DELETE FROM orbit_sessions WHERE token_hash = %s",
                            (token_hash,),
                        )
            self.send_json(
                200,
                {"ok": True},
                {"Set-Cookie": self.session_cookie("", 0)},
            )
            return

        if path == "/api/signup":
            content_length = int(self.headers.get("Content-Length", "0"))
            if content_length <= 0 or content_length > 16384:
                self.send_json(400, {"error": "Invalid signup request"})
                return

            try:
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                self.send_json(400, {"error": "Invalid JSON"})
                return
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Invalid signup details"})
                return

            name = payload.get("name")
            email = payload.get("email")
            password = payload.get("password")
            university = payload.get("university")
            account_type = payload.get("account_type", "student")
            if not all(isinstance(value, str) for value in (name, email, password)):
                self.send_json(400, {"error": "Name, email, and password are required"})
                return
            if not isinstance(university, str):
                self.send_json(400, {"error": "Enter a valid university name"})
                return
            if not isinstance(account_type, str) or account_type not in {"student", "officer"}:
                self.send_json(400, {"error": "Choose a valid account type"})
                return

            name = name.strip()
            email = email.strip().lower()
            university = university.strip()
            if not 2 <= len(name) <= 80:
                self.send_json(400, {"error": "Name must be between 2 and 80 characters"})
                return
            if not 2 <= len(university) <= 150:
                self.send_json(400, {"error": "University name must be between 2 and 150 characters"})
                return
            if len(email) > 150 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
                self.send_json(400, {"error": "Enter a valid email address"})
                return
            if not 6 <= len(password) <= 128:
                self.send_json(400, {"error": "Password must be between 6 and 128 characters"})
                return

            initial_admin_email = os.environ.get(
                "ORBIT_INITIAL_ADMIN_EMAIL", ""
            ).strip().lower()
            role = "admin" if email == initial_admin_email else account_type
            access_status = "pending" if role == "officer" else "approved"

            password_hash = hash_password(password)
            try:
                with connect_auth_db() as db:
                    db.begin()
                    with db.cursor() as cursor:
                        cursor.execute(
                            """
                            INSERT INTO users
                                (full_name, email, password, university, account_role, access_status)
                            VALUES (%s, %s, %s, %s, %s, %s)
                            """,
                            (name, email, password_hash, university, role, access_status),
                        )
                        user_id = cursor.lastrowid
                        if role == "admin":
                            set_university_name(cursor, university)
                    db.commit()
            except pymysql.err.IntegrityError:
                self.send_json(409, {"error": "An account with this email already exists"})
                return

            self.send_json(
                201,
                {
                    "id": user_id,
                    "name": name,
                    "email": email,
                    "role": role,
                    "access_status": access_status,
                    "is_admin": role in {"admin", "officer"},
                    "is_system_admin": role == "admin",
                },
            )
            return

        self.send_json(404, {"error": "Not found"})

    def log_message(self, format, *args):
        print(f"[Orbit API] {format % args}")


if __name__ == "__main__":
    initialize_auth_db()
    initialize_portal_db()
    for channel in ("email", "sms", "whatsapp"):
        if not notification_channel_configured(channel):
            print(
                f"[Orbit notifications] {channel} delivery is not configured; "
                "selected reminders will remain queued."
            )
    threading.Thread(
        target=visa_notification_worker,
        name="visa-notification-worker",
        daemon=True,
    ).start()
    server = ThreadingHTTPServer(("127.0.0.1", 8787), OrbitAPIHandler)
    print(f"Orbit database API listening at http://127.0.0.1:8787")
    print(f"Account database: {MYSQL_CONFIG['host']}:{MYSQL_CONFIG['port']}/{MYSQL_CONFIG['database']}")
    server.serve_forever()
