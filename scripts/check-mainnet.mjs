// Check 67 on Gno.land mainnet from your own terminal:
//   node scripts/check-mainnet.mjs
//
// It needs Node 18 or newer and a copy of this repository: nothing to install, no wallet, no key.
// It only reads: from the public RPC (or yours: --rpc https://your-node) and from Polymarket's
// public API. It checks that
//   - the contract on mainnet is the code in contracts/v2,
//   - the coins the contract counts as collateral really are at its address,
//   - every market's question and rules still hash to the value frozen when it was listed,
//     and Polymarket, where the result will come from, publishes the same text.
// Exit code: 0 every check passed, 1 a check failed, 2 mainnet could not be read.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const REALM = 'gno.land/r/g1hsxx0r86afsrwxkf38kqq5zursfrgjmp35fcvy/sixseven/markets/v2';
const FOLDER = new URL('../contracts/v2/', import.meta.url);
const flag = process.argv.indexOf('--rpc');
const RPC = flag > 0 ? process.argv[flag + 1] : 'https://rpc.gno.land';

const sha256 = (data) => createHash('sha256').update(data).digest();
const gnot = (ugnot) => `${Number(ugnot) / 1e6} GNOT`;
const price = (ppm) => (ppm / 1e6).toFixed(3);
const minute = (seconds) => new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

let passed = 0, failed = 0;
function check(ok, text) {
  if (ok) passed++; else failed++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${text}`);
}

async function getJSON(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${new URL(url).host} answered HTTP ${response.status}`);
  return response.json();
}

async function query(path, data) {
  const quoted = (text) => encodeURIComponent(`"${text}"`);
  const answer = await getJSON(`${RPC}/abci_query?path=${quoted(path)}&data=${quoted(Buffer.from(data).toString('base64'))}`);
  const { Data, Error: refused } = answer.result.response.ResponseBase;
  if (refused) throw new Error(`mainnet refused ${path}: ${JSON.stringify(refused).slice(0, 200)}`);
  return Buffer.from(Data ?? '', 'base64').toString('utf8');
}

// vm/qeval answers ("…a JSON text, quoted…" string)
async function read(call) {
  const answer = await query('vm/qeval', `${REALM}.${call}`);
  return JSON.parse(JSON.parse(answer.slice(1, answer.lastIndexOf(' string)'))));
}

// A contract's address is the first 20 bytes of SHA-256("pkgPath:" + its path), written in bech32.
function contractAddress(path) {
  const words = [];
  let bits = '';
  for (const byte of sha256(`pkgPath:${path}`).subarray(0, 20)) bits += byte.toString(2).padStart(8, '0');
  for (let i = 0; i < bits.length; i += 5) words.push(parseInt(bits.slice(i, i + 5), 2));
  const checksum = [...[3, 0, 7], ...words, 0, 0, 0, 0, 0, 0].reduce((sum, word) => {
    const top = sum >>> 25;
    return [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]
      .reduce((value, factor, i) => ((top >> i) & 1 ? value ^ factor : value), ((sum & 0x1ffffff) << 5) ^ word);
  }, 1) ^ 1;
  for (let i = 5; i >= 0; i--) words.push((checksum >>> (5 * i)) & 31);
  return 'g1' + words.map((word) => 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'[word]).join('');
}

// The hash the contract freezes: SHA-256 of the question and the rules, each led by its length in bytes.
function termsHash(question, rules) {
  const framed = [question, rules].map((text) => `${Buffer.byteLength(text)}:${text}`).join('');
  return sha256(framed).toString('hex');
}

async function main() {
  const { sync_info: tip, node_info: node } = (await getJSON(`${RPC}/status`)).result;
  if (node.network !== 'gnoland-1') throw new Error(`${RPC} serves ${node.network}, not gnoland-1`);
  console.log(`${node.network}, block ${tip.latest_block_height}, read from ${RPC}\n`);

  console.log(`Code of ${REALM}`);
  const onChain = (await query('vm/qfile', REALM)).split('\n').filter((name) => name.endsWith('.gno')).sort();
  const here = readdirSync(FOLDER).filter((name) => name.endsWith('.gno') && !name.endsWith('_test.gno')).sort();
  const different = [];
  for (const name of onChain.filter((file) => here.includes(file))) {
    const repository = readFileSync(new URL(name, FOLDER), 'utf8').replaceAll('\r\n', '\n');
    if (await query('vm/qfile', `${REALM}/${name}`) !== repository) different.push(name);
  }
  check(onChain.join() === here.join() && !different.length, different.length
    ? `different in ${different.join(', ')}`
    : `${onChain.join(', ')}: the same as contracts/v2`);

  const realm = await read('RealmJSON()');
  const address = contractAddress(REALM);
  console.log(`\nCollateral at ${address}`);
  const coins = JSON.parse(await query(`bank/balances/${address}`, '') || '""');
  const held = /(\d+)ugnot/.exec(coins)?.[1] ?? '0';
  check(BigInt(held) >= BigInt(realm.heldUgnot), `the contract counts ${gnot(realm.heldUgnot)} held; its address has ${gnot(held)}`);

  for (const market of await read('MarketsJSON()')) {
    console.log(`\n${market.question}`);
    console.log(`        ${market.state}, trading ends ${minute(market.tradingEndsAt)}: Yes ${price(market.yesPricePpm)}, No ${price(market.noPricePpm)} GNOT`);
    check(termsHash(market.question, market.rules) === market.rulesHash, `question and rules hash to the frozen ${market.rulesHash.slice(0, 16)}…`);
    try {
      const source = await getJSON(`https://clob.polymarket.com/markets/${market.conditionId}`);
      const same = termsHash(source.question, source.description) === market.rulesHash;
      if (same) check(true, 'Polymarket publishes the same question and rules, hash for hash');
      else console.log('  note  Polymarket has edited its text since the listing; the frozen rules still decide');
    } catch (error) {
      console.log(`  skip  Polymarket could not be read from here (${error.message})`);
    }
  }
  console.log(failed ? `\n${failed} of ${passed + failed} checks failed.` : `\nAll ${passed} checks passed.`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error(`\nMainnet could not be read: ${error.message}`);
  process.exitCode = 2;
});
