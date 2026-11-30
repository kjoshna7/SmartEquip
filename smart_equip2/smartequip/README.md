# SmartEquip 🌾 - Agricultural Equipment Rental and Purchase Platform

SmartEquip is a modern full-stack web application designed to help farmers and agricultural businesses discover agricultural equipment available for rent or purchase. The platform provides equipment listings, search and filtering, technical equipment details, rental and purchase enquiries, and a robust FastAPI backend API connected to SQLite.

---

## 📌 Table of Contents
- [Project Overview](#-project-overview)
- [Objectives](#-objectives)
- [Features](#-features)
- [Technology Stack](#️-technology-stack)
- [Project Structure](#-project-structure)
- [System Requirements](#-system-requirements)
- [Installation and Setup](#-installation-and-setup)
- [Running the Application](#️-running-the-application)
- [API Endpoints](#-api-endpoints)
- [Database](#-database)
- [Application Workflow](#-application-workflow)
- [Troubleshooting](#-troubleshooting)
- [Author & License](#-author--license)

---

## 🌱 Project Overview
Agriculture plays an essential role in the economy, but purchasing expensive agricultural machinery (such as tractors, harvesters, and rotavators) can be difficult for many farmers. **SmartEquip** makes agricultural equipment accessible by providing a platform where users can explore machinery, view transparent rental and purchase prices, and submit direct enquiries.

The application uses a **React + TypeScript + Vite** frontend, a **Python FastAPI** backend, and an **SQLite** database.

---

## 🎯 Objectives
- Provide a simple, intuitive platform to discover agricultural machinery.
- Allow users to search and filter equipment listings by category, keywords, or location.
- Display comprehensive equipment descriptions, locations, daily rental rates, and purchase prices.
- Enable users to submit rental or purchase enquiries with real-time cost estimation.
- Store equipment information and user enquiries persistently in an SQLite database.
- Provide a responsive and visually appealing user interface across mobile and desktop devices.

---

## ✨ Features

### User Interface (React + TypeScript)
- **Home Page**: Introduces the SmartEquip platform, hero banner with instant search, category shortcuts, featured machinery, step-by-step workflow, and platform benefits.
- **Equipment Catalogue**: Comprehensive equipment browser with:
  - Live text search (by name, description, location)
  - Category pill filter (Tractor, Harvester, Power tiller, Seed drill, Rotavator, Sprayer, Mini tractor, Water pump)
  - Sorting options (Price: Low to High, High to Low, Name)
  - Result count indicators and reset filter button
- **Equipment Details Page**:
  - High-resolution imagery
  - Technical specifications (engine power, fuel capacity, transmission, condition)
  - Owner verification status and custodian contact info
  - Sticky interactive enquiry form with live rental cost calculation
- **Availability Calendar**: Equipment owners can mark date ranges booked or available from their dashboard; rental requests cannot overlap booked dates or active rental requests.
- **Booking Workflow**: Owners can accept or decline requests, or propose alternative rental dates. Farmers can confirm or decline proposals, and cancel requests before dispatch. Booking status changes are timestamped and recorded in an update history.
- **Equipment Owner Marketplace**: Owners can submit Aadhaar, PAN, or farm-registration proof for administrator review; public listings show the actual verification status; owners can create, edit, pause, and remove listings; upload multiple public listing photos and private inspection documents; set date-based rental prices; track booking performance and ratings; maintain service histories; and manually record received payments for completed bookings. Lender accounts manage their own equipment and incoming requests; only renter/farmer accounts can submit rental or purchase requests.
- **Administration Console**: Provisioned administrators can verify farmer/owner accounts, block or reactivate users, review owner documents and listing submissions, manage complaints and booking disputes, maintain equipment categories, and view reported revenue, rental summaries, and village-wise demand.
- **Live Backend Status Indicator**: Header pill displays connection status with FastAPI (`API Connected` / `Local Mode`).

### Backend (Python FastAPI)
- **RESTful API**: Fast and asynchronous endpoints built with FastAPI.
- **SQLite Database**: Persistent relational storage (`smartequip.db`).
- **Auto-Initialization & Demo Seeding**: Tables are initialized on startup; demo users and machinery are seeded only when `APP_ENV=development` or `APP_ENV=test`.
- **Input Validation**: Strict request validation using Pydantic schemas.
- **Automatic Swagger UI Docs**: Interactive API documentation available at `http://127.0.0.1:8000/docs`.
- **Owner Operations**: Authenticated owner APIs manage listing lifecycle, private verification submissions, seasonal rates, inspection records, and maintenance history. Administrator-only endpoints review owner submissions.
- **Administrative Controls**: New and edited listings remain hidden until approval. Administrator endpoints manage account and listing verification, account access, complaints, disputes, categories, operational summaries, and date-filtered reports.
- **Email OTP Verification and Password Recovery**: New renter and lender accounts must verify their email before signing in, and users can reset forgotten passwords using an email OTP. OTP emails include a branded HTML template and a plain-text fallback. OTPs expire after 10 minutes, are invalidated after five incorrect attempts, and requests are limited to five per email every 15 minutes. Development mode sends email when SMTP is configured and otherwise returns the code in the API response; tests never send real email. Other environments must configure SMTP (`SMTP_HOST`, `SMTP_FROM`, and, when required, `SMTP_PORT`, `SMTP_USERNAME`, and `SMTP_PASSWORD`) to deliver verification emails.

Verification files are stored separately from public listing uploads and are served only through authenticated owner/administrator endpoints. The app does not collect Aadhaar or PAN numbers as text. Payment entries are manually entered by owners and are not confirmed by a payment provider. This local-development workflow is not a substitute for a production identity-verification provider or a production data-retention/security policy.

To create an administrator for a local database, run `python provision_admin.py` from the `backend` directory. The command creates a new administrator using a password entered in the terminal; there is no seeded administrator account or administrator demo login. Administrators sign in through the standard email/password form. Demo login is disabled unless `APP_ENV` is explicitly set to `development` or `test`; production startup also deactivates legacy accounts that still use the known demo credentials.

To change an existing administrator's login email in the local database, run `python change_admin_email.py` from the `backend` directory after starting the backend once. The command prompts for the current email and new email, updates the account in place, and leaves its password unchanged.

If the email already belongs to an existing account and that account should become an administrator, run `python promote_admin.py` from the `backend` directory. This preserves the account and its linked records, keeps its existing password, and leaves the current administrator account unchanged. The promoted account signs in with its existing password.

After signing in with a provisioned administrator account, open `/admin` to review accounts and owner documents, approve listings, manage complaints and disputes, update categories, and view reports. Newly created or edited listings stay out of public search until approved. Owner-entered payment records are reported as reported revenue and are not independently verified.

---

## 🛠️ Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18 & TypeScript | Component-based, type-safe UI |
| **Build Tool** | Vite | Lightning-fast development & bundling |
| **Routing** | React Router v6 | Client-side navigation & deep linking |
| **Icons** | Lucide React | Modern, clean vector iconography |
| **Styling** | Custom CSS3 | Modern agricultural design system, responsive grids |
| **Backend** | Python 3.10+ / FastAPI | High-performance asynchronous REST API |
| **Server** | Uvicorn | ASGI web server |
| **Database** | SQLite3 | Embedded persistent database |
| **Validation** | Pydantic v2 | Request/response schema validation |

### Development Tools

| Tool | Purpose |
| :--- | :--- |
| **Visual Studio Code** | Source-code editing and project development |
| **Git & GitHub** | Version control and source-code hosting |
| **Node.js & npm** | Frontend runtime and package management |
| **Python virtual environment & pip** | Isolated backend dependencies |
| **TypeScript compiler & Vite** | Frontend type-checking, development server, and production builds |
| **FastAPI Swagger UI** | Interactive backend API exploration and testing |
| **Web browser developer tools** | Frontend debugging and responsive checks |

### Hardware Requirements and Use

- A laptop, desktop, or smartphone with a modern web browser can access SmartEquip; no special hardware is required to run the application.
- A device camera is optional and can be used to capture equipment photos from the owner dashboard.
- Tractors, harvesters, tillers, and other agricultural machinery are the physical assets listed and coordinated through the marketplace.
- The application does not currently connect to machinery sensors, GPS trackers, or other IoT devices. Dispatch and availability are managed through the web application.

---

## 📁 Project Structure

```text
SmartEquip/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── EquipmentCard.tsx   # Reusable equipment display card
│   │   │   ├── Navbar.tsx          # Navigation bar with API status badge
│   │   │   └── Footer.tsx          # Platform footer & contact details
│   │   ├── data/
│   │   │   └── equipment.ts        # Seed data & categories definition
│   │   ├── pages/
│   │   │   ├── Home.tsx            # Landing & platform discovery page
│   │   │   ├── Equipment.tsx       # Search & catalogue filtering page
│   │   │   └── EquipmentDetails.tsx# Machinery details & enquiry booking
│   │   ├── api.ts                  # Backend API client with local fallback
│   │   ├── types.ts                # TypeScript interfaces
│   │   ├── App.tsx                 # App layout & route definitions
│   │   ├── main.tsx                # React DOM entry point
│   │   └── index.css               # Agricultural design system CSS
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── backend/
│   ├── main.py                     # FastAPI application & SQLite database
│   ├── test_api.py                 # Backend verification test suite
│   ├── smartequip.db               # SQLite database file
│   ├── requirements.txt            # Python dependencies
│   └── .venv/                      # Python virtual environment
├── README.md
└── .gitignore
```

---

## 💻 System Requirements
Before running the project, ensure you have installed:
- **Node.js** (v18 or later) & **npm**
- **Python** (v3.10 or later)
- Modern web browser (Chrome, Edge, Firefox, Safari)

Verify your installations:
```bash
node --version
npm --version
python --version
```

---

## 🚀 Installation and Setup

### Step 1: Open the Project Directory
Navigate to the root directory where SmartEquip is located:
```bash
cd SmartEquip
```

### Step 2: Set up the Backend
Open a terminal for the backend:
```bash
cd backend
python -m venv .venv

# On Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# (If execution policy blocks activation: Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass)

# On macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

### Step 3: Set up the Frontend
Open a second terminal for the frontend:
```bash
cd frontend
npm install
```

---

## ▶️ Running the Application

SmartEquip runs with the backend and frontend in separate terminals:

### Terminal 1: Start the Backend (FastAPI)
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
$env:APP_ENV = "development"
python -m uvicorn main:app --reload --port 8000
```
- **API Base URL**: `http://127.0.0.1:8000`
- **Interactive Swagger Docs**: `http://127.0.0.1:8000/docs`
- **Health Check**: `http://127.0.0.1:8000/api/health`

### Terminal 2: Start the Frontend (Vite + React)
```bash
cd frontend
npm run dev
```
Open the URL shown in your terminal (typically `http://localhost:5173` or `http://localhost:5174`).

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/` | API welcome & index information |
| `GET` | `/api/health` | Health check & SQLite equipment count |
| `GET` | `/api/categories` | Retrieves distinct machinery categories |
| `GET` | `/api/equipment` | Retrieves equipment listings (supports `q`, `category`, and `sort`) |
| `GET` | `/api/equipment/{id}`| Retrieves details for a single machinery item |
| `GET` | `/api/equipment/{id}/availability` | Retrieves dates that are booked or held by active rental requests |
| `PUT` | `/api/equipment/{id}/availability` | Lets the equipment owner mark a date range booked or available |
| `GET` | `/api/owner/equipment` | Retrieves the signed-in owner's active and paused listings |
| `GET` / `POST` | `/api/owner/verification` | Retrieves or submits owner verification status and proof |
| `GET` | `/api/admin/owner-verifications` | Lists pending verification submissions for administrators |
| `POST` | `/api/admin/owner-verifications/{id}/review` | Approves or rejects an owner verification submission |
| `GET` / `PATCH` | `/api/admin/users` and `/api/admin/users/{id}/verification` | Lists accounts and records farmer/owner verification decisions |
| `PATCH` | `/api/admin/users/{id}/status` | Blocks or reactivates an account |
| `GET` / `PATCH` | `/api/admin/listings` and `/api/admin/listings/{id}/review` | Reviews and approves or rejects equipment listings |
| `POST` | `/api/complaints` | Submits a complaint for an authenticated account |
| `GET` / `PATCH` | `/api/admin/complaints` and `/api/admin/complaints/{id}` | Reviews and resolves complaints |
| `GET` / `POST` / `PATCH` | `/api/admin/disputes` and `/api/admin/disputes/{id}` | Opens and manages booking disputes |
| `GET` / `POST` / `PATCH` | `/api/admin/categories` and `/api/admin/categories/{id}/status` | Adds, deactivates, or reactivates equipment categories |
| `GET` | `/api/admin/reports` and `/api/admin/analytics/villages` | Retrieves revenue/rental summaries and village demand |
| `GET` | `/api/owner/insights` | Retrieves listing, booking, estimated completed value, recorded payments, and rating statistics |
| `GET` / `POST` | `/api/owner/payments` | Lists owner-entered payment records and records payments against completed bookings |
| `DELETE` | `/api/owner/payments/{payment_id}` | Removes an owner’s payment record |
| `GET` / `POST` | `/api/owner/equipment/{id}/media` | Lists or uploads equipment photos and private inspection documents |
| `GET` / `POST` | `/api/owner/equipment/{id}/seasonal-rates` | Lists or creates date-based rental prices |
| `GET` / `POST` | `/api/owner/equipment/{id}/maintenance` | Lists or adds maintenance history |
| `POST`| `/api/enquiries` | Submits a rental or purchase enquiry with cost calculation |
| `GET` | `/api/enquiries` | Retrieves all registered enquiries (for review) |
| `POST` | `/api/enquiries/{id}/workflow` | Applies owner/renter booking actions and records status history |

### Enquiry Examples

#### Rental Enquiry
```json
POST /api/enquiries
Content-Type: application/json

{
  "equipment_id": 1,
  "request_type": "Rental",
  "customer_name": "Ramesh Kumar",
  "phone": "9876543210",
  "start_date": "2027-02-15",
  "rental_days": 4
}
```

#### Purchase Enquiry
```json
POST /api/enquiries
Content-Type: application/json

{
  "equipment_id": 1,
  "request_type": "Purchase",
  "customer_name": "Suresh Patel",
  "phone": "9811122233"
}
```

---

## 🗄️ Database
SmartEquip stores data in SQLite at `backend/smartequip.db`.
The application automatically creates and manages two tables:
1. **`equipment`**: Stores machinery specifications, categories, rental rates, purchase prices, locations, and custodian contact information.
2. **`enquiries`**: Stores farmer submissions, enquiry type (`Rental` or `Purchase`), requested start dates, durations, and calculated estimated costs.
3. **Owner marketplace tables**: Store verification status and private-file references, listing media references, seasonal prices, and equipment maintenance records. Uploaded verification and inspection files are kept under the ignored `backend/private_uploads/` directory, not the public `/uploads` directory.

---

## 🧰 Troubleshooting

- **CORS Error**: The backend includes wildcard CORS origins `allow_origins=["*"]` to ensure compatibility regardless of which port Vite chooses (`5173`, `5174`, `5175`, etc.).
- **Backend Offline / Fallback**: Equipment browsing can use local demo data and show `Local Mode` in the header badge. The Copilot requires the FastAPI backend; without a Gemini key, it still gives question-specific responses from the local inventory. Add a Gemini key using the key icon in the Copilot for generated AI responses.
- **Port Conflicts**: If port 8000 is occupied, you can launch Uvicorn on another port (e.g. `--port 8080`) and update `API_BASE` in `frontend/src/api.ts`.

---

## 👩‍💻 Author & License
- **Project**: SmartEquip 🌾
- **Domain**: Agriculture & Agricultural Machinery Access
- **License**: Educational and Academic Demonstration
