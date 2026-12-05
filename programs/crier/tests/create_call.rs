//! T1.4: create_call (TC-P01..P08, P28 + account checks).
mod common;

use anchor_lang::prelude::Pubkey;
use common::*;
use crier::errors::CrierError;
use crier::{CallStatus, Direction, Outcome};
use pyth_solana_receiver_sdk::price_update::VerificationLevel;
use solana_signer::Signer;

fn try_create(env: &mut Env, caller: &solana_keypair::Keypair, args: crier::CreateCallArgs, price_account: Pubkey) -> TxResult {
    let (ix, _, _) = create_call_ix(&caller.pubkey(), &env.relayer.pubkey(), price_account, args);
    let relayer = env.relayer.insecure_clone();
    send(&mut env.svm, &[ix], &relayer, &[caller])
}

#[test]
fn tc_p01_p02_create_valid_call() {
    let mut env = setup_env();
    let caller = env.caller();
    let caller_lamports = lamports(&env.svm, &caller.pubkey());
    let c = create_default_call(&mut env, &caller);

    // pm-AMM market exists with the caller PDA as authority
    let market = read_market(&env.svm, &c.keys.market);
    assert_eq!(market.authority, caller_authority(&caller.pubkey()));
    assert_eq!(market.end_ts, c.end_ts);
    assert_eq!(market.collateral_mint, MUSDC_MINT);
    assert_eq!(market.initial_price_bps, 3_500);

    // Call stored with the Pyth price used at creation (TC-P02)
    let call = read_call(&env.svm, &c.call);
    assert_eq!(call.caller, caller.pubkey());
    assert_eq!(call.pm_market, c.keys.market);
    assert_eq!(call.feed_id, SOL_FEED_ID);
    assert_eq!(call.direction, Direction::Above);
    assert_eq!((call.target_price, call.target_expo), (7_000, -2));
    assert_eq!((call.created_price, call.created_expo), (usd(66.0), PYTH_EXPO));
    assert_eq!(call.created_publish_time, T0 - 10);
    assert_eq!(call.created_ts, T0);
    assert_eq!(call.status, CallStatus::Open);
    assert_eq!(call.outcome, Outcome::Pending);
    assert_eq!(call.thesis_hash, [7u8; 32]);

    let profile = read_profile(&env.svm, &profile_pda(&caller.pubkey()));
    assert_eq!(profile.caller, caller.pubkey());
    assert_eq!(profile.open_calls, 1);
    assert_eq!(profile.calls_total, 1);
    assert_eq!(profile.created_ts, T0);

    // Relayer pays everything; the caller only signs.
    assert_eq!(lamports(&env.svm, &caller.pubkey()), caller_lamports);
}

#[test]
fn tc_p03_rejects_stale_price() {
    let mut env = setup_env();
    set_price(&mut env.svm, SOL_FEED_ACCOUNT, SOL_FEED_ID, usd(66.0), T0 - 200);
    let caller = env.caller();
    let id = env.new_market_id();
    let res = try_create(&mut env, &caller, sol_above_70(id, T0 + 3_600), SOL_FEED_ACCOUNT);
    expect_code(res, crier_err(CrierError::StalePrice));
}

#[test]
fn tc_p04_rejects_feed_not_allowed() {
    let mut env = setup_env();
    let caller = env.caller();
    let id = env.new_market_id();
    let mut args = sol_above_70(id, T0 + 3_600);
    args.feed_id = [9u8; 32];
    expect_code(try_create(&mut env, &caller, args, SOL_FEED_ACCOUNT), crier_err(CrierError::FeedNotAllowed));
}

#[test]
fn rejects_price_account_of_another_feed() {
    let mut env = setup_env();
    let caller = env.caller();
    let id = env.new_market_id();
    let res = try_create(&mut env, &caller, sol_above_70(id, T0 + 3_600), BTC_FEED_ACCOUNT);
    expect_code(res, crier_err(CrierError::FeedMismatch));
}

#[test]
fn rejects_genuine_update_at_unconfigured_address() {
    let mut env = setup_env();
    let rogue = Pubkey::new_unique();
    set_price(&mut env.svm, rogue, SOL_FEED_ID, usd(66.0), T0 - 5);
    let caller = env.caller();
    let id = env.new_market_id();
    expect_code(
        try_create(&mut env, &caller, sol_above_70(id, T0 + 3_600), rogue),
        crier_err(CrierError::WrongPriceAccount),
    );
}

#[test]
fn rejects_partially_verified_price() {
    let mut env = setup_env();
    set_price_update_full(
        &mut env.svm,
        SOL_FEED_ACCOUNT,
        PYTH_RECEIVER_ID,
        SOL_FEED_ID,
        usd(66.0),
        PYTH_EXPO,
        T0 - 5,
        VerificationLevel::Partial { num_signatures: 5 },
    );
    let caller = env.caller();
    let id = env.new_market_id();
    expect_code(
        try_create(&mut env, &caller, sol_above_70(id, T0 + 3_600), SOL_FEED_ACCOUNT),
        crier_err(CrierError::InsufficientVerification),
    );
}

