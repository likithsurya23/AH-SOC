# Cowrie Baseline Deployment

Independent, isolated Cowrie (`cowrie/cowrie:2.6.0`) baseline container for controlled M.Tech evaluation comparisons.

## Security & Isolation
- Pinned image: `cowrie/cowrie:2.6.0`
- Exposed on port `2223` (to avoid conflicting with the primary SSH honeypot on `2222`)
- `cap_drop: [ALL]`, `no-new-privileges:true`, `pids_limit: 128`, `mem_limit: 512m`, `cpus: 0.50`
- Internal isolated Docker network (`internal: true`) with no outbound internet access

## Usage
```powershell
cd D:\Projects\Adaptive-Honeypot\honeypot\cowrie
docker compose up -d
```
