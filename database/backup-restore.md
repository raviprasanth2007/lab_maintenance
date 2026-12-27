# LabSphere — Backup & Recovery Guide

## Daily Logical Backup (MySQL 8)
```bash
mysqldump --single-transaction --routines --triggers \
  -u "$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" \
  | gzip > "backups/labsphere_$(date +%Y%m%d_%H%M%S).sql.gz"
```

## Restore Procedure
```bash
gunzip -c backups/labsphere_YYYYMMDD_HHMMSS.sql.gz \
  | mysql -u "$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"
```

## File Uploads Backup
Include the persistent `uploads/` volume alongside every database snapshot so attachment records remain consistent.

## Recommended Policy
- Retain daily backups for 30 days and monthly snapshots for 1 year.
- Encrypt backups at rest and test restoration quarterly in an isolated staging database.
- Enable MySQL binary logging (`log_bin`) for point-in-time recovery in production.
