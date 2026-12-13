# Polyxium

**Reserves, sorted by price.**

[![Live site](https://img.shields.io/badge/live%20site-polyxium.xyz-orange)](https://polyxium.xyz)
![Network](https://img.shields.io/badge/network-Robinhood%20Chain-orange)

| Item | Value |
| --- | --- |
| Network | Robinhood Chain (identifier 4663, `0x1237`) |
| Token address | pending |

## Overview

Polyxium is a liquidity design in which funds rest inside discrete price buckets. Design stage only, undeployed. This repository stores its public website.

## Features

- Explainers for buckets, deposit layouts and breathing charges
- A market board fed by GeckoTerminal, refreshed every minute
- Row one kept for the Polyxium token
- One register for external facts; anything unconfirmed stays switched off
- Motion that switches off for people who ask their device to reduce it

## Develop

Requires Node 22 or newer. No packages to install.

```
npm run build    # writes dist/ and runs the release gates
npm test         # both contract branches plus mutation checks
npm run preview  # serves dist/ locally
```

Publishing the token address means editing the `ca` record in `register.json` to `{ "state": "stated", "value": "0x..." }` in lowercase and rebuilding.

## Links

- Website: https://polyxium.xyz
- Whitepaper: [docs/whitepaper.md](docs/whitepaper.md)
- X: pending
- GitHub: pending
