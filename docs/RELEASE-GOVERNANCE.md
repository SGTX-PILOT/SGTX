# SGTX Release Governance & Staging Procedure

**Branch:** `fix/p0-platform-key-ed25519` (commit `a8599c6`)
**Date:** 2026-10-29
**Scope:** COO mandate §5 — establish a documented release-control procedure + staging release candidate + verifier deployment topology.

## 1. Current release-control gap

GitHub reports `main` as **unprotected** (private repo on the free plan — branch protection requires GitHub Pro/Team). Required status-check enforcement is unavailable. The only control currently in place is a workstation-level pre-push hook (`pre-push` shell script) that blocks file deletions and non-fast-forward pushes — but this is local to each developer's machine and trivially bypassed with `--no-verify`.

**Risk:** any collaborator with write access can push directly to `main`, bypassing CI. A green CI run on a feature branch is advisory, not enforced.

## 2. Documented release-control procedure (interim, until branch protection is available)

Until the repository is upgraded to a plan that supports branch protection, the following procedure is the enforceable substitute. It relies on a **two-person rule** + a **protected release-coordinator role**:

### 2.1 Roles
- **Release Coordinator (RC):** a single named individual (currently the COO) who holds the merge button. Only the RC is authorized to merge to `main`.
- **Reviewer:** a second engineer who reviews + approves the PR.
- **Author:** the engineer who wrote the change (cannot merge their own PR).

### 2.2 Procedure for any change destined for `main`
1. **Author** creates a feature branch from `main` (`fix/...` or `feat/...`).
2. **Author** opens a **draft PR** (prevents accidental merge).
3. **Author** marks the PR **ready for review** only when:
   - CI is green on the branch (all 10 jobs, including `integration-services-up`).
   - The change has been validated locally (tests pass, lint clean, typecheck clean).
4. **Reviewer** reviews + approves (code review + security review for crypto/auth changes).
5. **Release Coordinator** verifies:
   - CI green on the branch HEAD.
   - Reviewer approval present.
   - No force-push since approval (compare HEAD SHA).
   - Deployment preconditions met (e.g., prod secrets valid for the change).
6. **RC** merges (squash or merge — consistent choice).
7. **RC** verifies the production deployment post-merge (deployment READY/PROMOTED on the new commit, health endpoint 200).

### 2.3 Hard rules
- **No direct pushes to `main`.** The pre-push hook is the last line of defense; the social rule is the primary control.
- **No `--no-verify` on `main` pushes** except for documented operator-approved cleanup (the prior-session reorganization commit `5d6995c` was such an approved exception).
- **No production secret changes via PR.** Secrets are rotated separately, out-of-band, by the RC.
- **No merge without green CI.** If CI is red or incomplete, the RC does not merge.

### 2.4 Upgrade path (recommended)
- Move the repository to GitHub Team/Pro OR transfer to an organization on a plan with branch protection.
- Enable: required status checks (all 10 CI jobs), required reviews (min 1), require branches up-to-date before merge, restrict pushes to `main` to admins only, dismiss stale reviews on push.
- Once enabled, this documented procedure becomes the enforcement layer and the social rules become defense-in-depth.

## 3. Staging release candidate

**Staging RC tag:** `rc/p0-platform-key-ed25519-v1` — points at commit `a8599c6` on branch `fix/p0-platform-key-ed25519`.

This tag is the immutable, traceable release candidate. It is NOT on `main` and is NOT deployed to production. It exists for:
- Reproducible verification (any environment can check out the tag + run the verification).
- Audit trail (the COO can review the exact code + test evidence at this tag).
- Rollback anchor (if the change is later merged + deployed + found broken, revert to `a7720eb` — the previous known-good main).

## 4. Verifier deployment topology (approved for staging)

The TradeTrust verifier mini-service (`mini-services/tradetrust-verifier/`) must be deployed alongside the application for the TradeTrust integration to be functional in any non-local environment. Currently:
- **Local dev:** running on `127.0.0.1:3005` (verified healthy, hardened).
- **Production (Vercel):** NOT deployed — `SGTX_TRADETRUST_VERIFIER_URL` is absent from Vercel env → the adapter defaults to loopback → verification unavailable → fail-closed UNRESOLVED (safe, but non-functional).

### 4.1 Approved staging topology

The verifier runs as a **separate long-lived process** (not serverless) because it hosts the `@trustvc/trustvc` SDK with native-binary + legacy JSON-LD dependencies that cannot coexist with the Next.js bundle. Approved hosting options:

| Option | Pros | Cons |
|---|---|---|
| Fly.io (recommended) | Persistent process, close to Vercel (low latency), simple deploy | Another vendor |
| Render | Persistent process, simple | Cold starts on free tier |
| Railway | Persistent process | Usage-based pricing |

### 4.2 Deployment artifacts

- `mini-services/tradetrust-verifier/Dockerfile` — container image for the verifier (added on this branch).
- `mini-services/tradetrust-verifier/DEPLOYMENT.md` — deployment guide (already present; documents the topology honestly).

### 4.3 Required environment (staging)

The verifier requires these env vars (provisioned by the operator, not committed):
- `SGTX_TRADETRUST_VERIFIER_SHARED_SECRET` — shared with the SGTX app route (constant-time compared).
- `TRUSTVC_RPC_PROVIDER_URL` — operator-controlled Polygon RPC endpoint (caller-supplied URLs are IGNORED).
- `TRUSTVC_EXPECTED_CHAIN_ID` — `137` (Polygon mainnet).
- `TRUSTVC_EXPECTED_TOKEN_REGISTRY` — `0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0`.
- `TRUSTVC_TRUSTED_ISSUER_DIDS` — `did:web:trustvc.github.io:did:1`.

And on the SGTX app side (Vercel env):
- `SGTX_TRADETRUST_VERIFIER_URL` — the deployed verifier URL (e.g., `https://sgtx-verifier.fly.dev`).
- `SGTX_TRADETRUST_VERIFIER_SHARED_SECRET` — the SAME value as the verifier (both sides compare).

### 4.4 Verification before integration acceptance

Before claiming TradeTrust integration acceptance in staging:
1. Verifier deployed + health endpoint returns 200 (`{"status":"ok","readOnly":true,"authRequired":true,"serverSideRpc":true}`).
2. SGTX app env has `SGTX_TRADETRUST_VERIFIER_URL` pointing to the deployed verifier.
3. POST `/api/sgtx/tradetrust/verify` with a valid access JWT + untampered PromissoryNote fixture → 200 VERIFIED (S1).
4. POST with a tampered fixture → 422 REJECTED (S2).
5. POST without auth → 401.
6. POST with a forged `x-tenant-gtid` header + real token → audit attributes to JWT identity (A9).

### 4.5 What this branch does NOT do

- Does NOT deploy the verifier to external hosting (requires operator approval + secret provisioning — out of scope for this remediation).
- Does NOT change production secrets.
- Does NOT merge to `main` or deploy to production.
- The staging deployment of the verifier is the operator's next step after reviewing this branch.
