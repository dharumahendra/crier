//! Shared LiteSVM helpers for Crier integration tests.
#![allow(dead_code)]

use std::path::PathBuf;

use anchor_lang::prelude::Pubkey;
use anchor_lang::solana_program::instruction::Instruction;
use anchor_lang::{AccountDeserialize, AccountSerialize, InstructionData, ToAccountMetas};
use crier::pm_amm::client::{accounts as pm_accounts, args as pm_args};
use crier::pm_amm::types::SwapDirection;
use crier::{ConfigParams, CreateCallArgs, Direction, FeedEntry};
use litesvm::types::{FailedTransactionMetadata, TransactionMetadata};
use litesvm::LiteSVM;
use pyth_solana_receiver_sdk::price_update::{PriceFeedMessage, PriceUpdateV2, VerificationLevel};
use solana_keypair::Keypair;
use solana_message::Message;
use solana_signer::Signer;
use solana_transaction::Transaction;

pub const SYSTEM_PROGRAM_ID: Pubkey = anchor_lang::pubkey!("11111111111111111111111111111111");
pub const RENT_SYSVAR_ID: Pubkey = anchor_lang::pubkey!("SysvarRent111111111111111111111111111111111");
pub const TOKEN_PROGRAM_ID: Pubkey = anchor_lang::pubkey!("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
pub const ATA_PROGRAM_ID: Pubkey = anchor_lang::pubkey!("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
pub const METAPLEX_ID: Pubkey = anchor_lang::pubkey!("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
pub const PYTH_RECEIVER_ID: Pubkey = anchor_lang::pubkey!("rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ");
pub const MUSDC_MINT: Pubkey = anchor_lang::pubkey!("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
pub const PM_DAO: Pubkey = anchor_lang::pubkey!("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");
pub const COMPUTE_BUDGET_ID: Pubkey = anchor_lang::pubkey!("ComputeBudget111111111111111111111111111111");
pub const SOL_FEED_ACCOUNT: Pubkey = anchor_lang::pubkey!("7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE");
pub const BTC_FEED_ACCOUNT: Pubkey = anchor_lang::pubkey!("4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo");

pub const SOL_FEED_ID: [u8; 32] = hex32("ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d");
pub const BTC_FEED_ID: [u8; 32] = hex32("e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43");

pub const MUSDC_DECIMALS: u8 = 6;
pub const ONE_USDC: u64 = 1_000_000;
pub const PYTH_EXPO: i32 = -8;
pub const T0: i64 = 1_765_000_000;

const fn hex32(s: &str) -> [u8; 32] {
    let b = s.as_bytes();
    let mut out = [0u8; 32];
    let mut i = 0;
    while i < 32 {
        out[i] = (nib(b[2 * i]) << 4) | nib(b[2 * i + 1]);
        i += 1;
    }
    out
}
const fn nib(c: u8) -> u8 {
    match c {
        b'0'..=b'9' => c - b'0',
        b'a'..=b'f' => c - b'a' + 10,
        _ => panic!("bad hex"),
    }
}

/// Dollars -> Pyth fixed point (expo -8).
pub fn usd(x: f64) -> i64 {
    (x * 1e8).round() as i64
}

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

pub fn fixture(name: &str) -> PathBuf {
    repo_root().join("tests/fixtures").join(name)
}

// ---------------------------------------------------------------- svm basics

pub fn setup_svm() -> LiteSVM {
    let mut svm = LiteSVM::new();
    svm.add_program_from_file(crier::ID, repo_root().join("target/deploy/crier.so"))
        .expect("crier.so missing: run `anchor build` first");
    svm.add_program_from_file(crier::pm_amm::ID, fixture("pm_amm.so")).unwrap();
    svm.add_program_from_file(METAPLEX_ID, fixture("token_metadata.so")).unwrap();
    svm.add_program_from_file(PYTH_RECEIVER_ID, fixture("pyth_receiver.so")).unwrap();
    set_mint(&mut svm, MUSDC_MINT, None, MUSDC_DECIMALS);
    svm
}

pub fn funded_keypair(svm: &mut LiteSVM, lamports: u64) -> Keypair {
    let kp = Keypair::new();
    svm.airdrop(&kp.pubkey(), lamports).unwrap();
    kp
}

pub type TxResult = Result<TransactionMetadata, FailedTransactionMetadata>;

pub fn send(svm: &mut LiteSVM, ixs: &[Instruction], payer: &Keypair, signers: &[&Keypair]) -> TxResult {
    let mut all: Vec<Instruction> = vec![set_cu_limit(1_400_000)];
    all.extend_from_slice(ixs);
    let msg = Message::new(&all, Some(&payer.pubkey()));
    let mut keys: Vec<&Keypair> = vec![payer];
    for s in signers {
        if s.pubkey() != payer.pubkey() {
            keys.push(s);
        }
    }
    let tx = Transaction::new(&keys, msg, svm.latest_blockhash());
    let res = svm.send_transaction(tx);
    svm.expire_blockhash();
    res
}

pub fn expect_ok(res: TxResult, what: &str) -> TransactionMetadata {
    match res {
        Ok(m) => m,
        Err(e) => panic!("{what} failed: {:?}\nlogs:\n{}", e.err, e.meta.logs.join("\n")),
    }
}

/// Asserts the tx failed with a custom program error code (Anchor or Crier).
pub fn expect_code(res: TxResult, code: u32) {
    match res {
        Ok(_) => panic!("expected error {code}, tx succeeded"),
        Err(e) => {
            let s = format!("{:?}", e.err);
            assert!(
                s.contains(&format!("Custom({code})")),
                "expected Custom({code}), got {s}\nlogs:\n{}",
                e.meta.logs.join("\n")
            );
        }
    }
}

pub fn crier_err(e: crier::errors::CrierError) -> u32 {
    u32::from(e)
}

pub fn set_cu_limit(units: u32) -> Instruction {
    let mut data = vec![2u8];
    data.extend_from_slice(&units.to_le_bytes());
    Instruction { program_id: COMPUTE_BUDGET_ID, accounts: vec![], data }
}

pub fn set_time(svm: &mut LiteSVM, ts: i64) {
    let mut clock: anchor_lang::prelude::Clock = svm.get_sysvar();
    clock.unix_timestamp = ts;
    svm.set_sysvar(&clock);
}

pub fn lamports(svm: &LiteSVM, key: &Pubkey) -> u64 {
    svm.get_account(key).map(|a| a.lamports).unwrap_or(0)
}

// ------------------------------------------------------------- SPL packing

fn put_option_pubkey(buf: &mut Vec<u8>, key: Option<Pubkey>) {
    match key {
        Some(k) => {
            buf.extend_from_slice(&1u32.to_le_bytes());
            buf.extend_from_slice(k.as_ref());
        }
        None => {
            buf.extend_from_slice(&0u32.to_le_bytes());
            buf.extend_from_slice(&[0u8; 32]);
        }
    }
}

fn owned_account(svm: &LiteSVM, owner: Pubkey, data: Vec<u8>) -> solana_account::Account {
    solana_account::Account {
        lamports: svm.minimum_balance_for_rent_exemption(data.len()),
        data,
        owner,
        executable: false,
        rent_epoch: 0,
    }
}

pub fn set_mint(svm: &mut LiteSVM, mint: Pubkey, authority: Option<Pubkey>, decimals: u8) {
    let mut d = Vec::with_capacity(82);
    put_option_pubkey(&mut d, authority);
    d.extend_from_slice(&0u64.to_le_bytes());
    d.push(decimals);
    d.push(1);
    put_option_pubkey(&mut d, None);
    let acc = owned_account(svm, TOKEN_PROGRAM_ID, d);
    svm.set_account(mint, acc).unwrap();
}

pub fn set_token_account(svm: &mut LiteSVM, address: Pubkey, mint: Pubkey, owner: Pubkey, amount: u64) {
    let mut d = Vec::with_capacity(165);
    d.extend_from_slice(mint.as_ref());
    d.extend_from_slice(owner.as_ref());
    d.extend_from_slice(&amount.to_le_bytes());
    put_option_pubkey(&mut d, None);
    d.push(1);
    d.extend_from_slice(&0u32.to_le_bytes());
    d.extend_from_slice(&0u64.to_le_bytes());
    d.extend_from_slice(&0u64.to_le_bytes());
    put_option_pubkey(&mut d, None);
    let acc = owned_account(svm, TOKEN_PROGRAM_ID, d);
    svm.set_account(address, acc).unwrap();
}

pub fn token_balance(svm: &LiteSVM, address: &Pubkey) -> u64 {
    let acc = svm.get_account(address).unwrap_or_else(|| panic!("token account {address} missing"));
    u64::from_le_bytes(acc.data[64..72].try_into().unwrap())
}

/// Balance, or None if the token account was closed.
pub fn token_balance_opt(svm: &LiteSVM, address: &Pubkey) -> Option<u64> {
    svm.get_account(address)
        .filter(|a| a.lamports > 0 && a.data.len() >= 72)
        .map(|a| u64::from_le_bytes(a.data[64..72].try_into().unwrap()))
}

pub fn ata(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[owner.as_ref(), TOKEN_PROGRAM_ID.as_ref(), mint.as_ref()], &ATA_PROGRAM_ID).0
}

/// Creates (or overwrites) the owner's ATA (off-curve owners allowed) with `amount`.
pub fn give_tokens(svm: &mut LiteSVM, owner: &Pubkey, mint: &Pubkey, amount: u64) -> Pubkey {
    let addr = ata(owner, mint);
    set_token_account(svm, addr, *mint, *owner, amount);
    addr
}

// ------------------------------------------------------------- Pyth updates

pub fn set_price_update_full(
    svm: &mut LiteSVM,
    address: Pubkey,
    owner: Pubkey,
    feed_id: [u8; 32],
    price: i64,
    expo: i32,
    publish_time: i64,
    level: VerificationLevel,
) {
    let update = PriceUpdateV2 {
        write_authority: Pubkey::new_unique(),
        verification_level: level,
        price_message: PriceFeedMessage {
            feed_id,
            price,
            conf: 1_000,
            exponent: expo,
            publish_time,
            prev_publish_time: publish_time - 1,
            ema_price: price,
            ema_conf: 1_000,
        },
        posted_slot: 1,
    };
    let mut data = Vec::new();
    update.try_serialize(&mut data).unwrap();
    data.resize(PriceUpdateV2::LEN, 0);
    let acc = owned_account(svm, owner, data);
    svm.set_account(address, acc).unwrap();
}

/// A posted (e.g. historical) Pyth update with an explicit `prev_publish_time`.
pub fn set_posted_update(
    svm: &mut LiteSVM,
    address: Pubkey,
    owner: Pubkey,
    feed_id: [u8; 32],
    price: i64,
    prev_publish_time: i64,
    publish_time: i64,
    level: VerificationLevel,
) {
    let update = PriceUpdateV2 {
        write_authority: Pubkey::new_unique(),
        verification_level: level,
        price_message: PriceFeedMessage {
            feed_id,
            price,
            conf: 1_000,
            exponent: PYTH_EXPO,
            publish_time,
            prev_publish_time,
            ema_price: price,
            ema_conf: 1_000,
        },
        posted_slot: 1,
    };
    let mut data = Vec::new();
    update.try_serialize(&mut data).unwrap();
    data.resize(PriceUpdateV2::LEN, 0);
    let acc = owned_account(svm, owner, data);
    svm.set_account(address, acc).unwrap();
}

pub fn resolve_exact_ix(resolver: &Pubkey, call: &Pubkey, caller: &Pubkey, market: &Pubkey, price_update: Pubkey) -> Instruction {
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::ResolveCallExact {
            resolver: *resolver,
            config: config_pda(),
            call: *call,
            caller_profile: profile_pda(caller),
            caller_authority: caller_authority(caller),
            market: *market,
            price_update,
            pm_amm_program: crier::pm_amm::ID,
        }
        .to_account_metas(None),
        data: crier::instruction::ResolveCallExact {}.data(),
    }
}

/// Writes a fully-verified sponsor feed account (owner = Pyth Receiver).
pub fn set_price(svm: &mut LiteSVM, address: Pubkey, feed_id: [u8; 32], price: i64, publish_time: i64) {
    set_price_update_full(svm, address, PYTH_RECEIVER_ID, feed_id, price, PYTH_EXPO, publish_time, VerificationLevel::Full);
}

// ------------------------------------------------------------- PDAs

pub fn config_pda() -> Pubkey {
    Pubkey::find_program_address(&[crier::CONFIG_SEED], &crier::ID).0
}
pub fn caller_authority(caller: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[crier::AUTHORITY_SEED, caller.as_ref()], &crier::ID).0
}
pub fn profile_pda(caller: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[crier::PROFILE_SEED, caller.as_ref()], &crier::ID).0
}
pub fn call_pda(market: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[crier::CALL_SEED, market.as_ref()], &crier::ID).0
}

