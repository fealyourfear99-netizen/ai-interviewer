# Production Deployment Guide: AI Interviewer SaaS

Aapke business plan ke **Chapter 8 (Deployment Step-by-Step)** ke hisaab se do tareeqe hain:

---

## 🌐 Option 1: Instant Public Live URL (Active Right Now)

Aapka local server abhi internet par securely exposed hai:

* **Public Live URL:** [https://shiny-rooms-watch.loca.lt](https://shiny-rooms-watch.loca.lt)
* **Tunnel Password / IP:** `47.15.101.255`
* *(Pehli baar open karne par loca.lt Tunnel Password mangega, wahan simply `47.15.101.255` paste karke "Click to Submit" press karein).*

### Iska Fayda:
* Instant HTTPS milta hai, jisse browser ka Microphone aur Speech Recognition feature world-wide kisi bhi phone ya laptop par smoothly kaam karta hai.
* Kisi bhi recruiter ya candidate ko real-time test link bhej sakte ho.

---

## ☁️ Option 2: Permanent 24/7 Free Cloud Hosting (Render / Railway)

Agar aap chahte ho ki laptop band hone ke baad bhi SaaS 24/7 chalta rahe:

### Method: Free Render.com Web Service
1. Apne project folder (`C:\Users\User\.gemini\antigravity\scratch\ai-interviewer`) ko GitHub par push karein (Private repo).
2. [Render.com](https://render.com) par free account banayein.
3. Click karein **"New +"** -> **"Web Service"** -> apna GitHub repo select karein.
4. Render automatic detect kar lega:
   * **Build Command:** `npm install`
   * **Start Command:** `node backend/src/server.js`
5. **Environment Variables** add karein:
   * `NODE_ENV`: `production`
   * `PORT`: `3001`
   * `JWT_SECRET`: (Koi bhi random secret string)
   * `ENCRYPTION_MASTER_KEY`: `e83a9f1b4c7d0e2f5a6b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f`
6. Click **"Deploy Web Service"**.
7. 2 minute mein aapko ek permanent free URL mil jayega: `https://your-app.onrender.com`.

## Recruiter setup and candidate profiles

Google and GitHub workspace owners and admins complete company setup in a dismissible workspace dialog. The current plan keeps the existing subscription. Plus and Pro open checkout for the monthly and quarterly catalog entries respectively. Checkout uses the configured catalog prices and INR conversion rate.

Candidates open `/portal/profile` and request a private link at the email address used for their interview. Configure the public site origin with `PUBLIC_APP_URL`, a strong `JWT_SECRET`, and working SMTP or Resend delivery to external recipients. Candidate links expire after 30 minutes. Supabase OAuth serves the recruiter sign-in flow.

| Endpoint | Purpose |
| --- | --- |
| GET /auth/recruiter-setup | Load setup options and available plans |
| POST /auth/recruiter-setup | Save the authorized workspace’s company details |
| POST /api/candidate/sign-in | Send a private candidate sign-in link |
| GET /api/candidate/profile | Read interview history for the verified mailbox |
| GET or PUT /api/candidate/reviews/:id | Read or publish the recruiting organization’s candidate-facing report |

Published feedback and the optional AI score are stored in `candidate_reports`. Internal reviewer notes remain separate. On serverless deployments configure the native PostgreSQL connection for durable account and interview data. The schema in `backend/src/db/schema.postgres.sql` includes the additions for existing installations.

## Invite platform administrators

Sign in at `/admin`, open **Invite a superadmin**, enter an unused teammate email, and share the generated link privately. The teammate must verify that mailbox by email before the link expires in 48 hours. Registration requires working SMTP or Resend delivery. Workspace team invitations grant separate permissions.

On a fresh installation with Supabase OAuth, set `ADMIN_EMAIL` to the founding administrator’s email in the server environment and sign in at `/admin` with that verified identity. Use a dedicated admin email. Existing administrators can continue using their usual sign-in.
