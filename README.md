# DermaCure AI

DermaCure AI is a full-stack AI-powered skin screening and dermatologist appointment booking web application developed using the MERN Stack and TensorFlow.js.

The goal of this project is to help users perform a basic AI-powered skin analysis by uploading a skin image and receiving a possible skin condition prediction along with severity analysis, AI suggestions, and dermatologist recommendations.

This project combines frontend development, backend API development, authentication, image uploads, MongoDB integration, and AI model integration into a single real-world healthcare application.

---

# Technologies Used

## Frontend

* React.js
* Vite
* React Router DOM
* Axios
* CSS
* TensorFlow.js
* Teachable Machine

## Backend

* Node.js
* Express.js
* MongoDB Atlas
* Mongoose
* JWT Authentication
* bcryptjs
* Multer

---

# Features

## Authentication System

The application includes a complete authentication system with user registration and login functionality. Users can create accounts as patients or doctors, and passwords are securely encrypted using bcrypt. JWT authentication is used to manage login sessions securely.

---

## AI Skin Analysis

Users can upload or capture skin images directly from their device. The uploaded image is analyzed using a TensorFlow.js model trained with Google Teachable Machine.

The AI analysis provides:

* Predicted skin condition
* AI confidence percentage
* Severity level
* Suggested skincare recommendations
* Recommended products
* Dermatologist recommendation

---

## Dermatologist Appointment Booking

Users can browse dermatologist profiles and dynamically book appointments based on doctor availability.

The system supports:

* Viewing dermatologist profiles
* Dynamic booking forms
* Appointment management
* Appointment cancellation
* MongoDB appointment storage

---

## Dashboard

The dashboard provides:

* Skin health overview
* Scan statistics
* Recent activities
* Appointment summary
* Quick actions

---

# Project Structure

```bash
derma_ai/
│
├── public/
│   └── model/
│
├── screenshots/
│
├── server/
│   ├── models/
│   ├── routes/
│   ├── uploads/
│   ├── .env
│   └── server.js
│
├── src/
│   ├── api/
│   ├── components/
│   ├── data/
│   ├── pages/
│   ├── stylesheets/
│   └── App.jsx
│
├── package.json
└── README.md
```

---

# Installation Guide

## Clone the Repository

```bash
git clone https://github.com/bharathgopalswamy/DermaAI
cd DermaAI
```

---

# Frontend Setup

Install frontend dependencies:

```bash
npm install
```

Install TensorFlow.js packages:

```bash
npm install @tensorflow/tfjs @teachablemachine/image
```

Run the frontend:

```bash
npm run dev
```

Frontend runs on:

```bash
http://localhost:5173
```

---

# Backend Setup

Move into the server directory:

```bash
cd server
```

Install backend dependencies:

```bash
npm install
```

Run the backend server:

```bash
npm run dev
```

Backend runs on:

```bash
http://localhost:5000
```

---

# Environment Variables