#[derive(Clone, Copy)]
pub struct PmMarketKeys {
    pub market: Pubkey,
    pub yes_mint: Pubkey,
    pub no_mint: Pubkey,
    pub vault: Pubkey,
    pub yes_metadata: Pubkey,
    pub no_metadata: Pubkey,
}

pub fn pm_market_keys(market_id: u64) -> PmMarketKeys {
    let pid = crier::pm_amm::ID;
    let market = Pubkey::find_program_address(&[b"market", &market_id.to_le_bytes()], &pid).0;
    let yes_mint = Pubkey::find_program_address(&[b"yes_mint", market.as_ref()], &pid).0;
    let no_mint = Pubkey::find_program_address(&[b"no_mint", market.as_ref()], &pid).0;
    let vault = Pubkey::find_program_address(&[b"vault", market.as_ref()], &pid).0;
    let md = |mint: &Pubkey| {
        Pubkey::find_program_address(&[b"metadata", METAPLEX_ID.as_ref(), mint.as_ref()], &METAPLEX_ID).0
    };
    PmMarketKeys { market, yes_metadata: md(&yes_mint), no_metadata: md(&no_mint), yes_mint, no_mint, vault }
}

pub fn lp_position(market: &Pubkey, owner: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[b"lp", market.as_ref(), owner.as_ref()], &crier::pm_amm::ID).0
}

