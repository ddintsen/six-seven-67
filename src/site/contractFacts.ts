// What each 67 realm does, written from contracts/v2/markets.gno (Markets v2,
// where trading runs) and contracts/markets.gno (Markets v1). Every refusal
// listed here is a message in that source. contractFacts.test.ts reads both
// files and fails when a refusal, a call or an event here is not in them, or
// when the source has a call or an event this file leaves out.

export interface RealmFunction {
  name: string;
  who: string;
  signature: string;
  text: string;
  guards: string[];
}

export const WRITE_FUNCTIONS: RealmFunction[] = [
  {
    name: 'CreateMarket', who: 'Administrator',
    signature: 'CreateMarket(cur, id, question, rules, conditionID, yesTokenID, noTokenID string, closesAt, yesPricePpm int64, oracle address)',
    text: 'Lists a market and freezes every field used to match the external result: the question, the rules and their hash, the Polymarket condition, both outcome tokens, the closing time and the oracle. There is no function that edits any of them afterwards.',
    guards: ['administrator only', 'market already exists', 'closing time must be in the future', 'invalid fixed price'],
  },
  {
    name: 'Fund', who: 'Anyone',
    signature: 'Fund(cur, id string)',
    text: 'Adds reserve collateral to one market. The money belongs to that market only and nothing withdraws it, not even the administrator.',
    guards: ['market funding closed'],
  },
  {
    name: 'SetQuote', who: 'Administrator',
    signature: 'SetQuote(cur, id string, yesPricePpm, expectedVersion int64)',
    text: 'Publishes a new fixed Yes price while trading is open and adds it to the quote history. The expected version stops an operator from overwriting a quote they have not seen.',
    guards: ['trading closed', 'quote version changed', 'quote unchanged'],
  },
  {
    name: 'Buy', who: 'Any account',
    signature: 'Buy(cur, id, outcome string, microShares, expectedPricePpm int64)',
    text: 'Buys Yes or No shares at the price the buyer reviewed. The payment must be the exact cost, and the market’s collateral must cover the larger side if it wins.',
    guards: ['trading closed', 'price does not match review', 'send the exact quoted ugnot amount', 'insufficient market collateral'],
  },
  {
    name: 'FinalizeByOracle', who: 'The market’s oracle',
    signature: 'FinalizeByOracle(cur, id, conditionID, rulesHash, yesTokenID, noTokenID, winner, evidenceHash string)',
    text: 'Records the final outcome once, with a hash of the evidence. The call must repeat the market’s whole source binding, so a result for another question cannot land here. Trading stops in the same transaction.',
    guards: ['oracle only', 'outcome already final', 'source binding mismatch'],
  },
  {
    name: 'Claim', who: 'A position holder',
    signature: 'Claim(cur, id string) int64',
    text: 'Pays the caller’s winning shares, 1 GNOT each, from that market’s collateral. A losing position closes with zero; a second claim is refused.',
    guards: ['outcome is not final', 'no position', 'position already claimed'],
  },
  {
    name: 'ProposeAdministrator', who: 'Administrator',
    signature: 'ProposeAdministrator(cur, next address)',
    text: 'Starts a two-step handover. Nothing changes until the proposed address accepts from its own account, so a mistyped address cannot take over. Markets keep the oracle they were created with.',
    guards: ['administrator only', 'invalid administrator'],
  },
  {
    name: 'AcceptAdministrator', who: 'The proposed address',
    signature: 'AcceptAdministrator(cur)',
    text: 'Completes the handover.',
    guards: ['pending administrator only'],
  },
];

export const READ_FUNCTIONS = ['MarketsJSON()', 'MarketJSON(id)', 'PositionsJSON(owner)', 'QuoteHistory(id)', 'Quote(id, outcome, microShares)', 'Render(path)'];
export const EVENTS = ['MarketCreated', 'QuoteUpdated', 'Funded', 'Bought', 'Finalized', 'Claimed', 'AdministratorProposed', 'AdministratorAccepted'];

