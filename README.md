# stripr
Local, browser-based image metadata inspector and scrubber. Inspect EXIF, GPS, XMP, ICC &amp; SHA-256 hashes, then strip metadata with zero uploads.
# Stripr

A browser tool for checking and wiping image metadata—EXIF, GPS, XMP, IPTC, ICC, and SHA-256 hashes—without uploading your photo anywhere.

## What it does

- **Stays on your device** — Photos aren't sent to a server; reading, hashing, and scrubbing all happen locally.
- **Reads the fine print** — Pulls EXIF, TIFF (IFD0/IFD1), GPS, XMP, IPTC, ICC, JFIF, and IHDR tags via `exifr`.
- **Cleans JPEGs without re-encoding** — Cuts out `APP1`–`APP15` segments straight from the file so the pixels stay untouched.
- **Fallback for other formats** — Redraws PNG, WebP, and similar files through Canvas to drop embedded tags.
- **Catches location leaks** — Highlights GPS coordinates and gives you a map link if any are found.
- **Easy to dig through** — Filter tags or values, flip between tables and JSON, and copy a single line or the whole dump.
- **File hashes** — Generates a SHA-256 digest in the browser using the Web Crypto API.

## Formats

`JPG` / `JPEG` • `PNG` • `WebP` • `HEIC` • `AVIF` • `TIFF`

## Running it

Nothing to install or build.

1. Grab the repo files (`index.html`, `style.css`, `app.js`).
2. Open `index.html` in your browser.
3. Drop an image in (or pick one) and download the cleaned copy.

## Built with

- Plain HTML, CSS, and JavaScript (`index.html`, `style.css`, `app.js`)
- [exifr](https://github.com/MikeKovarik/exifr) for parsing metadata
- Web Crypto API for SHA-256 hashes

## License

MIT
