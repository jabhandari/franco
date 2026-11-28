# Self-hosted GitHub Actions runners

Franco keeps GitHub Actions as the orchestrator, but moves the heavy
integration and E2E jobs to two free Oracle Cloud ARM VMs — one registered by
Juhi and one by Samyak. GitHub-hosted Ubuntu still runs the fast gate and is
the one-variable fallback for every heavy job.

```text
Pull request / push to main
        |
        v
   GitHub Actions
        |
        +-- fast --------------------> GitHub-hosted Ubuntu
        |
        +-- integration A ----------> CI_HEAVY_A runner
        |                              Docker -> Postgres 17 service
        +-- integration B ----------> CI_HEAVY_B runner
        |                              Docker -> Postgres 17 service
        +-- E2E shards (opt-in) ----> vm-juhi + vm-samyak
```

No real application secrets are used by the heavy test jobs: Franco's APIs
are real and local to the job, while paid/token-based providers stay mocked.

### Disk vs RAM

The A1 free VM has 2 OCPU and 12 GB RAM. RAM needs no cleanup — it is
released when jobs end. Disk is different: the free block-storage allowance
is about 200 GB in total, and Oracle does not clean it for you. Docker
images, stopped containers, and unused volumes accumulate even though the
runner wipes each job's workspace itself when the job finishes. The
installer therefore enables a weekly systemd timer that runs
`docker system prune -af --volumes` and deletes runner `_diag` log files
older than 14 days.

## 1. Each person creates their own Oracle account

Each person signs up separately, with their own Oracle Cloud account. Do not
create multiple accounts for one person.

1. Go to Oracle Cloud Free Tier and create the account.
2. Complete identity verification. The card is used for verification; Always
   Free resources are not charged. Do not upgrade to Pay As You Go for this
   setup.
3. **Choose the home region deliberately — it is permanent for the account
   and Always Free resources live there.**
   - First choice: **Canada Southeast (Toronto)**.
   - If Toronto A1 capacity is unavailable when provisioning, the fallback
     home region is **US East (Ashburn)**. Decide this at signup time; do not
     assume the home region can be changed later.
4. Confirm the tenancy stays on Always Free before creating the VM.

### Create one VM per person

Use these settings:

| Setting | Value |
| --- | --- |
| Shape | `VM.Standard.A1.Flex` |
| OCPU / memory | 2 OCPU / 12 GB |
| Image | Canonical Ubuntu 24.04, ARM (`aarch64`) image |
| Network | Public subnet with a public IPv4 address |
| Boot volume | An Always Free-eligible size; keep the tenancy's total within the Always Free allowance |
| SSH | Add **your own SSH public key** during creation |

Save the VM's public IP and confirm SSH works before continuing:

```bash
ssh ubuntu@<vm-public-ip>
```

## 2. Harden the VM

The GitHub runner connects **outbound** to GitHub. It needs **no inbound
ports**. The only inbound rule should be SSH.

### Oracle security list / NSG

- Allow inbound TCP/22 (SSH) only, ideally only from your current public IP
  (`/32`). If your home IP changes, update this rule instead of opening SSH
  to the world.
- Do not add inbound rules for the runner, Docker, Postgres, Node, or the
  Franco app.
- Keep the default outbound rules so the VM can reach GitHub, Docker Hub,
  npm, and Ubuntu package mirrors.

### Operating system

- Keep SSH key authentication; disable SSH password authentication after
  confirming your key works.
- Enable automatic security updates:

  ```bash
  sudo apt-get update
  sudo apt-get install -y unattended-upgrades
  sudo dpkg-reconfigure -plow unattended-upgrades
  ```
- The installer creates a dedicated, unprivileged `ghrunner` user. Do not run
  the runner as your login user or as root.
- Treat membership in the `docker` group as privileged: on Linux, Docker
  access is effectively root-equivalent. Protect the VM's SSH key and Oracle
  account accordingly.
- Do not put production credentials on the VM. The registration token is
  short-lived and is used only during setup.

## 3. Register the VM as a Franco runner

1. In GitHub, open **SnJTwoTales/franco → Settings → Actions → Runners**.
2. Choose **New self-hosted runner**, Linux, ARM64. GitHub displays a
   registration token. It expires quickly — generate it only when ready to
   run the installer.
3. On the VM, get this branch's installer (clone the repo or copy
   `scripts/runner/install-runner.sh` to the VM), then run it from the repo
   checkout. Enter the token at the hidden prompt; do not paste it into a
   command line or save it in a file:

   ```bash
   read -rsp "GitHub runner registration token: " REG_TOKEN; echo
   export REG_TOKEN
   sudo --preserve-env=REG_TOKEN ./scripts/runner/install-runner.sh franco-heavy,vm-juhi
   unset REG_TOKEN
   ```

   Samyak's VM uses the other unique label:

   ```bash
   sudo --preserve-env=REG_TOKEN ./scripts/runner/install-runner.sh franco-heavy,vm-samyak
   ```

   GitHub automatically supplies the `self-hosted`, `linux`, and `arm64`
   labels. Verify in **Settings → Actions → Runners** that the runner is
   **Idle** and shows the expected labels:

   - Juhi VM: `self-hosted`, `linux`, `arm64`, `franco-heavy`, `vm-juhi`
   - Samyak VM: `self-hosted`, `linux`, `arm64`, `franco-heavy`, `vm-samyak`