// The same eight calls by stage, for the page.
const v1 = (name: string) => WRITE_FUNCTIONS.find(fn => fn.name === name) as RealmFunction;
export const V1_GROUPS: FunctionGroup[] = [
  { title: 'Listing', line: 'A market is written once. Its question, rules and oracle never change.', functions: [v1('CreateMarket')] },
  { title: 'Prices', line: 'The administrator publishes the Yes price. The No price is always the rest.', functions: [v1('SetQuote')] },
  { title: 'Money in', line: 'Coins enter through these two calls and no other.', functions: [v1('Fund'), v1('Buy')] },
  { title: 'The result', line: 'The market’s oracle records it once, and it is final at once.', functions: [v1('FinalizeByOracle')] },
  { title: 'Money out', line: 'Coins leave through this one call, to a claiming holder.', functions: [v1('Claim')] },
  { title: 'The administrator', line: 'A handover takes two steps, so a mistyped address cannot take over.', functions: [v1('ProposeAdministrator'), v1('AcceptAdministrator')] },
];

export const SOURCE_EXCERPT = [
  ['k', 'func'], ['f', ' Buy'], ['p', '(cur realm, id, outcome '], ['k', 'string'], ['p', ', microShares, expectedPricePpm '], ['k', 'int64'], ['p', ') {\n'],
  ['c', '\t// …\n'], ['p', '\tprice := outcomePrice(m, outcome)\n\trequire(expectedPricePpm == price, '], ['s', '"price does not match review"'], ['p', ')\n'],
  ['p', '\tcost := quoteCost(microShares, price)\n\trequire(singleSend() == cost, '], ['s', '"send the exact quoted ugnot amount"'], ['p', ')\n'],
  ['c', '\t// …\n'], ['p', '\trequire(maximum(nextYes, nextNo) <= nextEscrow, '], ['s', '"insufficient market collateral"'], ['p', ')\n'], ['c', '\t// …\n'], ['p', '}'],
] as const;

// ----- Markets v2 -----

// A stage of a market's life: the calls that belong to it and the one line
// that sums it up.
export interface FunctionGroup { title: string; line: string; functions: RealmFunction[] }

