# Match-day tally

One server for many clubs. Each club has its own code, PIN, players, money and settings.

## Settings (settings.txt on a laptop, environment variables on a host)
- DATABASE_URL: your Postgres link
- OWNER_PIN: yours alone, 8 characters or more
- ADMIN_PIN: only needed once, to move a database from the one-club version

## Run
    npm install
    npm start

## Pages
- /owner: add clubs, give a new PIN, pause a club
- / : club admins sign in with their club code and PIN
- /p/...: the players' page behind each QR code

Never upload settings.txt to GitHub.
