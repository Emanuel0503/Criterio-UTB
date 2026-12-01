# ScholarAI — academic assistant prototype

A small web app that searches Scopus (Elsevier API), uses OpenAI to explain retrieved research in a learning-oriented way, displays references, and exports a response to Word.

## Requirements
- Node.js 18.18+ (20 LTS recommended)
- A Scopus/Elsevier API key. API access and quotas depend on your institution and Elsevier account.
- OpenAI API key and API billing/credits enabled.

## Setup (Windows PowerShell)
1. Install Node.js LTS from https://nodejs.org/ if `node` and `npm` are not recognized. Close and reopen PowerShell after installing.
2. Open this project folder in PowerShell.
3. Run:
   ```powershell
   npm install
   Copy-Item .env.example .env
   ```
4. Edit `.env` and enter your keys. Do not share `.env`, upload it to GitHub, or paste your API keys into the frontend.
5. Start the app:
   ```powershell
   npm start
   ```
6. Open http://localhost:3000

## Demo mode
Without keys, the site still opens and displays clearly marked example output when you submit a question. It does not perform a live Scopus search or generate an AI answer.

## What it does
- Scopus search: queries `TITLE-ABS-KEY(...)` and retrieves article metadata/abstracts when available.
- OpenAI: drafts an explanatory, inquiry-oriented answer using retrieved records. It is instructed to avoid unsupported claims and to disclose when only abstracts/metadata were available.
- References: title, authors, year, source, DOI, and link where returned by Scopus.
- Word export: exports the answer and source list as `.docx`.

## Limitations
- Scopus Source List (`scopus.com/sources.uri`) is for journals/source information. The prototype searches article records via Scopus Search API; these are separate endpoints and API permissions may vary.
- Scopus does not guarantee full text. The assistant may only have metadata and abstracts. It explicitly states this in the UI.
- Search API access is subject to Elsevier API terms, keys, quotas, and institutional entitlements.
- This is a prototype, not a production deployment. Add authentication, rate limits, secure logging, privacy controls, and robust validation before public hosting.