// ------------------------------------------------------------- readers

fn read<T: AccountDeserialize>(svm: &LiteSVM, key: &Pubkey) -> T {
    let acc = svm.get_account(key).unwrap_or_else(|| panic!("account {key} missing"));
    T::try_deserialize(&mut acc.data.as_slice()).unwrap()
}
pub fn read_market(svm: &LiteSVM, key: &Pubkey) -> crier::pm_amm::accounts::Market {
    read(svm, key)
}
pub fn read_call(svm: &LiteSVM, key: &Pubkey) -> crier::Call {
    read(svm, key)
}
pub fn read_profile(svm: &LiteSVM, key: &Pubkey) -> crier::CallerProfile {
    read(svm, key)
}
pub fn read_config(svm: &LiteSVM) -> crier::Config {
    read(svm, &config_pda())
}

// ------------------------------------------------------------- config

pub fn feed_entry(symbol: &str, feed_id: [u8; 32], account: Pubkey, delay: i64) -> FeedEntry {
    let mut sym = [0u8; 8];
    sym[..symbol.len()].copy_from_slice(symbol.as_bytes());
    FeedEntry { feed_id, symbol: sym, price_account: account, sigma_bps: 8_000, max_publish_delay: delay }
}

pub fn default_params(treasury: Pubkey) -> ConfigParams {
    ConfigParams {
        treasury,
        collateral_mint: MUSDC_MINT,
        fee_split_bps: 2_000,
        max_create_age: 180,
        void_after: 86_400,
        max_open_calls: 10,
        feeds: vec![
            feed_entry("SOL", SOL_FEED_ID, SOL_FEED_ACCOUNT, 75),
            feed_entry("BTC", BTC_FEED_ID, BTC_FEED_ACCOUNT, 150),
        ],
    }
}

