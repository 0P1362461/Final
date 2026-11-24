
<?php
require_once __DIR__ . "/db.php";

$result = $conn->query("SELECT DATABASE() AS database_name");
if (!$result) {
    throw new RuntimeException("MySQL connection test failed: " . $conn->error);
}

$databaseName = $result->fetch_assoc()["database_name"];
echo "MySQL database connected successfully: " . htmlspecialchars($databaseName, ENT_QUOTES, "UTF-8");
?>
