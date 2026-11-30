# EnterpriseConnect — Enterprise Communication & Support System

![ASP.NET Core 8](https://img.shields.io/badge/ASP.NET_Core_8-512BD4?style=flat-square&logo=dotnet&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![EF Core](https://img.shields.io/badge/EF_Core-512BD4?style=flat-square&logo=dotnet&logoColor=white)
![SignalR](https://img.shields.io/badge/SignalR-512BD4?style=flat-square&logo=dotnet&logoColor=white)
![YARP Gateway](https://img.shields.io/badge/YARP_API_Gateway-0078D4?style=flat-square)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

**EnterpriseConnect** is an enterprise communication and remote support platform providing real-time chat, voice/video calling, remote support workflows, and an AI-powered document assistant (RAG). The backend is built with **ASP.NET Core 8 Web API** following a **Microservices Architecture** — featuring **5 independent microservices** behind a **YARP API Gateway**, each managing its own **PostgreSQL** database.

### 🔗 Live Deployment & API Documentation
- 🌐 **Live Web Application:** [https://ec.hugonef.id.vn/](https://ec.hugonef.id.vn/)
- 📑 **Centralized Swagger API Docs:** [https://api.hugonef.id.vn/swagger/index.html](https://api.hugonef.id.vn/swagger/index.html)
- 📌 **Status:** Backend Completed & Deployed | Frontend In Progress

---

## 🏗️ System Architecture

Each microservice in `Services/` is structured using **Clean Architecture** and the **CQRS** pattern, sharing common cross-cutting abstractions via `BuildingBlocks/`.

```mermaid
flowchart LR
    Client["FE-EnterpriseConnect\n(Web Client)"] --> Gateway["EnterpriseConnect.ApiGateway\n(YARP Reverse Proxy)\n• Routing & Rate Limiting\n• Correlation ID\n• Centralized Swagger"]
    
    Gateway --> S1["IdentityService\n(JWT, Refresh Token Rotation,\nDynamic RBAC)"]
    Gateway --> S2["MessagingService\n(SignalR Real-Time Chat,\nContent Moderation, Chat RAG)"]
    Gateway --> S3["MediaService\n(File/Document Storage &\nPermission-Based Access)"]
    Gateway --> S4["RemoteService\n(Voice/Video Calls &\nRemote Support Sessions)"]
    Gateway --> S5["AdminService\n(System Administration,\nAudit Logs & Policies)"]

    S1 --> DB1[("PostgreSQL\nIdentity DB")]
    S2 --> DB2[("PostgreSQL\nMessaging DB")]
    S3 --> DB3[("PostgreSQL\nMedia DB")]
    S4 --> DB4[("PostgreSQL\nRemote DB")]
    S5 --> DB5[("PostgreSQL\nAdmin DB")]
```

---

## 📂 Repository Structure

```text
Enterprise-Connect-System/
├── BuildingBlocks/                 # Shared contracts, correlation ID, common abstractions
├── EnterpriseConnect.ApiGateway/   # YARP API Gateway (routing, rate limiting, centralized Swagger)
├── Services/
│   ├── IdentityService/            # Authentication, JWT, Refresh Token Rotation, Dynamic RBAC
│   ├── MessagingService/           # SignalR hubs, messaging, content moderation, AI summaries
│   ├── MediaService/               # Document & media handling, RAG document indexing/search
│   ├── RemoteService/              # Voice/video call signaling & remote support sessions
│   └── AdminService/               # System administration, user/policy management, audit logs
├── FE-EnterpriseConnect/           # Frontend web application client
├── Tests/                          # Automated unit & integration tests
├── deploy/                         # Deployment configurations & Docker setup
├── Docs/                           # Architecture & system documentation
└── EnterpriseConnect.slnx          # .NET Solution file
```

---

## ✨ Key Backend Implementations

### 1. Microservices & YARP API Gateway
- Built **5 independent services** (`IdentityService`, `MessagingService`, `MediaService`, `RemoteService`, `AdminService`) using **Clean Architecture** and **CQRS**, each connected to its own **PostgreSQL** database via **EF Core**.
- Configured **YARP API Gateway** (`EnterpriseConnect.ApiGateway`) as the unified entry point for request routing, rate limiting, **Correlation ID** tracing across services, and centralized **Swagger UI** documentation.

### 2. Authentication, Security & Dynamic RBAC
- **JWT & Refresh Token Rotation:** Issues short-lived JWT access tokens paired with rotating refresh tokens.
- **Revoked Token Reuse Detection:** Detects if a previously rotated/revoked refresh token is reused and immediately revokes all active sessions across all user devices.
- **Dynamic RBAC:** Implemented a custom `IAuthorizationPolicyProvider` in ASP.NET Core to evaluate role and permission policies dynamically at runtime.

### 3. Real-Time Chat & Content Moderation
- Built real-time communication features using **SignalR** including instant messaging, typing status indicators, message reactions, and pinned messages.
- Integrated dual-layer **Content Moderation** combining **Regex rules** and **LLM analysis** to detect harmful content and record structured security audit logs.

### 4. AI Document Assistant (Permission-Based RAG)
- Implemented a **Retrieval-Augmented Generation (RAG)** document search system that respects user role permissions before retrieving internal files.
- Returns answers accompanied by explicit **source document references**.
- Added **AI Chat Summaries** to summarize long discussion threads into key points, decisions, and actionable tasks.

---

## 🚀 Getting Started Locally

### Prerequisites
- [.NET 8.0 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
- [PostgreSQL 15+](https://www.postgresql.org/) & [Docker](https://www.docker.com/)

### Setup & Run
1. **Clone the repository:**
   ```bash
   git clone https://github.com/duydien3504/Enterprise-Connect-System.git
   cd Enterprise-Connect-System
   ```
2. **Configure environment variables / connection strings:**
   - Update PostgreSQL connection strings, JWT keys, and LLM provider settings in each service's configuration or environment files under `deploy/`.
3. **Build and run the solution:**
   ```bash
   dotnet restore EnterpriseConnect.slnx
   dotnet build EnterpriseConnect.slnx
   ```
4. **Access the API Gateway:**
   - Open the centralized Swagger UI locally or inspect the live environment at [https://api.hugonef.id.vn/swagger/index.html](https://api.hugonef.id.vn/swagger/index.html).

---

## 📬 Contact
- **Author:** Hồng Duy Điền ([github.com/duydien3504](https://github.com/duydien3504))
- **Email:** [duydien3504@gmail.com](mailto:duydien3504@gmail.com)
