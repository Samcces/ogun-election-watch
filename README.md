# Ogun Election Watch

A website for following every local government, ward and polling unit in Ogun State on election day: 20 local governments, 236 wards and 5,042 polling units. It is an independent tool, not an INEC website, and reports on it are not official results.

## Put it online

1. On GitHub, create a new **public** repository named `ogun-election-watch`.
2. Choose **Add file**, then **Upload files**, drag in every file from this folder and commit.
3. Open **Settings**, then **Pages**. Under **Branch** choose `main` and `/ (root)`, then **Save**.
4. After a minute or two the site opens at `https://YOUR-USERNAME.github.io/ogun-election-watch/`.

## How reports work

Reports are kept in the browser of the person who made them. They can be sent as a link or a CSV file, and whoever opens it can add them to their own screen. The newest report for a unit wins.

To show the same reports to everyone, set up the team form with `shared-reports-script.txt` in Google Apps Script, then paste the web app address into `live` in `config.js`. Everything sent with the form's correct PIN, except the PIN itself, can be read by anyone who opens the website.

## Where the data comes from

- Unit names, registered voters and 2023 accreditation: INEC records for the 2023 election, as collected by volunteers (Emeka-Onwuepe/Polling_Units_in_Nigeria and the CCIJ election data).
- Boundaries: GeoDatum/datum_geo_boundaries_ng (MIT licence). Its wards are not named exactly as INEC names them, so 21 wards are placed approximately, and dots do not mark the exact spot of a unit.
- Typeface: Schibsted Grotesk, SIL Open Font Licence (see `font-licence.txt`).
