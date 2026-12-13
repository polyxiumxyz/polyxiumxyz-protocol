# Polyxium whitepaper (draft)

## Vision

Depositors should be able to say precisely where their funds work, and see what those funds are doing.

## Mission

Design a bucketed exchange, built around Robinhood Chain, that newcomers can read and veterans can bend.

## Design

- **Buckets.** Each one quotes a single fixed rate and hands over to its neighbour once emptied.
- **Layouts.** Spot (flat), Curve (centre weighted) and Bid-Ask (edge weighted).
- **Charges.** A steady floor, topped by a surge component that follows turbulence.

Everything above is intended behaviour. Deployment and outside review are still ahead.

## Risks

Bucketed exchange deposits can lose value against simply holding the assets. Funds whose range trading has left earn nothing until it returns. Unreviewed software can contain faults.

## Tokenomics

| Item | Value |
| --- | --- |
| Token address | pending |
| Supply | undecided |
| Allocation | undecided |
| Use | undecided |

## Roadmap

1. **Foundation.** Brand, website, public register of facts.
2. **Specification.** Bucket arithmetic and charge rules written out and published.
3. **Contracts and review.** Build, test and have them inspected by outside reviewers.
4. **Opening.** Deploy to Robinhood Chain, then enable pool creation.

## Team

Introductions will follow.
