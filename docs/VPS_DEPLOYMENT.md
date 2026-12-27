# Deploy to the VPS

The VPS needs the shared dispatcher, the nginx-proxy network and the certificate service.
The game needs no runtime secrets.

1. Point the DNS records for `incrementalages.bogach.es` to the VPS.
2. Push `main` to GitHub. Leave `VPS_DEPLOY_ENABLED` unset until the VPS is ready.
3. Protect `main`. Restrict write access to people you trust with the shared deployment key.
4. Run these commands as root on the VPS. Use a new checkout and an unused app ID.

```sh
set -eu
git clone --branch main https://github.com/kyryl-bogach/incremental-ages.git /srv/incrementalages.bogach.es
cd /srv/incrementalages.bogach.es
apps=/etc/vps-deploy/apps
install -o root -g root -m 644 deploy/vps/app.compose.yml "$apps/incremental-ages.compose.yml"
docker compose -f "$apps/incremental-ages.compose.yml" config --quiet
install -o root -g root -m 644 deploy/vps/app.conf "$apps/incremental-ages.conf"
```

5. Set the GitHub Actions secrets `VPS_HOST`, `VPS_PORT` and `VPS_USER`.
   Set `VPS_SSH_PRIVATE_KEY` to the restricted dispatcher key.
   Set `VPS_SSH_KNOWN_HOSTS` to the verified SSH host entries for this VPS.
6. Set the repository variable `VPS_DEPLOY_ENABLED` to `true`.
   Run **Deploy to VPS** on `main`.
7. Check the workflow result and open `https://incrementalages.bogach.es/health`.
   Open `https://incrementalages.bogach.es/` and press Enter to start a game.

Each push to `main` runs the checks before deployment.
If you change either template, review and reinstall it on the VPS.
