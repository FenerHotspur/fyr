# Setting up from nothing

1. Create an empty public repository with the name in `store.config.json` (`FenerHotspur/fyr`). No README, no licence.
2. Settings → Pages → Source: **GitHub Actions**.
3. Settings → Actions → General → Workflow permissions: *Read repository contents* is enough. The workflows ask for more where they need it.
4. Push this folder to `main`. The *Publish* workflow does the rest and ends with a test of the live site.

Recommended afterwards: Settings → Code security → private vulnerability reporting, and a rule that `main` cannot be force-pushed.

**Going back:** in Actions, open the last good *Publish* run and choose *Re-run all jobs*, or revert the commit. Releases are never overwritten.

**Backup:** `git clone --mirror` holds the whole shop. Release files can be rebuilt from their source repositories with `scripts/mirror.mjs`.