pub fn init_config_ix(admin: &Pubkey, params: ConfigParams) -> Instruction {
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::InitConfig { admin: *admin, config: config_pda(), system_program: SYSTEM_PROGRAM_ID }
            .to_account_metas(None),
        data: crier::instruction::InitConfig { params }.data(),
    }
}

pub fn update_config_ix(admin: &Pubkey, params: ConfigParams) -> Instruction {
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::UpdateConfig { admin: *admin, config: config_pda() }.to_account_metas(None),
        data: crier::instruction::UpdateConfig { params }.data(),
    }
}

pub fn set_keeper_ix(admin: &Pubkey, keeper: Pubkey) -> Instruction {
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::UpdateConfig { admin: *admin, config: config_pda() }.to_account_metas(None),
        data: crier::instruction::SetKeeper { keeper }.data(),
    }
}

pub fn set_exact_only_ix(admin: &Pubkey, exact_only: bool) -> Instruction {
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::UpdateConfig { admin: *admin, config: config_pda() }.to_account_metas(None),
        data: crier::instruction::SetExactOnly { exact_only }.data(),
    }
}

// ------------------------------------------------------------- environment

pub struct Env {
    pub svm: LiteSVM,
    pub admin: Keypair,
    pub treasury: Keypair,
    pub relayer: Keypair,
    next_market_id: u64,
}

