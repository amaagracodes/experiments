# CAL: Computerized Adaptive Learning

An open-source workspace for simulating learners and running reinforcement-learning
experiments on adaptive learning experiences.

Status: initial scaffold. The backend and frontend run and talk to each other.
There is no simulation, environment or policy logic yet.

## Layout
```
CAL/
├── backend/    Python (FastAPI) API; research code will live in backend/cal/
└── frontend/   Next.js simulator UI
```

## Quick start
Requirements: Python 3.11+, Node 20+.

Backend (http://localhost:8100):
```
cd backend
python3 -m venv .venv
.venv/bin/pip install -e .
.venv/bin/uvicorn cal.api:app --reload --port 8100
```

Frontend (http://localhost:3100):
```
cd frontend
npm install
npm run dev
```
The frontend proxies `/api/*` to the backend (`BACKEND_URL`, default `http://127.0.0.1:8100`).

## API
| Method | Path          | Description             |
|--------|---------------|-------------------------|
| GET    | `/api/health` | Liveness check          |
| GET    | `/api/info`   | Name and version        |

## Contributing
See [CONTRIBUTING.md](CONTRIBUTING.md).

## License
MIT. See the repository [LICENSE](../LICENSE).
