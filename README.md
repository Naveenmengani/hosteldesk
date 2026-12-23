# HostelDesk

A hostel manager can see vacant beds, check in a resident, collect rent in instalments and release the bed at checkout. The room map, payment ledger and maintenance queue update together.

[Open the interactive demo](https://naveenmengani.github.io/hosteldesk/) · [Code walkthrough](docs/WALKTHROUGH.md) · [Build checks](https://github.com/Naveenmengani/hosteldesk/actions/workflows/check.yml)

![HostelDesk desktop overview with room occupancy and rent collection](docs/overview.webp)

## Try a two-minute workflow

1. In **Room occupancy**, choose **103** and check a fictional resident into bed C. Use a sample phone such as 0000088888 and set rent to ₹6,500.
2. Find the resident under **Payments**. Record a ₹1,500 UPI payment and open the printable receipt. The remaining balance is ₹5,000.
3. Under **Residents**, open the profile and move the resident to an available bed. The original receipt keeps its room number.
4. Record a leave request and approve it. The resident keeps the bed during leave.
5. Clear the ₹5,000 balance. The profile now offers **Check out**. Release the bed, then check **Activity log**.

The demo has 24 rooms, 72 beds, 56 fictional residents, 13 open beds and three blocked beds. Each visitor has a separate copy in browser storage. Use fictional details only. **Reset demo** restores the sample. Payments are ledger entries and do not move money.

## Features

| Area | What the manager can do |
| --- | --- |
| Rooms | View assignment by floor, add rooms with 1–6 beds, block an empty room and reopen it |
| Residents | Search by name, room or phone, admit a resident, transfer beds and review past stays |
| Rent | Track monthly charges and arrears, record UPI, bank or cash instalments and print receipts |
| Maintenance | Log a room issue, prioritize it, start work and mark it resolved |
| Leave | Request dates, prevent overlaps and approve or decline a request |
| Records | Review recent changes and export filtered resident, balance and receipt lists as CSV |

## Run without installing development tools

Download the source ZIP from GitHub, extract it and open **web/index.html** in a modern browser with local storage enabled. The app includes its font and icons. The hosted demo is the easiest option if your browser restricts file storage.

## Run the full application

The Java edition starts with an empty property. Sign in as **manager**, create a room such as 101 and add a resident. The application uses the same interface as the demo.

### Java 21 and Maven

Open a terminal in the project root. With PowerShell, set a local password and launch the server.

```powershell
$env:DESK_PASSWORD = Read-Host 'Local manager password' -MaskInput
mvn spring-boot:run
```

With Bash, use the following commands.

```bash
read -rs -p 'Local manager password ' DESK_PASSWORD
export DESK_PASSWORD
mvn spring-boot:run
```

Open [localhost on port 8080](http://127.0.0.1:8080). This configuration stores H2 files under the ignored data directory. Keep the password private. PowerShell's MaskInput option requires PowerShell 7.

### PostgreSQL and Docker Compose

Create an untracked file named `.env` in the project root. Set `DB_PASSWORD` and `DESK_PASSWORD` to separate, strong local values. Then run the following command.

```bash
docker compose up --build
```

The web address and login name stay the same. PostgreSQL uses a persistent volume with no published database port. Run `docker compose down` to stop the services and retain the data.

## Tests and deployment

- `mvn test` runs the Spring service tests with an isolated H2 database.
- `python -m pip install playwright==1.56.0` installs the browser test client. The tests use installed Chrome or a Chromium executable specified by CHROME_PATH.
- `python tests/browser.py demo` runs the browser workflow in a fresh context.
- `python tests/browser.py server` requires a disposable, empty server at port 8080 with DESK_PASSWORD set. It adds fictional records.
- GitHub Actions tests the demo, builds the Java container and exercises the API against PostgreSQL. Successful main builds publish only the web folder to GitHub Pages.

## Scope

This portfolio project models one property and one manager account. Every occupied calendar month is charged in full, even for a mid-month check-in. Transfers keep the agreed rent. The dashboard separates the current month's billed rent from outstanding balances across months. Dates follow Asia/Kolkata.

Use test data. Real operations would need individual staff accounts, access policies, retention rules, protected backups, secure hosting and a reviewed process for financial corrections.

[Inter and Lucide licence notices](web/THIRD-PARTY.txt)
