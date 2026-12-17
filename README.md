# 67 (Six Seven)

**A prediction market on Gno.land where anyone can check how a question was settled.** On the day a market is listed, a Gno realm freezes the question, its rules and the Polymarket condition that decides it. The same realm holds the collateral, stores an evidence hash with every result the oracle proposes, and draws each market as a page on gno.land that works without our website. It runs on Gno.land mainnet with small limits, and trades there use real GNOT.

![The market browser on mainnet: Will The Odyssey win Best Picture at the 99th Academy Awards, Yes 46%, No 54%, trading closes 21 January 2027, and two more open questions under it](docs/media/mainnet-markets.jpg)

*[the67.click](https://the67.click/#/markets) on 17 December 2026, reading the mainnet realm.*

| At a glance | |
| --- | --- |
| Live app | https://the67.click ([how to check it](https://the67.click/entry.html), [the same facts as plain text](https://the67.click/llms.txt)) |
| Mainnet deployment link | https://gno.land/r/g1hsxx0r86afsrwxkf38kqq5zursfrgjmp35fcvy/sixseven/markets/v2 |
| Mainnet realm path | `gno.land/r/g1hsxx0r86afsrwxkf38kqq5zursfrgjmp35fcvy/sixseven/markets/v2` |
| Testnet history (Onyx) | [`markets/v2`](https://onyx.testnets.gno.land/r/nym-sixseven067/markets/v2), [`markets`](https://onyx.testnets.gno.land/r/nym-sixseven067/markets), [`home`](https://onyx.testnets.gno.land/r/nym-sixseven067/home) |
| Demo | [52-second walkthrough](https://the67.click/media/67-walkthrough.mp4) of the site, recorded 10 December 2026 ([its words as text](https://the67.click/media/67-walkthrough.en.vtt)). The film says on screen what each part is. Music: "Summer Day" by Kevin MacLeod ([incompetech.com](https://incompetech.com)), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Realm tests | 60 pass: `cd contracts && gno test . && gno test ./v2 && gno test ./home` |
| On Onyx testnet, 10 December 2026 (block 1,762,680) | Markets v2: 82 markets, 80 of them final and two waiting for their result. Markets v1: 43 |
| Robot | On mainnet since 15 December 2026: six runs a day renew and move the quotes, and a quote stands for up to seven days. On Onyx it is paused since 9 December 2026 |

[![Tests](https://github.com/ddintsen/six-seven-67/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ddintsen/six-seven-67/actions/workflows/tests.yml)

[Follow one market on Onyx](https://onyx.testnets.gno.land/r/nym-sixseven067/markets/v2:nfl-car-phi-2026-10-18) · [Open markets](https://the67.click/#/markets) · [52-second walkthrough](https://the67.click/media/67-walkthrough.mp4) · [67 on Gno.land](https://gno.land/r/g1hsxx0r86afsrwxkf38kqq5zursfrgjmp35fcvy/sixseven/markets/v2) · [Gnome Tavern entry](https://dorahacks.io/build/52004)

## Verify it in one minute

On mainnet, with one command. It needs Node 18 or later, installs nothing and only reads:

```bash
git clone https://github.com/ddintsen/six-seven-67
cd six-seven-67
node scripts/check-mainnet.mjs
```

It compares the contract on mainnet with `contracts/v2`, checks that the collateral is at the contract's address, and hashes the question and rules of each open market, as Polymarket publishes them now, against the hash the realm froze at listing. From its output on 17 December 2026:

```text
Code of gno.land/r/g1hsxx0r86afsrwxkf38kqq5zursfrgjmp35fcvy/sixseven/markets/v2
  ok    json.gno, markets.gno, render.gno: the same as contracts/v2

Collateral at g15xgtfkqdk6k9t5zjlkswg0zjfs8hcfgmuc28k6
  ok    the contract counts 24 GNOT held; its address has 24 GNOT

Will The Odyssey win Best Picture at the 99th Academy Awards?
        open, trading ends 2027-01-21 12:00 UTC: Yes 0.455, No 0.545 GNOT
  ok    question and rules hash to the frozen 940564c6937789df…
  ok    Polymarket publishes the same question and rules, hash for hash
…
All 8 checks passed.
```

No mainnet market has finished yet. To check a finished one, take this market on the Onyx testnet, where the same contract code ran first:

1. Open [Panthers vs. Eagles in Gnoweb](https://onyx.testnets.gno.land/r/nym-sixseven067/markets/v2:nfl-car-phi-2026-10-18). The realm renders the question, the rules hash, the Polymarket condition, the oracle and the record fixed at listing.
2. Open the [purchase receipt](https://rpc.onyx.testnets.gno.land/tx?hash=0xA5F90CB7C145443E6C153913967161EF2043C4482FA0C275BC97CC6E29F4C3DA), block 432,668: `Bought` 6.208566 shares at 0.635 GNOT, cost 3.942440 plus fee 0.057560 test GNOT.
3. Open the [proposal receipt](https://rpc.onyx.testnets.gno.land/tx?hash=0xFB22504649D26C75A625A518F3E792CCFD50F6FA0249844EC04E5563D304C767), block 1,442,078: `OutcomeProposed` with evidence hash `f587f7466219…7f1d`. The same transaction also finalized three Markets v1 questions.
4. Open the [finalization receipt](https://rpc.onyx.testnets.gno.land/tx?hash=0x5D29EB4535C14065BC8AE379023DBC1AADCE97B2AE4B812D2E34ECBA0218C144), block 1,467,383: the 24-hour review passed without a cancellation, and the robot's scheduled run sent `Finalize` on 28 November 2026. `Finalized` repeats the evidence hash; the holder's claim pays 6.208566 test GNOT.
5. Check it yourself: `node --experimental-strip-types ops/watcher/onyx-evidence.ts market nfl-car-phi-2026-10-18` rebuilds the hash from Polygon, where two RPCs return the payout vector `[1, 0] / 1` for the bound condition, and checks every receipt against its transaction bytes. [docs/ONYX-EVIDENCE.md](docs/ONYX-EVIDENCE.md) explains the output and recomputes the [published evidence records](docs/ONYX-V2-EVIDENCE.json).
6. See a payout: [76ers vs. Rockets](https://onyx.testnets.gno.land/r/nym-sixseven067/markets/v2:nba-phi-hou-2026-11-28) was bought on both sides on 28 November, proposed by the robot oracle, made final by the robot after the 24-hour review, and its holder claimed 2.43596 test GNOT in [block 1,517,295](https://rpc.onyx.testnets.gno.land/tx?hash=0x05325AF7AB3E66E2D9693DC1A7DBE7C8962F949B7F9ED50643DCEC8AFDFC4EAE). [docs/ONYX-EVIDENCE.md](docs/ONYX-EVIDENCE.md) lists all five receipts.

## The site in pictures

[![A frame of the walkthrough: the market browser with Spurs vs. Celtics at 56% and 44%, 67's quote beside Polymarket's price line, and the film's own note that this part runs on the chain stand-in of the project's tests](docs/media/67-walkthrough.png)](https://the67.click/media/67-walkthrough.mp4)

| The market browser | A match | The review before signing |
| --- | --- | --- |
| ![Market browser: Spurs vs. Celtics at 56% and 44% with the keys Buy Spurs and Buy Celtics, trading closes 12 Dec 2026, and a chart of 67's quote beside Polymarket's price](docs/media/screen-markets.jpg) | ![Colts vs. Eagles: 42% and 58%, Polymarket's price line for Colts, and the ticket: 1 GNOT buys 2.35 shares, fee 0.022865 GNOT, pays 2.35 GNOT if Colts wins](docs/media/screen-match.jpg) | ![Review your position: Colts at 0.415 GNOT a share, 4.709084 shares, service fee 0.04573 GNOT, you pay 2.00 GNOT, payout if Colts wins 4.709084 GNOT, contract gno.land/r/nym-sixseven067/markets/v2](docs/media/screen-review.jpg) |

| The contract page | A finished market | On a phone | |
| --- | --- | --- | --- |
| ![Contract page, One realm, every rule: realm gno.land/r/nym-sixseven067/markets/v2 on the Onyx testnet, deployed with 82 markets, 31 test groups pass with gno 1.5.0](docs/media/screen-contract.jpg) | ![Bills vs. Patriots, final on 8 Dec 2026: Patriots won, each Patriots share pays 1 GNOT from this market's collateral](docs/media/screen-result.jpg) | ![Markets on a phone: Spurs vs. Celtics with Buy Spurs and Buy Celtics, and a tab bar with Take a side, Markets, Portfolio and Guide](docs/media/screen-phone-markets.jpg) | ![Colts vs. Eagles on a phone: 42% and 58%, the price chart, Buy Colts and Buy Eagles](docs/media/screen-phone-match.jpg) |

The screens show the site on 10 December 2026, before the mainnet deployment. The contract page and the finished market read the realm on Onyx. The market browser, the match, the review and the two phone screens run on the chain stand-in of the project's tests, because the robot was paused and the Onyx realm had no open match to show: their games, prices and pictures are Polymarket's open games of that day, and nothing in them was signed or sent to a chain. [`reel/walk/shots.spec.ts`](reel/walk/shots.spec.ts) takes them.

In the first 36 seconds of the walkthrough the market browser, the purchase, the payout and the oracle's proposal run on the chain stand-in of the project's tests, so that no wallet signs on camera. The games, prices and pictures in those scenes are Polymarket's open games of 10 December 2026, picked by the robot's own rules, and the stand-in ends the film's match early to show a payout; the film says both on screen. Its last scenes show the Onyx realm: a finished market as gno.land renders it, and the contract page with the realm's own figures. [`reel/walk`](reel/walk/README.md) holds the film's source.

## How a market works

A market fixes its question, rules and outcome binding in Gno. The app shows 67's own quotes alongside Polymarket reference prices. Adena signs the purchase, and the Gno realm verifies the reviewed quote, exact payment and available collateral. After the oracle's proposal survives the 24-hour review, a winning share pays one GNOT.

```mermaid
stateDiagram-v2
    [*] --> Open: CreateMarket, terms frozen
    Open --> Paused: Pause
    Paused --> Open: Resume
    Open --> Proposed: ProposeOutcome, binding and evidence hash
    Paused --> Proposed: ProposeOutcome
    Proposed --> Paused: CancelProposal, guardian, within 24 h
    Proposed --> Final: Finalize, anyone, after 24 h
    Open --> Final: VoidAbandoned, 60 days after trading ends
    Paused --> Final: VoidAbandoned
    Final --> [*]: Claim, WithdrawSurplus
```

The markets are independent positions on Gno.land. Polymarket supplies reference prices and market metadata. Resolution relies on a designated oracle and an evidence commitment: the realm checks the binding and records the hash, and anyone can recompute it off chain, as described in the [contract documentation](contracts/README.md).

## What the realm guarantees

| Guarantee | Where Markets v2 enforces it |
| --- | --- |
| A purchase executes only at the price the buyer reviewed, and only while the quote is fresh | [`Buy`](contracts/v2/markets.gno#L420) checks the [quote's age](contracts/v2/markets.gno#L428) and the [reviewed price](contracts/v2/markets.gno#L430) |
| Exact payment and full collateral | The payment must equal [cost plus fee](contracts/v2/markets.gno#L434); the market's escrow must [cover its larger side](contracts/v2/markets.gno#L449) |
| An outcome is bound to the listed market | [`ProposeOutcome`](contracts/v2/markets.gno#L480) must restate the [condition, rules hash and token IDs](contracts/v2/markets.gno#L486) and carry an evidence hash |
| Time to object | The guardian can [cancel a proposal](contracts/v2/markets.gno#L498) for [24 hours](contracts/v2/markets.gno#L37); then anyone can [finalize](contracts/v2/markets.gno#L512) |
| Winners and Void holders are paid from escrow | [`Claim`](contracts/v2/markets.gno#L550) pays 1 GNOT per winning share, or refunds cost and fee on Void |
| A stuck market cannot hold funds forever | [`VoidAbandoned`](contracts/v2/markets.gno#L524) voids it 60 days after trading ends |

Markets v1 is the earlier contract: it has the binding and collateral checks, but no fee, quote expiry or review window.

## Who holds which role today

On mainnet one project key administers and guards, a robot key quotes and lists, and a robot oracle that reads Polygon is the oracle of every market the robot lists; the three markets opened by hand before the robot take their result from a second project key. On Onyx every role belongs to the project too: a robot key quotes and lists, results come from the project's oracle key or a robot oracle that reads Polygon, and an operator key is the guardian. The Onyx robot is paused since 9 December 2026. Roles change hands in two steps on chain ([`ProposeRole`](contracts/v2/markets.gno#L184), then [`AcceptRole`](contracts/v2/markets.gno#L205)), so the guardian can move to an independent party without a redeploy.

## Limits today

- Mainnet markets use real GNOT, with small limits: 10 shares a purchase, 20 an address, 100 a side. The code has not had an external audit. Check that prediction markets are lawful where you are.
- Usage so far: no purchase on mainnet yet (17 December 2026). On Onyx, 8 purchases from 2 addresses across both contracts, and 1 claim (8 December 2026).
- The oracle is trusted: the realm checks the binding and stores the evidence hash, but cannot read Polygon.
- The robot renews the mainnet quotes six times a day. If it stops, a quote expires after seven days and nothing can be bought until a new one is signed.
- Prices are 67's quotes taken from Polymarket's midpoint; the robot moves a quote when the midpoint drifts a cent or more, with runs four hours apart, so a price can be hours behind. There is no order book and no selling before the result.
- Questions and rules are copied from Polymarket.

## Mainnet deployment

[Markets v2 on mainnet](https://gno.land/r/g1hsxx0r86afsrwxkf38kqq5zursfrgjmp35fcvy/sixseven/markets/v2), chain `gnoland-1`: the same source as [contracts/v2](contracts/v2), byte for byte. The published site reads it.

## Onyx deployment

| Realm | Source | Deployment |
| --- | --- | --- |
| Markets v2 | [contracts/v2](contracts/v2) | [Markets v2 on Onyx](https://onyx.testnets.gno.land/r/nym-sixseven067/markets/v2) |
| Markets v1 | [contracts](contracts) | [Markets on Onyx](https://onyx.testnets.gno.land/r/nym-sixseven067/markets) |
| Gnoweb home | [contracts/home](contracts/home) | [67 on Onyx](https://onyx.testnets.gno.land/r/nym-sixseven067/home) |

Chain `onyx-1`. [Verify Onyx receipts](docs/ONYX-EVIDENCE.md) for an executed purchase, oracle finality and a voided market. A build with `VITE_GNO_NETWORK=onyx` reads both of these instead of mainnet.

## Run

Node.js 22 or 24 and npm:

```sh
npm ci
npm run dev        # http://127.0.0.1:6767
```

Routes: `#/` (home), `#/how` (how it works, with a purchase calculator), `#/contract` (every realm function and its refusals), `#/markets`, `#/market/<id>`, `#/polymarket/<condition ID>` (a Polymarket market not on 67, read-only), `#/portfolio`, `#/status` (the operator's page). Search and topic filters live in the Markets hash query.

The home page shows a balance in a night voxel forest (three.js, loaded lazily after first paint). Its glass cubes split by the live Yes price, the beam tilts toward the dearer side and each pile's glow follows its price. Devices without a GPU or WebGL keep a still of the same forest (`public/forest-night.webp`); reduced motion draws one still frame; the price is always text. (V6: dark glass, cube mark).

Production build and preview:

```sh
node --experimental-strip-types scripts/snapshot.ts   # optional: writes public/snapshot.json from the chain
npm run build
npm run preview -- --strictPort
```

The public Onyx node takes anything from a few seconds to most of a minute to return the two market lists. A published build therefore carries the lists as they stood when it was built: `scripts/snapshot.ts` reads both realms (set `VITE_GNO_REALM_V2` as for the build), checks the answer with the app's own parser and writes `public/snapshot.json`. The app shows that read at once, says in the strip at the top which block it is, and replaces it with the live read as soon as the node answers. A purchase never uses it: the ticket reads the market again before Adena opens and refuses on any change. Without the file the app simply waits for the node.

The app asks the node only as often as the page needs: every 20 seconds while a market trades, every 2 minutes while one waits for its result, every 5 minutes when all are final, and less often after a failed read. Reads of the same list are shared between the pages that need them (`src/live/store.ts`, `src/live/polling.ts`).

Trading needs the page on an `http(s)` origin with the Adena extension. `67.html` (see Packaging) opens directly from disk for review and reads the public Onyx RPC, indexer and Polymarket, but browser extensions usually do not inject into `file:` pages.

## Trading

1. Connect Adena. If Adena is on another network, the ticket offers **Switch to Gno.land mainnet** (Adena may ask to add it first).
2. You need GNOT in the account: this is real money.
3. Choose an outcome (Yes or No, or a team in a match market), enter an amount in GNOT and review. The review shows exact shares, the exact ugnot you pay, the payout if you win and the contract path.
4. Confirm in Adena. The trade counts as confirmed only when the contract shows the new position; an answer that never lands becomes **Result not confirmed yet** with **Check again**, never a silent retry.
5. When a market is final, winning positions show **Claim** in Portfolio.

The contract refuses a purchase whose price differs from the review, whose payment is not exact, or that the market's collateral cannot cover. The interface explains each refusal and asks for a new review.

## Backend and contracts

- [Gno realm](contracts/README.md): collateral, fixed versioned quotes, positions, oracle finalization, claims, events and JSON projections.
- [Operations](ops/README.md): namespace registration, deployment, market seeding, funding, administrator handover and oracle finalization.
- [Gateway](docs/BACKEND.md): optional local read-only service for Onyx accounts and Polymarket source inspection. The browser app reads the chain directly and does not need it.
- [Oracle proposals](docs/ORACLE.md): unsigned resolution proposals for the four bound markets in `server/bindings.json`.

## Checks

```sh
npm run typecheck
npm test                      # Adena, chain layer, polling, Polymarket readers, oracle, gateway, proposals, and the contract page held to the Gno source
npm run build
npm run qa:e2e                # browser suites on a controlled testnet (mock Onyx, Adena, Polymarket, Polygon)
(cd contracts && gno test . && gno test ./v2 && gno test ./home)   # 27 v1, 31 v2 and 2 home tests; see contracts/README.md
```

`e2e/local-chain.spec.ts` runs the real purchase path against a local gnoland node when `GNO_LOCAL_RPC`, `GNO_LOCAL_REALM` and `GNOMCP` are set; it is skipped otherwise.

## Packaging

```sh
STANDALONE=1 npx vite build              # one bundle, the 3D scene inlined
node scripts/package-standalone.mjs      # writes ../67.html and ../67-source.zip
node scripts/verify-standalone.mjs       # opens ../67.html: live markets, the mirror, a market page
```

## Stack

React 19.3, TypeScript 7.0, Vite 8.3, plain CSS, npm. Playwright 1.64 and axe-core for browser checks; Node's test runner for unit tests. No wallet SDK, UI kit or animation runtime: Adena is used through its injected provider and the chain through public JSON-RPC. Handjet, IBM Plex Sans and IBM Plex Mono are self-hosted under SIL OFL 1.1 ([Handjet](public/fonts/Handjet-OFL.txt), [IBM Plex Sans](public/fonts/IBMPlexSans-OFL.txt), [IBM Plex Mono](public/fonts/IBMPlexMono-OFL.txt)).

See [architecture](docs/ARCHITECTURE.md) and [scenarios](docs/SCENARIOS.md).

## Roadmap

2027: automated quoting and oracle proposals with alerts, a published source policy and an esports pilot, then user-proposed markets reviewed before a community listing vote. Quarter by quarter, with the evidence each step must produce: [docs/ROADMAP.md](docs/ROADMAP.md).

## License

Apache 2.0, see [LICENSE](LICENSE). Market questions, rules and pictures from Polymarket are third-party content and are not covered; see [NOTICE](NOTICE).