Create a `.env` file inside the `server` folder and add:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=a_long_random_value_at_least_32_characters
CORS_ORIGINS=http://localhost:5173,https://derma-ai-psi.vercel.app
UPLOAD_DIR=            # optional; default server/uploads (never served publicly)
TRUST_PROXY=1          # number of proxies in front of the API (Render: 1)
```

The server refuses to start without `JWT_SECRET`. See `server/.env.example`. The front end reads `VITE_API_URL` (the API's origin), and falls back to the hosted API.

---

# TensorFlow.js Model Setup

This project uses a TensorFlow.js image classification model exported from Google Teachable Machine.

## Steps

1. Create a Teachable Machine Image Project
2. Train classes such as:

   * Acne
   * Rash
   * Eczema
   * Dark Spots
   * Normal Skin
3. Export the model as TensorFlow.js
4. Place the exported files inside:

```bash
public/model/
```

Required files:

```bash
model.json
metadata.json
weights.bin
```

The model is loaded directly in the React frontend using TensorFlow.js and performs image analysis inside the browser.

---

# Security and Privacy

Skin photos are health data, so the API treats them that way:

* **Login on every private route.** The browser sends the login token (`Authorization: Bearer …`). The server verifies it and loads the user from the database on every request, so a deleted account stops working immediately.
* **You only see your own data.** Scans and appointments are always looked up by the signed-in user's id. Someone else's scan or appointment answers 404 (not 403), so ids can't be probed. The owner of a new scan or appointment comes from the token, never from the form.
* **Private images.** Uploaded photos are no longer served from a public `/uploads` folder. They are stored under a random file name and sent only through `GET /api/scans/:id/image` (to the owner) or `GET /api/appointments/:id/scan-image` (to the patient and the booked doctor, only if the patient chose to share the scan), with `Cache-Control: private, no-store`. The front end loads them with the token.
* **Safe uploads.** JPEG, PNG or WebP only, up to 5 MB, checked by the file's first bytes as well as its declared type. The original file name (which can contain a name or a path) is never used.
* **Roles.** Patients scan and book; doctors see and review only appointments booked with them. Sign-up can create patients and doctors, never admins.
* **Accounts.** Passwords are bcrypt hashes and never leave the server. Login gives the same answer for an unknown email and a wrong password. Login and sign-up are limited to 10 attempts per 15 minutes per IP.
* **Hardening.** Input validated with Zod; security headers (Helmet); CORS allow-list from `CORS_ORIGINS`; one error handler that never returns internal details.
* **Deleting data.** A patient can delete a scan, which also deletes the image file.

---

# API Routes

All routes except sign-up, login and the doctor directory need a login.

## Authentication Routes

```http
POST /api/auth/register   { name, email, password (8+ chars), role: "user" | "doctor" }
POST /api/auth/login      → { token, user }
GET  /api/auth/me         the signed-in user
```

## Scan Routes (patients)

```http
POST   /api/scans/upload        multipart: image + analysis fields
GET    /api/scans               your scans, newest first
GET    /api/scans/latest        your latest scan
GET    /api/scans/:id           one of your scans
GET    /api/scans/:id/image     the image (owner only)
DELETE /api/scans/:id           delete a scan and its image
```

## Appointment Routes

```http
POST   /api/appointments                  book (patients) { doctorId, patientName, email, reason, date, time, allowDoctorToViewScan }
GET    /api/appointments                  your appointments (patients)
GET    /api/appointments/doctor           appointments booked with you (doctors)
DELETE /api/appointments/:id              cancel (the patient, not after completion)
PUT    /api/appointments/:id/status       { status } (the booked doctor)
PUT    /api/appointments/:id/review       { doctorRecommendation } (the booked doctor)
GET    /api/appointments/:id/scan-image   shared scan image (patient and booked doctor, if shared)
```

## Doctor Routes (public)

```http
GET /api/doctors
GET /api/doctors/:id
```

## Tests

```bash
npm test                 # front end (Vitest + React Testing Library)
cd server && npm test    # API (node:test + Supertest against an in-memory MongoDB)
```

GitHub Actions runs lint, both test suites and the build on every pull request.

---

# Application Screenshots

## Dashboard

![Dashboard](./screenshots/dashboard.png)

The dashboard provides quick access to AI scan statistics, health scores, appointments, and recent activity.

---

## Scan Skin Page

![Scan Skin](./screenshots/scan-skin.png)

Users can upload or capture skin images directly from their device and run AI-powered analysis.

---

## AI Scan Result Page

![Scan Result](./screenshots/scan-result.png)

The scan result page displays the predicted skin condition, confidence percentage, severity analysis, AI suggestions, and recommended products.

---

## Dermatologists Page

![Doctors](./screenshots/doctors.png)

Users can browse dermatologist profiles and dynamically book appointments based on doctor availability.

---

## My Appointments Page

![My Appointments](./screenshots/myappointments.png)

Booked appointments are stored in MongoDB and displayed dynamically for the user.

---

# Current Progress

The following modules have been completed successfully:

* MERN Stack setup
* MongoDB Atlas integration
* Authentication system
* JWT login system
* Dynamic appointment booking
* Doctor pages
* TensorFlow.js AI integration
* Image upload backend
* AI scan result page
* MongoDB scan storage
* Responsive UI design
* Dashboard system

---

# Future Improvements

Future enhancements planned for the project include:

* Improved AI model accuracy
* Doctor dashboard
* Scan history analytics
* Real-time notifications
* Email verification
* Video consultation support
* Cloud image storage
* Deployment on Vercel and Render
* Advanced medical AI integration

---

# How this was built

Built by Bharath Gopalsamy. Later improvements (security and privacy hardening, tests and CI) were made with AI pair-programming (Claude Code): Bharath set the requirements, reviewed every pull request and can explain the design. See [DEVLOG.md](DEVLOG.md).

---

# Disclaimer

DermaCure AI is developed for educational and project purposes only. The AI-generated results are not medical diagnoses and should not be considered professional healthcare advice. Users are encouraged to consult certified dermatologists for accurate diagnosis and treatment.

---

# Author

Bharath Gopalsamy