export const V2_GROUPS: FunctionGroup[] = [
  {
    title: 'Listing',
    line: 'A market is written once. Its question, rules, oracle, treasury and fee rate never change.',
    functions: [
      {
        name: 'SetListingTerms', who: 'Administrator',
        signature: 'SetListingTerms(cur, oracle, treasury address, feePpm int64)',
        text: 'Fixes the oracle, the treasury and the fee rate that every market listed by the lister must carry. A lister key can then only add markets on these terms: it never chooses who settles them or where their surplus goes.',
        guards: ['administrator only', 'invalid address', 'the oracle must be a separate account', 'fee rate above the cap'],
      },
      {
        name: 'CreateMarket', who: 'Administrator or lister',
        signature: 'CreateMarket(cur, id, question, rules, conditionID, yesTokenID, noTokenID, yesLabel, noLabel string, tradingEndsAt, yesPricePpm, noPricePpm, feePpm int64, oracle, treasury address, topic string)',
        text: 'Lists a market and freezes every field used to match the external result: the question, the rules and their hash, the Polymarket condition, both outcome tokens and their names. The fee rate, the oracle, the treasury and the end of trading are frozen with them. Only the quote and the purchase limits can change later.',
        guards: ['administrator or lister only', 'the lister must use the listing terms', 'market already exists', 'invalid market ID', 'invalid question', 'invalid rules', 'invalid condition ID', 'invalid outcome token order', 'invalid outcome names', 'trading must end in the future', 'invalid trading end', 'price outside 0.03 to 0.97', 'Yes and No must add up to at least 1', 'fee rate above the cap', 'invalid oracle address', 'the oracle must be a separate account', 'invalid treasury address', 'invalid topic'],
      },
    ],
  },
  {
    title: 'Prices',
    line: 'The quoter publishes both prices. A purchase refuses a quote that has expired.',
    functions: [
      {
        name: 'SetQuote', who: 'Quoter or administrator',
        signature: 'SetQuote(cur, id string, yesPricePpm, noPricePpm, expectedVersion int64)',
        text: 'Publishes both prices while trading is open or paused and adds them to the quote history. The expected version refuses a quote made from a stale view. The same prices again only renew the quote’s time; a purchase refuses a quote older than the quote lifetime.',
        guards: ['quoter only', 'trading closed', 'quote version changed', 'price outside 0.03 to 0.97', 'Yes and No must add up to at least 1'],
      },
      {
        name: 'Pause', who: 'Quoter, guardian or administrator',
        signature: 'Pause(cur, id string)',
        text: 'Stops new purchases in one market, or with an empty id in every market. Claims are never paused.',
        guards: ['quoter, guardian or administrator only', 'already paused', 'market is not open'],
      },
      {
        name: 'Resume', who: 'Administrator',
        signature: 'Resume(cur, id string)',
        text: 'Reopens one paused market, or with an empty id lifts the realm-wide pause.',
        guards: ['administrator only', 'not paused', 'market is not paused'],
      },
    ],
  },
  {
    title: 'Money in',
    line: 'Coins enter through these two calls and no other.',
    functions: [
      {
        name: 'Fund', who: 'Anyone',
        signature: 'Fund(cur, id string)',
        text: 'Adds reserve collateral to one market. It backs that market’s sales only, and goes to the market’s treasury only after the market is final.',
        guards: ['market funding closed', 'send positive ugnot only', 'payment not credited to realm'],
      },
      {
        name: 'Buy', who: 'Any account',
        signature: 'Buy(cur, id, outcome string, microShares, expectedPricePpm int64)',
        text: 'Buys shares of one outcome at the price the buyer reviewed. The quote must still be fresh, the payment must be the exact cost plus the fee, and the market’s collateral must cover its larger side if that side wins.',
        guards: ['trading paused', 'trading closed', 'the price expired', 'price does not match review', 'above the trade limit', 'send the exact cost plus fee', 'above the holder limit', 'above the market limit', 'insufficient market collateral', 'above the realm exposure limit', 'payment not credited to realm'],
      },
    ],
  },
  {
    title: 'The result',
    line: 'The market’s oracle proposes, 24 hours pass, then anyone makes it final.',
    functions: [
      {
        name: 'ProposeOutcome', who: 'The market’s oracle',
        signature: 'ProposeOutcome(cur, id, conditionID, rulesHash, yesTokenID, noTokenID, outcome, evidenceHash string)',
        text: 'Records Yes, No or Void with a hash of the evidence. The call must repeat the market’s whole source binding, so a result for another question cannot land here. Trading stops in the same transaction and a 24-hour review window starts. Nothing is final yet.',
        guards: ['oracle only', 'an outcome is already proposed or final', 'source binding mismatch', 'invalid outcome', 'invalid evidence hash'],
      },
      {
        name: 'CancelProposal', who: 'Guardian',
        signature: 'CancelProposal(cur, id string)',
        text: 'Rejects a proposed outcome inside the 24-hour window. The market returns to paused and the oracle can propose again. The guardian cannot write an outcome.',
        guards: ['guardian only', 'no proposed outcome', 'the dispute window has passed'],
      },
      {
        name: 'Finalize', who: 'Anyone',
        signature: 'Finalize(cur, id string)',
        text: 'Makes a proposed outcome final once the window has passed. Anyone can call it, so a result does not wait for any one key.',
        guards: ['no proposed outcome', 'the dispute window is still open', 'insufficient market collateral'],
      },
      {
        name: 'VoidAbandoned', who: 'Anyone',
        signature: 'VoidAbandoned(cur, id string)',
        text: 'Voids a market that still has no outcome 60 days after trading ended. Every holder then takes back the cost and the fee they paid.',
        guards: ['an outcome is already proposed or final', 'not abandoned yet', 'insufficient market collateral'],
      },
    ],
  },
  {
    title: 'Money out',
    line: 'Coins leave through these two calls and no other: to a claiming holder, or to the treasury fixed at listing.',
    functions: [
      {
        name: 'Claim', who: 'A position holder',
        signature: 'Claim(cur, id string) int64',
        text: 'Pays the caller’s winning shares, 1 GNOT each, from that market’s collateral. On Void it returns the cost and the fee the holder paid. A losing position closes with zero. The position is deleted as it is settled, so a second claim finds nothing.',
        guards: ['outcome is not final', 'no position', 'insufficient market collateral'],
      },
      {
        name: 'WithdrawSurplus', who: 'Anyone',
        signature: 'WithdrawSurplus(cur, id string) int64',
        text: 'Sends what a final market no longer owes anyone to the treasury fixed at listing: the collateral above unclaimed payouts or refunds and, on Yes or No, the fees. Anyone can call it; nobody chooses where it goes.',
        guards: ['outcome is not final', 'no surplus', 'insufficient market collateral'],
      },
    ],
  },
  {
    title: 'Roles and settings',
    line: 'Each of these needs the account’s own signature. A session key is refused.',
    functions: [
      {
        name: 'ProposeRole', who: 'Administrator',
        signature: 'ProposeRole(cur, role string, next address)',
        text: 'Starts a two-step handover of the administrator, quoter, guardian or lister role. Nothing changes until the proposed address accepts from its own account, so a mistyped address cannot take a role.',
        guards: ['administrator only', 'invalid address', 'already the administrator', 'unknown role'],
      },
      {
        name: 'AcceptRole', who: 'The proposed address',
        signature: 'AcceptRole(cur, role string)',
        text: 'Completes the handover.',
        guards: ['pending administrator only', 'pending quoter only', 'pending guardian only', 'pending lister only', 'unknown role'],
      },
      {
        name: 'RevokeRole', who: 'Administrator',
        signature: 'RevokeRole(cur, role string)',
        text: 'Empties the quoter, guardian or lister role at once, for a lost or stolen key. The administrator role can only be handed over.',
        guards: ['administrator only', 'only the quoter, guardian or lister can be revoked'],
      },
      {
        name: 'SetSettings', who: 'Administrator',
        signature: 'SetSettings(cur, quoteTTLSeconds, minimumSpreadPpm, maxExposureMicroShares int64)',
        text: 'Changes the quote lifetime (5 minutes to 7 days), the minimum spread (up to 0.10) and the realm-wide exposure cap. They apply to new quotes and purchases only.',
        guards: ['administrator only', 'quote lifetime out of range', 'spread out of range', 'invalid exposure cap'],
      },
      {
        name: 'SetLimits', who: 'Administrator',
        signature: 'SetLimits(cur, id string, maxTradeMicroShares, maxHolderMicroShares, maxSideMicroShares int64)',
        text: 'Changes one market’s purchase limits per trade, per holder and per side, or with an empty id the limits new markets start with. Limits never touch claims.',
        guards: ['administrator only', 'invalid limits', 'a trade cannot exceed the market limit', 'market is final'],
      },
    ],
  },
];

