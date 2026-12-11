# OdoTrace

An odometer check for one South African car. Type a registration or VIN, add the dated readings
you can legitimately get, and the page plots them on one line and flags any reading that is lower
than an earlier one.

Static site. No build step, no dependencies, no backend. Open `index.html`.

## What it actually uses

- **The VIN structure** (ISO 3779 / 49 CFR 565): world manufacturer identifier, country of
  manufacture, model year code, plant code. Manufacturer and country tables come from the
  Wikipedia VIN article's WMI and country-code tables, including the South African WMIs
  (AHT Toyota SA, AAV VW SA, AFA Ford SA, ADN Nissan SA, ACV Isuzu SA and the rest).
- **South African plate formats and province codes** from the Wikipedia article on South African
  vehicle registration plates (GP, ZN, EC, FS, MP, L, NC, NW, WC/WP).
- **Readings entered by the person checking the car**, each with a date, a number and a named
  source. There is no free public odometer database in South Africa, so nothing is fetched by
  registration alone, and the page says so.

## What it does not do

- No invented readings, no estimates to fill a gap, no "clean" verdict.
- No scraping of eNaTIS, dealer systems, insurers or banks. Those are named on the page as things
  the check cannot see.

## Files

- `index.html` page structure
- `style.css` all styling, including the print sheet
- `app.js` VIN and plate decoding, the verdict rules, the SVG chart, the share link

The whole report is encoded into the URL fragment, so a link carries the readings to whoever opens
it. Nothing is stored on a server; the browser keeps a local copy.
