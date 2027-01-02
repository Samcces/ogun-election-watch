# Ogun Election Watch

A website for following every local government, ward and polling unit in Ogun State on election day: 20 local governments, 236 wards and 5,042 polling units. It is an independent tool, not an INEC website, and reports on it are not official results.

## Put it online

1. On GitHub, create a new **public** repository named `ogun-election-watch`.
2. Choose **Add file**, then **Upload files**, drag in every file from this folder and commit.
3. Open **Settings**, then **Pages**. Under **Branch** choose `main` and `/ (root)`, then **Save**.
4. After a minute or two the site opens at `https://YOUR-USERNAME.github.io/ogun-election-watch/`.

## How reports work

With the team form switched on, the picture shows only reports the shared list accepted with the correct PIN. A report that is not accepted stays on the sender's own device, marked as such.

Each election counts its own day and the day after. Before that, only today's reports show, as tests, and they clear by themselves at midnight.

Without the team form, reports are kept in the browser of the person who made them and can be sent as a link or a CSV file.

To show the same reports to everyone within seconds, install the `Ogun Election Watch Live` plugin on a WordPress site, save the team PIN in its settings, and put that site's address into `server` in `config.js`. Screens read small files from it, about every five seconds. `live` is the spare: a Google Apps Script web app made with `shared-reports-script.txt`. Everything sent with the correct PIN, except the PIN itself, can be read by anyone who opens the website.

## Where the data comes from

- Unit names, registered voters and 2023 accreditation: INEC records for the 2023 election, as collected by volunteers (Emeka-Onwuepe/Polling_Units_in_Nigeria and the CCIJ election data).
- Boundaries: GeoDatum/datum_geo_boundaries_ng (MIT licence). Its wards are not named exactly as INEC names them, so 21 wards are placed approximately, and dots do not mark the exact spot of a unit.
- Typeface: Schibsted Grotesk, SIL Open Font Licence (see `font-licence.txt`).