/// Config initialized; SOL = $66.00 and BTC = $42,000 published at T0 - 10.
pub fn setup_env() -> Env {
    let mut svm = setup_svm();
    set_time(&mut svm, T0);
    let admin = funded_keypair(&mut svm, 10_000_000_000);
    let treasury = funded_keypair(&mut svm, 1_000_000_000);
    let relayer = funded_keypair(&mut svm, 100_000_000_000);
    let ix = init_config_ix(&admin.pubkey(), default_params(treasury.pubkey()));
    expect_ok(send(&mut svm, &[ix], &admin, &[]), "init_config");
    set_price(&mut svm, SOL_FEED_ACCOUNT, SOL_FEED_ID, usd(66.0), T0 - 10);
    set_price(&mut svm, BTC_FEED_ACCOUNT, BTC_FEED_ID, usd(42_000.0), T0 - 10);
    Env { svm, admin, treasury, relayer, next_market_id: 1_000 }
}

impl Env {
    pub fn now(&self) -> i64 {
        let clock: anchor_lang::prelude::Clock = self.svm.get_sysvar();
        clock.unix_timestamp
    }
    pub fn new_market_id(&mut self) -> u64 {
        self.next_market_id += 1;
        self.next_market_id
    }
    pub fn caller(&mut self) -> Keypair {
        funded_keypair(&mut self.svm, 10_000_000)
    }
}

/// SOL Above $70 (target expo -2) in one hour, P0 = 35%.
pub fn sol_above_70(market_id: u64, end_ts: i64) -> CreateCallArgs {
    CreateCallArgs {
        market_id,
        feed_id: SOL_FEED_ID,
        direction: Direction::Above,
        target_price: 7_000,
        target_expo: -2,
        end_ts,
        initial_price_bps: 3_500,
        name: "SOL > $70".to_string(),
        thesis_hash: [7u8; 32],
    }
}

pub fn create_call_ix(caller: &Pubkey, payer: &Pubkey, price_account: Pubkey, args: CreateCallArgs) -> (Instruction, PmMarketKeys, Pubkey) {
    let k = pm_market_keys(args.market_id);
    let call = call_pda(&k.market);
    let ix = Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::CreateCall {
            caller: *caller,
            payer: *payer,
            config: config_pda(),
            caller_authority: caller_authority(caller),
            caller_profile: profile_pda(caller),
            call,
            price_update: price_account,
            market: k.market,
            collateral_mint: MUSDC_MINT,
            yes_mint: k.yes_mint,
            no_mint: k.no_mint,
            vault: k.vault,
            yes_metadata: k.yes_metadata,
            no_metadata: k.no_metadata,
            token_metadata_program: METAPLEX_ID,
            pm_amm_program: crier::pm_amm::ID,
            system_program: SYSTEM_PROGRAM_ID,
            token_program: TOKEN_PROGRAM_ID,
            rent: RENT_SYSVAR_ID,
        }
        .to_account_metas(None),
        data: crier::instruction::CreateCall { args }.data(),
    };
    (ix, k, call)
}

pub struct CreatedCall {
    pub keys: PmMarketKeys,
    pub call: Pubkey,
    pub end_ts: i64,
}

/// Creates a SOL Above $70 call ending in one hour, paid by the relayer.
pub fn create_default_call(env: &mut Env, caller: &Keypair) -> CreatedCall {
    let id = env.new_market_id();
    let end_ts = env.now() + 3_600;
    create_call_with(env, caller, sol_above_70(id, end_ts), SOL_FEED_ACCOUNT)
}

