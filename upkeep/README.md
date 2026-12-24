# Upkeep

`parts.json` lists what the apps are built from: version, licence, job, and what replaces it if it disappears. `ROADMAP.md` holds the decisions.

Every Monday the Watch workflow runs `scripts/parts.mjs` and writes one issue, "Weekly watch":

- **Needs action:** a known security hole, a withdrawn version, an archived project, a changed licence
- **Worth a look:** a candidate on the roadmap has a new release, or a part has been quiet for two years
- **New projects:** repositories from the last four months in the fields the apps work in, with a licence that allows commercial use
- **Newer versions**

The watch only reports. It installs nothing, changes nothing and has no permission to do so. A person decides, following this order:

1. Read the licence of the code **and** of the model weights, including regional limits.
2. Try it in a separate folder, away from the apps and from user data.
3. Measure it against what is there now, on the same input. Write the numbers in the roadmap.
4. Take it only if it is clearly better for the user on the target laptop (Ryzen 5 2500U, 16 GB, Radeon RX 560X 4 GB, no CUDA).
5. Run every test, build the package, keep the previous version.
6. Ask the owner before anything is released.
