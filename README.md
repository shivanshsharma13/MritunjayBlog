# Mritunjay Blog

A cloud-native blog platform for Hindi poet and writer Mritunjay.
Built with Next.js + Supabase, deployed on Kubernetes with a full open-source observability stack.

## Tech Stack

- **Frontend** — Next.js 16, Tailwind CSS, Framer Motion
- **Database** — Supabase (Postgres + Storage + Auth)
- **Editor** — Quill rich text editor with image upload
- **Container** — Docker (multi-stage build)
- **Orchestration** — Kubernetes (K3s on Hetzner)
- **Virtual Clusters** — vCluster by Loft Labs
- **IaC** — Terraform
- **GitOps** — Argo CD
- **Observability** — OpenTelemetry + Grafana + Loki
- **Workflows** — Kestra

## Progress

### ✅ Done
- [x] Next.js app with Hindi blog UI
- [x] Supabase schema + migrations
- [x] Rich text editor (Quill) with image upload
- [x] Admin panel (create, edit, publish, delete, feature posts)
- [x] Blog listing with search, categories, pagination
- [x] Individual post page with likes + comments
- [x] About page
- [x] Blogger to Supabase migration script
- [x] Posts migrated from Blogger
- [x] Docker multi-stage build
- [x] Image pushed to Docker Hub

### 🚧 Left To Do
- [ ] Terraform — provision Hetzner VPS
- [ ] K3s — manual Kubernetes install on VPS
- [ ] vCluster — virtual cluster on top of K3s
- [ ] Deploy app to Kubernetes
- [ ] Argo CD — GitOps auto deploy from GitHub
- [ ] OpenTelemetry — instrument Next.js app
- [ ] Grafana + Loki — dashboards and log aggregation
- [ ] Kestra — post publish workflow
- [ ] Custom domain pointing to VPS

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`

## Environment Variables

Copy `.env.example` to `.env.local` and fill values:'


## Docker

```bash
# Build
docker build \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=your_url \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key \
  -t mritunjay-blog:latest .

# Run
docker run -p 3000:3000 \
  -e SUPABASE_SERVICE_ROLE_KEY=your_service_role_key \
  mritunjay-blog:latest
```

## Architecture

GitHub (source of truth)
│
▼
Docker Hub (container registry)
│
▼
Hetzner VPS (Terraform provisioned)
│
K3s host cluster
│
vCluster (virtual K8s cluster)
│
├── Next.js app (Kubernetes deployment)
├── Argo CD (watches GitHub, auto deploys)
├── Grafana + Loki (logs + dashboards)
├── OpenTelemetry collector
└── Kestra (workflow orchestration)

## Blog Post

This project is documented as a detailed blog post covering every tool,
why it was chosen, and what problem it solves.