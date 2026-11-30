# EnterpriseConnect — Internal Communication & Support System

![ASP.NET Core 8](https://img.shields.io/badge/ASP.NET_Core_8-512BD4?style=flat-square&logo=dotnet&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![EF Core](https://img.shields.io/badge/EF_Core-512BD4?style=flat-square&logo=dotnet&logoColor=white)
![SignalR](https://img.shields.io/badge/SignalR-512BD4?style=flat-square&logo=dotnet&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

An academic/personal project building an enterprise platform for real-time chat, voice/video calls, remote support, and document search. Built to practice **ASP.NET Core 8 Web API**, **Microservices basics**, **EF Core**, and **PostgreSQL**.

- 🌐 **Live Web Demo:** [https://ec.hugonef.id.vn/](https://ec.hugonef.id.vn/)
- 📑 **Swagger API Docs:** [https://api.hugonef.id.vn/swagger/index.html](https://api.hugonef.id.vn/swagger/index.html)

---

## 🏗️ System Overview

```mermaid
flowchart LR
    Client["FE-EnterpriseConnect"] --> Gateway["YARP API Gateway\n(Routing, Rate Limit, Swagger)"]
    Gateway --> S1["IdentityService"]
    Gateway --> S2["MessagingService"]
    Gateway --> S3["MediaService"]
    Gateway --> S4["RemoteService"]
    Gateway --> S5["AdminService"]
```

### 📂 Folder Structure
```text
Enterprise-Connect-System/
├── BuildingBlocks/                 # Shared helpers & Correlation ID
├── EnterpriseConnect.ApiGateway/   # YARP API Gateway & Centralized Swagger
├── Services/                       # 5 services (each with its own PostgreSQL DB)
│   ├── IdentityService/            # JWT, Refresh Token Rotation, RBAC
│   ├── MessagingService/           # SignalR chat, content filtering, chat summaries
│   ├── MediaService/               # File storage & RAG document search
│   ├── RemoteService/              # Voice/video call signaling & remote support
│   └── AdminService/               # User/policy management & audit logs
├── FE-EnterpriseConnect/           # Frontend client
└── deploy/                         # Docker & deployment configs
```

---

## ✨ Key Features Practiced

- **Microservices & API Gateway:** 5 services organized with Clean Architecture & CQRS basics behind **YARP API Gateway** (routing, rate limiting, Correlation ID, centralized Swagger).
- **Authentication & Authorization:** JWT authentication, Refresh Token Rotation (with revoked token reuse detection), and role/permission checks via custom Authorization Policy Provider.
- **Real-Time Messaging:** **SignalR** hubs for chat, typing status, reactions, and message pinning, with basic content moderation (Regex + LLM) and audit logging.
- **Document Search (RAG):** Permission-checked document lookup returning answers with source references and chat thread summaries.

---

## 🚀 Run Locally

```bash
git clone https://github.com/duydien3504/Enterprise-Connect-System.git
cd Enterprise-Connect-System
dotnet restore EnterpriseConnect.slnx
dotnet build EnterpriseConnect.slnx
```
*(Configure PostgreSQL connection strings & JWT settings in `appsettings.Development.json` or `deploy/` before running).*
