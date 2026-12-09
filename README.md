<p align="center">
  <a href="https://d248st025veyuf.cloudfront.net/">
    <img width="20%" src="./frontend/public/brand/logo.svg" alt="PulseGrid logo">
  </a>
</p>

<h1 align="center">PulseGrid</h1>

<p align="center">
  PulseGrid is a real-time uptime dashboard that checks the availability of 63 websites across eight categories. It shows which monitored endpoints are reachable, when an outage began, and which incidents have resolved.
</p>

<p align="center">
  <a href="https://d248st025veyuf.cloudfront.net/">Live Dashboard</a>
</p>

![Live PulseGrid dashboard showing the status summary and services grouped by category in a weighted treemap](docs/images/dashboard.png)

<details>
<summary><strong>Table of Contents</strong></summary>

- [Running Locally](#running-locally)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [System Architecture](#system-architecture)
  - [How It Works](#how-it-works)
  - [Backend architecture](#backend-architecture)
  - [AWS infrastructure](#aws-infrastructure)
- [Engineering Decisions](#engineering-decisions)
  - [In-process worker pool vs. an external queue](#in-process-worker-pool-vs-an-external-queue)
  - [REST + SSE vs. WebSockets](#rest--sse-vs-websockets)
  - [SQLite vs. managed PostgreSQL](#sqlite-vs-managed-postgresql)
  - [Consecutive-failure thresholds](#consecutive-failure-thresholds)
- [Testing & Performance](#testing--performance)
  - [Automated Testing](#automated-testing)
  - [Performance Benchmarks](#performance-benchmarks)
  - [Continuous Integration](#continuous-integration)
- [Notes & Limitations](#notes--limitations)
- [License](#license)

</details>

## Running Locally

With Docker and Docker Compose installed, start the application from the repository root:

```sh
docker compose up --build
```

Open the dashboard at http://localhost:5174.

To stop the application, run:

```sh
docker compose down
```

SQLite migrations run automatically on startup, and a named Docker volume preserves the database between runs.

## Features

- **Concurrent HTTP monitoring.** Four workers check configured HTTP endpoints with a 10-second request timeout. The scheduler staggers checks across a 15-second interval, using bounded concurrency to control resource usage.
- **Outage and recovery detection.** Consecutive observations determine whether a website is `UP`, `DOWN`, or `UNKNOWN`, reducing false-positive outages caused by temporary network issues.
- **Automated incident tracking.** Confirmed outages automatically open incidents, while recoveries resolve them. Incident history is persisted in SQLite, with open incidents restored after backend restarts.
- **Real-time status updates.** Server-Sent Events (SSE) deliver status changes and incident updates without page refreshes. The frontend handles reconnections and synchronizes its state with REST snapshots.
- **Interactive treemap dashboard.** A stock-market-inspired treemap visualizes the availability of 63 websites across eight categories. Users can search websites, inspect their status and incident history, and switch between light and dark themes.

## Tech Stack

| Responsibility | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Go, chi |
| Database | SQLite, Goose |
| Infrastructure | AWS (CloudFront, S3, EC2, EBS, ECR, Systems Manager), Terraform |
| Deployment | Docker, Caddy, GitHub Actions |
| Testing | Go testing, Vitest, React Testing Library |

## System Architecture

### How It Works

1. **Schedule health checks.** The Go backend periodically schedules HTTP checks against configured website endpoints and runs them through a bounded worker pool.
2. **Evaluate results and track incidents.** The backend saves each check result in SQLite before evaluating it to update the website’s status. Confirmed outages open incidents, and recoveries resolve them.
3. **Deliver status updates.** REST APIs provide status and incident snapshots, while Server-Sent Events (SSE) deliver changes to connected clients.
4. **Update the dashboard.** React reconciles incoming events with its current state and updates the treemap and incident information without a page refresh.

### Backend architecture

```mermaid
---
config:
  layout: dagre
  htmlLabels: false
  flowchart:
    curve: linear
    nodeSpacing: 12
    rankSpacing: 12
    padding: 5
    wrappingWidth: 116
    minNodeWidth: 0
---
flowchart TB
    subgraph mon["Monitoring"]
        direction LR
        catalogue["Enabled service<br/>catalogue"] --> scheduler["Staggered<br/>scheduler"] --> workers["Bounded queue<br/>4 HTTP workers"]
        workers -->|HTTP GET| endpoints["Monitored<br/>endpoints"]
        endpoints -->|Response| workers
    end

    subgraph processing["Processing & Persistence"]
        direction LR
        save["1. Save<br/>raw check"] --> tracker["2. Classify and<br/>update status tracker"] --> incident["3. Process incident<br/>Persist any change"]
        save --> db[("SQLite")]
        incident --> db
    end

    subgraph delivery["API & Real-Time Delivery"]
        direction TB
        statusAPI["Status REST API<br/>Catalogue + tracker"] --> browser["React client"]
        broker["In-process event broker"] --> sse["HTTP SSE endpoint<br/>/api/v1/events"] -->|SSE| browser
        incidentAPI["Incidents REST API<br/>SQLite history"] --> browser
    end

    mon -->|Check results| processing
    processing -->|Publish changes| delivery
```

A single consumer processes check results sequentially. It persists incident transitions before publishing events and publishes the status event first when both apply. The event broker disconnects SSE subscribers whose buffers fill so the monitoring pipeline can continue. On restart, the backend restores open incidents from SQLite and initializes current service statuses to `UNKNOWN`.

[Result processing](backend/internal/app/monitoring.go) · [Event broker](backend/internal/event/broker.go)

### AWS infrastructure

![Production architecture showing CloudFront routing browser requests to S3 or EC2, and GitHub Actions publishing frontend assets and deploying the backend through ECR and Systems Manager](docs/images/aws-architecture.svg)

CloudFront signs requests to the private S3 origin and forwards uncached `/api/*` requests, including SSE, to EC2 over HTTPS. Caddy verifies the shared-secret header and strips it before proxying. SQLite data persists across container replacements on a dedicated encrypted EBS volume. When enabled, GitHub Actions publishes validated frontend builds to S3, invalidates CloudFront, and deploys verified ARM64 images from ECR by digest through a restricted Systems Manager command.

[CloudFront configuration](infra/production/cloudfront.tf) · [Container configuration](infra/runtime/compose.yaml)

## Engineering Decisions

### In-process worker pool vs. an external queue

A bounded Go worker pool fits a fixed catalogue of recurring checks. The scheduler distributes work across each interval, limits how long it waits for queue capacity, and skips missed checks to prioritize fresh observations. This avoids the operational complexity of an external message broker, but queued work is held in memory and lost on restart. An external broker could become useful if monitoring jobs required durable delivery or coordination across multiple worker instances.

### REST + SSE vs. WebSockets

The browser retrieves initial status and incident snapshots through REST APIs, while Server-Sent Events (SSE) stream subsequent updates. To prevent inconsistencies, the frontend buffers events during snapshot requests and reconciles them using observation timestamps and incident identities. It also fetches fresh snapshots after reconnecting. SSE provides a simpler communication model for one-way updates, while WebSockets would become more attractive if the application required continuous bidirectional communication.

### SQLite vs. managed PostgreSQL

SQLite stores monitoring results and incident history on an attached Amazon EBS volume, using write-ahead logging (WAL) to support concurrent reads and Goose for database migrations. This avoids the cost and operational overhead of running a separate database service. However, SQLite serializes writes and relies on a single-host storage architecture. A distributed deployment requiring concurrent writers, independent database scaling, or managed high availability would make PostgreSQL a stronger alternative.

### Consecutive-failure thresholds

PulseGrid uses consecutive-observation thresholds instead of treating every failed HTTP check as an outage. This reduces false-positive incidents caused by temporary network issues or intermittent server errors. The tradeoff is slower outage and recovery detection, since multiple observations are required before certain status changes. These thresholds could be adjusted for websites requiring faster detection.

## Testing & Performance

### Automated Testing

Go tests cover worker pool backpressure and cancellation, incident persistence and restart recovery, publication order, and stalled SSE clients. Frontend tests cover REST and SSE reconciliation, duplicate and out-of-order events, and state resynchronisation after reconnecting. Dashboard integration tests also verify that service status remains visible when the incident API fails.

[Backend pipeline tests](backend/internal/app/monitoring_persistence_test.go) · [SSE handler tests](backend/internal/httpapi/events_test.go) · [Frontend reconciliation tests](frontend/src/data/live/coordinator.test.ts)

### Performance Benchmarks

A separate ARM64 EC2 load generator in AWS Sydney (`ap-southeast-2`) established HTTP/2 SSE connections through CloudFront to the production Go backend running on an EC2 `t4g.small` instance. The 15-minute measurement window followed a 60-second connection ramp-up.

| Metric | Result |
| --- | --- |
| Concurrent SSE streams sustained | 4,000 |
| Measurement window | 15 minutes |
| Unexpected disconnections | 0 |
| Connection failures, stream errors or idle timeouts | 0 |
| Heartbeats received | 247,084 total, including 240,000 during measurement |
| Data events received | 8,000 during measurement |

These results demonstrate SSE connection stability under the tested workload, rather than the system's maximum capacity.

### Continuous Integration

GitHub Actions checks Go formatting and module integrity, runs vet and tests with and without the race detector, and compiles the backend. The frontend workflow runs linting, TypeScript checks, Vitest and a production build.

[Backend CI](.github/workflows/backend-ci.yml) · [Frontend CI](.github/workflows/frontend-ci.yml)

## Notes & Limitations

- **Single-region monitoring.** Health checks originate from a single AWS EC2 instance in Sydney (`ap-southeast-2`). Regional network issues or routing differences may affect the reported status, so results do not necessarily reflect a website's availability worldwide.

- **HTTP endpoint availability.** PulseGrid monitors configured HTTP endpoints rather than every feature of a website. A successful response does not guarantee that the entire website is functioning correctly, and reported statuses may differ from official service status pages.

## License

This project is licensed under the [MIT License](LICENSE).