pub fn create_call_with(env: &mut Env, caller: &Keypair, args: crier::CreateCallArgs, price_account: Pubkey) -> CreatedCall {
    let end_ts = args.end_ts;
    let (ix, keys, call) = create_call_ix(&caller.pubkey(), &env.relayer.pubkey(), price_account, args);
    let relayer = env.relayer.insecure_clone();
    expect_ok(send(&mut env.svm, &[ix], &relayer, &[caller]), "create_call");
    CreatedCall { keys, call, end_ts }
}

pub fn resolve_ix(resolver: &Pubkey, call: &Pubkey, caller: &Pubkey, market: &Pubkey, price_account: Pubkey) -> Instruction {
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::ResolveCall {
            resolver: *resolver,
            config: config_pda(),
            call: *call,
            caller_profile: profile_pda(caller),
            caller_authority: caller_authority(caller),
            market: *market,
            price_update: price_account,
            pm_amm_program: crier::pm_amm::ID,
        }
        .to_account_metas(None),
        data: crier::instruction::ResolveCall {}.data(),
    }
}

// ------------------------------------------------------------- pm-AMM client ixs

pub fn deposit_ix(signer: &Pubkey, k: &PmMarketKeys, user_collateral: Pubkey, amount: u64) -> Instruction {
    Instruction {
        program_id: crier::pm_amm::ID,
        accounts: pm_accounts::DepositLiquidity {
            signer: *signer,
            market: k.market,
            collateral_mint: MUSDC_MINT,
            vault: k.vault,
            user_collateral,
            lp_position: lp_position(&k.market, signer),
            system_program: SYSTEM_PROGRAM_ID,
            token_program: TOKEN_PROGRAM_ID,
        }
        .to_account_metas(None),
        data: pm_args::DepositLiquidity { amount }.data(),
    }
}

pub struct Trader {
    pub kp: Keypair,
    pub usdc: Pubkey,
    pub yes: Pubkey,
    pub no: Pubkey,
}

pub fn trader(svm: &mut LiteSVM, k: &PmMarketKeys, usdc_amount: u64) -> Trader {
    let kp = funded_keypair(svm, 1_000_000_000);
    let usdc = give_tokens(svm, &kp.pubkey(), &MUSDC_MINT, usdc_amount);
    let yes = give_tokens(svm, &kp.pubkey(), &k.yes_mint, 0);
    let no = give_tokens(svm, &kp.pubkey(), &k.no_mint, 0);
    Trader { kp, usdc, yes, no }
}

pub fn swap_ix(t: &Trader, k: &PmMarketKeys, direction: SwapDirection, amount_in: u64, creator_usdc: Pubkey) -> Instruction {
    let dao_usdc = ata(&PM_DAO, &MUSDC_MINT);
    Instruction {
        program_id: crier::pm_amm::ID,
        accounts: pm_accounts::Swap {
            signer: t.kp.pubkey(),
            market: k.market,
            collateral_mint: MUSDC_MINT,
            yes_mint: k.yes_mint,
            no_mint: k.no_mint,
            vault: k.vault,
            user_collateral: t.usdc,
            user_yes: t.yes,
            user_no: t.no,
            dao_usdc,
            creator_usdc: Some(creator_usdc),
            token_program: TOKEN_PROGRAM_ID,
        }
        .to_account_metas(None),
        data: pm_args::Swap { direction, amount_in, min_output: 1 }.data(),
    }
}

pub fn claim_ix(t: &Trader, k: &PmMarketKeys, amount: u64) -> Instruction {
    Instruction {
        program_id: crier::pm_amm::ID,
        accounts: pm_accounts::ClaimWinnings {
            signer: t.kp.pubkey(),
            market: k.market,
            collateral_mint: MUSDC_MINT,
            yes_mint: k.yes_mint,
            no_mint: k.no_mint,
            vault: k.vault,
            user_yes: t.yes,
            user_no: t.no,
            user_collateral: t.usdc,
            token_program: TOKEN_PROGRAM_ID,
        }
        .to_account_metas(None),
        data: pm_args::ClaimWinnings { amount }.data(),
    }
}