4. In GitHub, open **Actions → Runner smoke → Run workflow**. It should run
   on `CI_HEAVY_A` once that variable is set in section 4, print the runner
   identity, and finish `docker run --rm hello-world` successfully.

## 4. Point CI at the VMs

In GitHub, open **Settings → Secrets and variables → Actions → Variables**
and create these **repository variables** (not secrets):

| Variable | Exact value |
| --- | --- |
| `CI_HEAVY_A` | `["self-hosted","linux","arm64","franco-heavy","vm-juhi"]` |
| `CI_HEAVY_B` | `["self-hosted","linux","arm64","franco-heavy","vm-samyak"]` |

The split is deliberate:

- Integration A (MCQ API) goes to `vm-juhi`.
- Integration B (learn progress + race lifecycle) goes to `vm-samyak`.
- E2E, when enabled later, shards 1/2 to `vm-juhi` and 2/2 to `vm-samyak`.

### Flip back to GitHub-hosted runners

Either delete `CI_HEAVY_A` and `CI_HEAVY_B`, or set both to:

```text
["ubuntu-latest"]
```

Deleting them restores the workflow's built-in fallback. No YAML edit is
needed either way.

### E2E switch

Leave `FRANCO_E2E_ENABLED` unset until the FRA-180 test script and FRA-182
Playwright harness exist. Only then set it to:

```text
true
```

## 5. ARM verification checklist

Run these checks on each VM before trusting it with CI:

- [ ] `uname -m` prints `aarch64`.
- [ ] `docker version` succeeds.
- [ ] `docker run --rm hello-world` succeeds.
- [ ] Postgres ARM image pulls and reports the right architecture:

  ```bash
  docker pull postgres:17
  docker image inspect postgres:17 --format '{{.Architecture}}'
  ```

  Expected: `arm64`.
- [ ] A Franco checkout completes `npm ci` on the VM. This exercises the
  ARM64 builds of native/transitive tooling such as esbuild.
- [ ] **Runner smoke** workflow passes when dispatched against the VM.
- [ ] Playwright Chromium ARM64 installation is exercised by FRA-182 when
  the E2E harness lands; do not treat the CI E2E skeleton as proof before
  then.

## 6. Oracle idle reclamation

Oracle may stop Always Free compute instances it considers idle — reported
policy is CPU, network, and memory utilization all below 20% (95th
percentile) over seven days. Oracle emails a warning first.

If a VM was stopped:

1. Start it in the Oracle Cloud console.
2. SSH in and check Docker and the runner:

   ```bash
   sudo systemctl status docker
   cd /opt/actions-runner && sudo ./svc.sh status
   ```
3. The runner is installed as a systemd service and Docker is enabled at
   boot, so both should return without re-registration.

Regular CI work normally keeps both VMs active, especially with the A/B job
split, but activity is not a guarantee against reclamation. Treat the VMs as
disposable: this document plus the installer should be enough to rebuild one.

## 7. Troubleshooting

| Symptom | Likely cause | Check / fix |
| --- | --- | --- |
| Job stays **Queued** | Runner offline, VM stopped, or no online runner has every requested label | Start the VM; check the runner is **Idle** in GitHub Settings; compare labels character-for-character; check `sudo ./svc.sh status` in `/opt/actions-runner`. |
| Job unexpectedly runs on `ubuntu-latest` | `CI_HEAVY_A` / `CI_HEAVY_B` unset or deleted | Recreate the repository variable with the exact JSON in section 4. |
| Job fails before Docker starts | Docker service stopped or broken | `sudo systemctl status docker`; run the **Runner smoke** workflow; try `docker run --rm hello-world` over SSH. |
| Postgres service container fails | Docker unavailable, image pull failure, or daemon problem | Check Docker status and disk space; `docker pull postgres:17`; confirm the architecture check in section 5. |
| Runner executes but Docker commands say permission denied | `ghrunner` is not in the `docker` group, or the service was not restarted after the group change | `groups ghrunner`; re-run the installer or add the group, then restart the runner service. |
| Registration says token expired | GitHub runner tokens are short-lived | Generate a fresh token in Settings → Actions → Runners and re-run registration promptly. |
| Runner offline after reboot | Runner service did not start | `cd /opt/actions-runner && sudo ./svc.sh status`; start it with `sudo ./svc.sh start`; confirm Docker is enabled with `systemctl is-enabled docker`. |
| Workflow expression / variable error | Malformed JSON in a repository variable | Use the exact compact JSON values in section 4 — no trailing commas, no smart quotes. |
