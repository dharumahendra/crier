//! Shared LiteSVM helpers for Crier integration tests.
#![allow(dead_code)]

use std::path::PathBuf;

use anchor_lang::prelude::Pubkey;
use anchor_lang::solana_program::instruction::{AccountMeta, Instruction};
use litesvm::LiteSVM;
use solana_keypair::Keypair;
use solana_message::Message;
use solana_signer::Signer;
use solana_transaction::Transaction;

pub const TOKEN_PROGRAM_ID: Pubkey =
    anchor_lang::pubkey!("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
pub const ATA_PROGRAM_ID: Pubkey =
    anchor_lang::pubkey!("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
pub const METAPLEX_ID: Pubkey =
    anchor_lang::pubkey!("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
pub const PYTH_RECEIVER_ID: Pubkey =
    anchor_lang::pubkey!("rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ");
pub const MUSDC_MINT: Pubkey =
    anchor_lang::pubkey!("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
pub const PM_DAO: Pubkey = anchor_lang::pubkey!("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");
pub const COMPUTE_BUDGET_ID: Pubkey =
    anchor_lang::pubkey!("ComputeBudget111111111111111111111111111111");

pub const MUSDC_DECIMALS: u8 = 6;
pub const ONE_USDC: u64 = 1_000_000;

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

pub fn fixture(name: &str) -> PathBuf {
    repo_root().join("tests/fixtures").join(name)
}

/// LiteSVM with Crier, pm-AMM, Metaplex and Pyth Receiver loaded, and an mUSDC mint.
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

pub fn send(
    svm: &mut LiteSVM,
    ixs: &[Instruction],
    payer: &Keypair,
    signers: &[&Keypair],
) -> Result<litesvm::types::TransactionMetadata, litesvm::types::FailedTransactionMetadata> {
    let mut all: Vec<Instruction> = vec![set_cu_limit(1_400_000)];
    all.extend_from_slice(ixs);
    let msg = Message::new(&all, Some(&payer.pubkey()));
    let mut keys: Vec<&Keypair> = vec![payer];
    keys.extend_from_slice(signers);
    let tx = Transaction::new(&keys, msg, svm.latest_blockhash());
    let res = svm.send_transaction(tx);
    svm.expire_blockhash();
    res
}

pub fn set_cu_limit(units: u32) -> Instruction {
    let mut data = vec![2u8];
    data.extend_from_slice(&units.to_le_bytes());
    Instruction { program_id: COMPUTE_BUDGET_ID, accounts: vec![], data }
}

pub fn set_unix_timestamp(svm: &mut LiteSVM, ts: i64) {
    let mut clock: anchor_lang::prelude::Clock = svm.get_sysvar();
    clock.unix_timestamp = ts;
    svm.set_sysvar(&clock);
}

pub fn now(svm: &LiteSVM) -> i64 {
    let clock: anchor_lang::prelude::Clock = svm.get_sysvar();
    clock.unix_timestamp
}

// ---------- SPL Token account packing (no spl crates needed) ----------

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

fn token_owned_account(svm: &LiteSVM, data: Vec<u8>) -> solana_account::Account {
    let lamports = svm.minimum_balance_for_rent_exemption(data.len());
    solana_account::Account {
        lamports,
        data,
        owner: TOKEN_PROGRAM_ID,
        executable: false,
        rent_epoch: 0,
    }
}

pub fn set_mint(svm: &mut LiteSVM, mint: Pubkey, authority: Option<Pubkey>, decimals: u8) {
    let mut d = Vec::with_capacity(82);
    put_option_pubkey(&mut d, authority);
    d.extend_from_slice(&0u64.to_le_bytes()); // supply
    d.push(decimals);
    d.push(1); // is_initialized
    put_option_pubkey(&mut d, None); // freeze authority
    let acc = token_owned_account(svm, d);
    svm.set_account(mint, acc).unwrap();
}

pub fn set_token_account(svm: &mut LiteSVM, address: Pubkey, mint: Pubkey, owner: Pubkey, amount: u64) {
    let mut d = Vec::with_capacity(165);
    d.extend_from_slice(mint.as_ref());
    d.extend_from_slice(owner.as_ref());
    d.extend_from_slice(&amount.to_le_bytes());
    put_option_pubkey(&mut d, None); // delegate
    d.push(1); // state = Initialized
    d.extend_from_slice(&0u32.to_le_bytes()); // is_native: None
    d.extend_from_slice(&0u64.to_le_bytes());
    d.extend_from_slice(&0u64.to_le_bytes()); // delegated_amount
    put_option_pubkey(&mut d, None); // close authority
    assert_eq!(d.len(), 165);
    let acc = token_owned_account(svm, d);
    svm.set_account(address, acc).unwrap();
}

pub fn token_balance(svm: &LiteSVM, address: &Pubkey) -> u64 {
    let acc = svm.get_account(address).expect("token account missing");
    u64::from_le_bytes(acc.data[64..72].try_into().unwrap())
}

pub fn ata(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[owner.as_ref(), TOKEN_PROGRAM_ID.as_ref(), mint.as_ref()],
        &ATA_PROGRAM_ID,
    )
    .0
}

/// Creates an ATA (off-curve owners allowed) holding `amount`.
pub fn give_tokens(svm: &mut LiteSVM, owner: &Pubkey, mint: &Pubkey, amount: u64) -> Pubkey {
    let addr = ata(owner, mint);
    set_token_account(svm, addr, *mint, *owner, amount);
    addr
}

// ---------- pm-AMM / Crier PDAs ----------

pub fn caller_authority(caller: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[crier::AUTHORITY_SEED, caller.as_ref()], &crier::ID)
}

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
        Pubkey::find_program_address(
            &[b"metadata", METAPLEX_ID.as_ref(), mint.as_ref()],
            &METAPLEX_ID,
        )
        .0
    };
    PmMarketKeys {
        market,
        yes_metadata: md(&yes_mint),
        no_metadata: md(&no_mint),
        yes_mint,
        no_mint,
        vault,
    }
}

pub fn lp_position(market: &Pubkey, owner: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[b"lp", market.as_ref(), owner.as_ref()], &crier::pm_amm::ID).0
}

pub fn read_market(svm: &LiteSVM, market: &Pubkey) -> crier::pm_amm::accounts::Market {
    use anchor_lang::AccountDeserialize;
    let acc = svm.get_account(market).expect("market missing");
    crier::pm_amm::accounts::Market::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

pub fn meta(pubkey: Pubkey, is_signer: bool, is_writable: bool) -> AccountMeta {
    AccountMeta { pubkey, is_signer, is_writable }
}
