<?php
// Greenwood School document upload (lab demo target).
// Files land in /uploads (Wazuh FIM watched; Nginx denies PHP execution).
$message = "";
$uploadDir = "/var/www/html/uploads/";
if ($_SERVER["REQUEST_METHOD"] === "POST" && isset($_FILES["doc"])) {
    $fileName = basename($_FILES["doc"]["name"]);
    $targetPath = $uploadDir . $fileName;
    if (move_uploaded_file($_FILES["doc"]["tmp_name"], $targetPath)) {
        $message = "Saved file to /uploads/" . htmlspecialchars($fileName, ENT_QUOTES, "UTF-8");
    } else {
        http_response_code(400);
        $message = "Upload failed.";
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Documents · Greenwood School</title>
  <link rel="stylesheet" href="/assets/style.css">
</head>
<body>
  <header class="sms-topbar">
    <div class="sms-brand"><span class="sms-logo">GS</span><div><strong>Greenwood School</strong><small>School Management System</small></div></div>
    <nav class="sms-nav"><a href="/">Home</a><a href="/students.php">Students</a><a href="/upload.php">Documents</a><a href="/login.php">Login</a></nav>
  </header>
  <main class="sms-main sms-narrow">
    <div class="card">
      <div class="topbar"></div>
      <section class="body">
        <span class="badge badge-dark">Documents</span>
        <h2 class="title" style="margin-top:12px;">Upload Document</h2>
        <p class="subtitle">Upload a school document (report, scan, spreadsheet). Files land in <strong>/uploads/</strong>, where Wazuh file-integrity monitoring watches for new files — script execution there is denied by Nginx.</p>
        <?php if ($message !== ""): ?>
          <?php if (strpos($message, "failed") !== false): ?>
            <p class="alert alert-error"><strong><?= $message ?></strong></p>
          <?php else: ?>
            <p class="alert alert-success"><strong><?= $message ?></strong></p>
          <?php endif; ?>
        <?php endif; ?>
        <form method="POST" enctype="multipart/form-data" action="/upload.php">
          <div class="field">
            <label for="doc">Document</label>
            <input id="doc" type="file" name="doc" required>
          </div>
          <button class="btn btn-primary" type="submit">Upload</button>
        </form>
        <p class="note">Demo note: uploads are stored as-is for detection testing. PHP files in /uploads are never executed (Nginx denies them) — the point is the FIM alert, not code execution.</p>
        <a class="backlink" href="/">&larr; Back to home</a>
      </section>
    </div>
  </main>
  <footer class="sms-footer">Greenwood School · AIR Security Lab · Authorized testing only</footer>
</body>
</html>
