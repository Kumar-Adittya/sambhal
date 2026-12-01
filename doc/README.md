# Sambhal document pack (`doc/`)

Generated 1 December 2026.

## PDFs

1. `01-sambhal-application-feature-guide.pdf` — **Visual page-by-page feature guide** (screenshots + plain-language how-to for every menu screen)
2. `02-sambhal-technical-architecture.pdf` — Technical architecture + detailed feature design
3. `03-sambhal-business-features-for-dealers.pdf` — Client/dealer-facing business features
4. `04-sambhal-implementation-and-golive.pdf` — Implementation status & go-live plan

## Screenshots

Real UI captures used by the visual feature guide:

- `screenshots/*.png` — full viewport captures from the demo app
- `screenshots/manifest.json` — page list

## Markdown mirrors

- `01-application-feature-guide.md` — same visual guide with embedded screenshot links (best for reading on GitHub)
- `02-technical-architecture.md`
- `03-business-features-for-dealers.md`
- `04-implementation-and-golive.md`

## Regenerate

```bash
# App must be running on :3847
npm run docs:screenshots
npm run docs:feature-guide
npm run docs:pdf   # other three PDFs
```