#[test]
fn tc_p05_p06_rejects_bad_expiry() {
    let mut env = setup_env();
    let caller = env.caller();
    let id = env.new_market_id();
    expect_code(
        try_create(&mut env, &caller, sol_above_70(id, T0 + 300), SOL_FEED_ACCOUNT),
        crier_err(CrierError::EndTooSoon),
    );
    let id = env.new_market_id();
    expect_code(
        try_create(&mut env, &caller, sol_above_70(id, T0 + 31 * 86_400), SOL_FEED_ACCOUNT),
        crier_err(CrierError::EndTooFar),
    );
    // boundaries are accepted
    let id = env.new_market_id();
    expect_ok(try_create(&mut env, &caller, sol_above_70(id, T0 + 15 * 60), SOL_FEED_ACCOUNT), "15 min");
}

#[test]
fn tc_p07_rejects_target_out_of_band() {
    let mut env = setup_env();
    let caller = env.caller();
    let id = env.new_market_id();
    let mut args = sol_above_70(id, T0 + 3_600);
    args.target_price = 20_000; // $200 vs spot $66
    expect_code(try_create(&mut env, &caller, args, SOL_FEED_ACCOUNT), crier_err(CrierError::TargetOutOfBand));
}

#[test]
fn rejects_inconsistent_initial_price() {
    let mut env = setup_env();
    let caller = env.caller();
    let id = env.new_market_id();
    let mut args = sol_above_70(id, T0 + 3_600);
    args.initial_price_bps = 6_000; // Above $70 with spot $66 cannot start above 50%
    expect_code(try_create(&mut env, &caller, args, SOL_FEED_ACCOUNT), crier_err(CrierError::BadInitialPrice));
}

#[test]
fn rejects_wrong_collateral_mint() {
    let mut env = setup_env();
    let fake_mint = Pubkey::new_unique();
    set_mint(&mut env.svm, fake_mint, None, 6);
    let caller = env.caller();
    let id = env.new_market_id();
    let (mut ix, _, _) = create_call_ix(&caller.pubkey(), &env.relayer.pubkey(), SOL_FEED_ACCOUNT, sol_above_70(id, T0 + 3_600));
    for m in ix.accounts.iter_mut() {
        if m.pubkey == MUSDC_MINT {
            m.pubkey = fake_mint;
        }
    }
    let relayer = env.relayer.insecure_clone();
    expect_code(send(&mut env.svm, &[ix], &relayer, &[&caller]), crier_err(CrierError::WrongCollateralMint));
}

#[test]
fn tc_p08_limits_open_calls() {
    let mut env = setup_env();
    let caller = env.caller();
    for _ in 0..10 {
        create_default_call(&mut env, &caller);
    }
    assert_eq!(read_profile(&env.svm, &profile_pda(&caller.pubkey())).open_calls, 10);
    let id = env.new_market_id();
    expect_code(
        try_create(&mut env, &caller, sol_above_70(id, T0 + 3_600), SOL_FEED_ACCOUNT),
        crier_err(CrierError::TooManyOpenCalls),
    );
}

#[test]
fn tc_p28_authority_top_up() {
    let mut env = setup_env();
    let caller = env.caller();
    let authority = caller_authority(&caller.pubkey());
    let min0 = env.svm.minimum_balance_for_rent_exemption(0);
    assert_eq!(lamports(&env.svm, &authority), 0);

    let r0 = lamports(&env.svm, &env.relayer.pubkey());
    create_default_call(&mut env, &caller);
    let r1 = lamports(&env.svm, &env.relayer.pubkey());
    let pda = env.svm.get_account(&authority).unwrap();
    assert_eq!(pda.owner, SYSTEM_PROGRAM_ID);
    assert!(pda.data.is_empty());
    assert!(pda.lamports >= min0);
    let first_cost = r0 - r1;

    create_default_call(&mut env, &caller);
    let r2 = lamports(&env.svm, &env.relayer.pubkey());
    let pda2 = env.svm.get_account(&authority).unwrap();
    assert_eq!(pda2.owner, SYSTEM_PROGRAM_ID);
    assert!(pda2.data.is_empty());
    assert!(pda2.lamports >= min0);
    let second_cost = r1 - r2;
    println!("relayer cost: first call {first_cost} lamports, second {second_cost}");
    // Second call reuses the PDA's leftover and needs no new profile rent.
    assert!(second_cost < first_cost);
    // Bound: never more than ~0.06 SOL per call (rent + Metaplex fees + call account).
    assert!(first_cost < 60_000_000, "first call cost {first_cost}");
}

#[test]
fn caller_can_pay_for_itself() {
    let mut env = setup_env();
    let caller = funded_keypair(&mut env.svm, 1_000_000_000);
    let id = env.new_market_id();
    let (ix, k, _) = create_call_ix(&caller.pubkey(), &caller.pubkey(), SOL_FEED_ACCOUNT, sol_above_70(id, T0 + 3_600));
    expect_ok(send(&mut env.svm, &[ix], &caller, &[]), "self-paid create");
    assert_eq!(read_market(&env.svm, &k.market).authority, caller_authority(&caller.pubkey()));
}
