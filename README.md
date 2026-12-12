# PandaSync – Your Smart Learning Universe

Created by **Mamoon Raza** ([@sheikh_mamoon18](https://www.instagram.com/sheikh_mamoon18/))

PandaSync is a full-stack educational resource library and Google Gemini AI study workspace built with React, TypeScript, Tailwind CSS, Express, Firebase Authentication, Cloud Firestore, and `@google/genai`.

---

## Core Features

- **Public Study Library (No Login Required):** Browse, search, filter by 1st–8th Semester & 6 categories (Notes, PYQs, Practical Files, Assignments, Study Materials, Important Questions), preview PDFs in-browser, and download with genuine Firestore download tracking.
- **Google Authentication & Personal Study Space:** Sign in with Google (`signInWithPopup`) for private AI history, saved flashcard practice decks, and saved study preferences.
- **Secure Owner Admin Dashboard:** Server-enforced (`verifyIdToken`) and Firestore-rule-enforced administration restricted to the authorized owner Google account for uploading PDFs, publishing/unpublishing, editing, deleting, reviewing student requests, and configuring daily AI limits & Gemini model.
- **PandaSync AI (11 Gemini Study Tools):** AI PDF Summarizer, Chat With PDF, AI Notes Maker, AI Quiz Generator, AI Flashcard Generator (Flip-Card Practice), AI Study Tutor (English & Hinglish), AI Answer Writer (5/10/15-Mark), AI Important Questions, AI Revision Mode, AI Translator, and AI Doubt Solver.
- **SEO Ready:** Unique page titles, OpenGraph & Twitter cards, canonical URLs, `LearningResource` JSON-LD structured data, `/robots.txt`, and `/sitemap.xml`.

---

## Deployment & Setup Guide

### 1. Configure Firebase
1. Create or open your project in the [Firebase Console](https://console.firebase.google.com/).
2. Register a Web App and save your config into `firebase-applet-config.json` (including `projectId`, `apiKey`, `authDomain`, `appId`, `storageBucket`, and `firestoreDatabaseId`).

### 2. Enable Google Authentication
1. In Firebase Console → **Authentication → Sign-in method**, enable **Google**.
2. Add your production domain(s) under **Authentication → Settings → Authorized domains**.

### 3. Configure Cloud Firestore & Security Rules
1. Create a Firestore database and deploy the hardened rules included in `firestore.rules`:
   ```bash
   firebase deploy --only firestore:rules
   ```
2. Always review `firestore.rules` before launching broadly.

### 4. Configure Firebase Storage (Optional Cloud PDF Bucket)
1. Enable **Firebase Storage** in the Firebase Console.
2. Deploy the included `storage.rules`:
   ```bash
   firebase deploy --only storage
   ```
   *(By default in full-stack Node/Express deployments, uploaded PDFs are validated for `%PDF-` magic headers and served securely via `/api/pdfs/:id/view` and `/api/pdfs/:id/download`.)*

### 5. Configure the Authorized Admin Account
1. Set `ADMIN_EMAILS="razamamoon13@gmail.com"` in your hosting environment variables (see `.env.example`).
2. Confirm the same verified email is listed in `isAdmin()` inside `firestore.rules` and `isVerifiedAdmin()` inside `storage.rules`.

### 6. Set Up Gemini AI & App Check
1. Obtain a Gemini API key from Google AI Studio and set `GEMINI_API_KEY` as a **server-side secret** (never prefix with `VITE_` or commit to Git).
2. Optionally set `GEMINI_MODEL="gemini-4-hydrogen"` and `DAILY_AI_LIMIT="25"` (or adjust live from **Admin Dashboard → AI Quota & Security**).
3. To enable **Firebase App Check** in production, register a Google reCAPTCHA v3 site key in Firebase Console → App Check and set `VITE_RECAPTCHA_SITE_KEY`.

### 7. Push to GitHub
```bash
git init
git add .
git commit -m "Initial PandaSync educational platform"
git branch -M main
git remote add origin https://github.com/<your-username>/pandasync.git
git push -u origin main
```

### 8. Build & Deploy Online
- **Full-Stack Deployment (Cloud Run / Render / Railway / Fly.io — Recommended for Express + Gemini AI):**
  ```bash
  npm install
  npm run build
  NODE_ENV=production npm start
  ```
  Set environment variables `GEMINI_API_KEY`, `ADMIN_EMAILS`, `APP_URL`, `GEMINI_MODEL`, and `DAILY_AI_LIMIT` in your host dashboard.
- **Firebase Hosting (with Cloud Run backend rewrite):**
  Point `firebase.json` hosting rewrites (`/api/**`, `/sitemap.xml`, `/robots.txt`) to your Cloud Run Express service and run:
  ```bash
  npm run build
  firebase deploy
  ```
