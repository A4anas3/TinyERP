# FirstGear local demo | 26 December 2026

This snapshot includes 61 learners, 136 enquiries, 92 lessons, 58 invoices, 54 licence cases and 252 sample files. Dates are fixed. Use December 2026 in reports and the last week of December in Scheduling.

## Restore into fresh databases

Use PostgreSQL 18 and psql 18 with pgcrypto, pg_trgm and btree_gist available. Use a local development server. Keep outbound mail and SMS disabled or connected to test sinks. Stop the app services during restore.

Extract the ZIP, open a terminal in the extracted folder and set PGHOST, PGPORT and PGUSER for your local PostgreSQL instance. The example uses two new database names. Run one line at a time and stop on any error. Never run these full schema dumps against a populated database.

    createdb -T template0 firstgear_demo_school
    createdb -T template0 firstgear_demo_auth
    psql -X -v ON_ERROR_STOP=1 -1 -d firstgear_demo_school -f firstgear-school.sql
    psql -X -v ON_ERROR_STOP=1 -1 -d firstgear_demo_auth -f firstgear-auth.sql

Save the two randomly generated passwords printed by the last command privately. If you use Docker, run the commands against the exposed PostgreSQL port before starting the two application services.

## Connect the application

1. Point APP_DB_NAME and AUTH_DB_NAME to firstgear_demo_school and firstgear_demo_auth. For direct Java runs update APP_DB_URL and AUTH_DB_URL too. Use the corresponding JDBC URL as DB_URL for each service. Keep your own JWT keys, database credentials and storage signing secret.
2. Copy the extracted private-storage folder to a fresh location. Set STORAGE_ROOT_DIR to its absolute path or mount that folder at /app/data/private-storage in the driving-school container.
3. Start auth-service, driving-school and frontend from this project version.
4. Use owner@firstgear.local with admin_password for Roles & Access > Add User. Use profiles_password for test.owner@firstgear.local, test.staff@firstgear.local, test.instructor@firstgear.local and test.learner@firstgear.local. For local profile buttons set VITE_DEV_PASSWORD in frontend/.env.local to profiles_password and restart Vite. Keep the administrator password out of Vite.
5. Verify the counts in the school database with the following query.

    SELECT (SELECT count(*) FROM learner.learner) AS learners,
           (SELECT count(*) FROM learner.enquiry) AS enquiries,
           (SELECT count(*) FROM training.lesson) AS lessons,
           (SELECT count(*) FROM common.stored_file) AS files;

This export omits the original login credentials, authentication sessions, outbound message queue and unused uploads. Regenerate signing links for unsigned enrolments. The SQL files already include the Flyway history. Do not run the demo loader again on these databases.