// Refused in every call that lists, settles, resumes or changes roles, settings
// or limits: those need the account's own signature and take no coins.
export const V2_OWN_KEY_CALLS = ['SetListingTerms', 'CreateMarket', 'Resume', 'ProposeOutcome', 'CancelProposal', 'ProposeRole', 'AcceptRole', 'RevokeRole', 'SetSettings', 'SetLimits'];
export const V2_OWN_KEY_GUARDS = ['this action needs the account\'s own key, not a session key', 'this action does not accept coins', 'direct user call required'];

export const V2_READ_FUNCTIONS = ['MarketsJSON()', 'MarketJSON(id)', 'PositionsJSON(owner)', 'PositionJSON(id, owner)', 'RealmJSON()', 'Quote(id, outcome, microShares)', 'Fee(microShares, pricePpm, feePpm)', 'Surplus(id)', 'QuoteHistory(id)', 'BindingHash(question, rules)', 'Render(path)'];
export const V2_EVENTS = ['MarketCreated', 'QuoteUpdated', 'QuoteRenewed', 'Paused', 'Resumed', 'Funded', 'Bought', 'OutcomeProposed', 'ProposalCancelled', 'Finalized', 'Claimed', 'SurplusWithdrawn', 'RoleProposed', 'RoleAccepted', 'RoleRevoked', 'SettingsChanged', 'LimitsChanged', 'ListingTermsChanged'];

export const V2_SOURCE_EXCERPT = [
  ['k', 'func'], ['f', ' Buy'], ['p', '(cur realm, id, outcome '], ['k', 'string'], ['p', ', microShares, expectedPricePpm '], ['k', 'int64'], ['p', ') {\n'],
  ['c', '\t// …\n'], ['p', '\trequire(now-m.QuotedAt <= quoteTTL, '], ['s', '"the price expired"'], ['p', ')\n'],
  ['p', '\tprice := outcomePrice(m, outcome)\n\trequire(expectedPricePpm == price, '], ['s', '"price does not match review"'], ['p', ')\n'],
  ['c', '\t// …\n'], ['p', '\trequire(singleSend() == checkedAdd(cost, fee), '], ['s', '"send the exact cost plus fee"'], ['p', ')\n'],
  ['c', '\t// …\n'], ['p', '\trequire(maximum(nextYes, nextNo) <= nextEscrow, '], ['s', '"insufficient market collateral"'], ['p', ')\n'], ['c', '\t// …\n'], ['p', '}'],
] as const;
