<?php
$host = getenv("ORBIT_DB_HOST") ?: "127.0.0.1";
$port = (int) (getenv("ORBIT_DB_PORT") ?: 3306);
$username = getenv("ORBIT_DB_USER") ?: "root";
$password = getenv("ORBIT_DB_PASSWORD") ?: "";
$database = getenv("ORBIT_DB_NAME") ?: "International_db";

if (!class_exists("mysqli")) {
    throw new RuntimeException("The PHP MySQLi extension is required.");
}

$conn = new mysqli($host, $username, $password, $database, $port);
if ($conn->connect_error) {
    throw new RuntimeException("MySQL connection failed: " . $conn->connect_error);
}

$conn->set_charset("utf8mb4");
?>
