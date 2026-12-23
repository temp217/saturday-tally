# Match-day tally

One server for many clubs. Each club has its own code, PIN, players, money and settings.

## Settings (settings.txt on a laptop, environment variables on a host)
- DATABASE_URL: your Postgres link
- OWNER_PIN: yours alone, 8 characters or more
- ADMIN_PIN: only needed once, to move a database from the one-club version

## Run
    npm install
    npm start

## Project layout (like an ASP.NET MVC project)
    server.js             starts everything, like Program.cs: settings, Postgres, the web server, the minute timer
    Startup.js            sends each request to its controller
    Controllers/          one file per area: Home (pages), Account (sign-in), Admin, Owner, Match, Order
    Models/               Club, Match, Order
    ViewModels/           what each screen is sent
    Services/             tally numbers, payments, money report, sign-in tokens, the minute jobs
    Data/                 database tables and the Postgres connection
    Helpers/              small shared tools: errors, checks, formats, hashing, results
    Config/AppSettings.js what every new club starts with
    Views/                the HTML pages (Shared/_Layout.html and Home/*.html)
    wwwroot/              css/site.css, js/site.js (the screens), lib/qrcode, icon.svg

## Pages
- /owner: add clubs, give a new PIN, pause a club
- / : club admins sign in with their club code and PIN
- /p/...: the players' page behind each QR code

Never upload settings.txt to GitHub.
