//! T1.7: mark_stale (TC-P26) and B4 trustless settlement of stale calls (TC-P27).
mod common;

use anchor_lang::prelude::Pubkey;
use anchor_lang::solana_program::instruction::Instruction;
use anchor_lang::{InstructionData, ToAccountMetas};
use common::*;
use crier::errors::CrierError;
use crier::{CallStatus, Outcome};
use solana_signer::Signer;

fn mark_stale_ix(call: &Pubkey, caller: &Pubkey) -> Instruction {
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::MarkStale { config: config_pda(), call: *call, caller_profile: profile_pda(caller) }
            .to_account_metas(None),
        data: crier::instruction::MarkStale {}.data(),
    }
}


#[test]
fn tc_p26_mark_stale_after_void_period() {
    let mut env = setup_env();
    let caller = env.caller();
    let c = create_default_call(&mut env, &caller);
    let anyone = funded_keypair(&mut env.svm, 100_000_000);

    set_time(&mut env.svm, c.end_ts + 86_400 - 1);
    expect_code(send(&mut env.svm, &[mark_stale_ix(&c.call, &caller.pubkey())], &anyone, &[]), crier_err(CrierError::NotExpired));

    set_time(&mut env.svm, c.end_ts + 86_400);
    expect_ok(send(&mut env.svm, &[mark_stale_ix(&c.call, &caller.pubkey())], &anyone, &[]), "mark_stale");
    assert_eq!(read_call(&env.svm, &c.call).status, CallStatus::Stale);
    assert_eq!(read_profile(&env.svm, &profile_pda(&caller.pubkey())).open_calls, 0);

    // normal resolution is closed for a stale call
    set_price(&mut env.svm, SOL_FEED_ACCOUNT, SOL_FEED_ID, usd(71.0), c.end_ts + 5);
    let ix = resolve_ix(&anyone.pubkey(), &c.call, &caller.pubkey(), &c.keys.market, SOL_FEED_ACCOUNT);
    expect_code(send(&mut env.svm, &[ix], &anyone, &[]), crier_err(CrierError::CallStale));
    // and it cannot be marked twice
    expect_code(send(&mut env.svm, &[mark_stale_ix(&c.call, &caller.pubkey())], &anyone, &[]), crier_err(CrierError::CallStale));
}

/// B4 (replaces admin resolution): anyone settles a Stale call days later from
/// the unique first Pyth price after end_ts; no other price is accepted.
#[test]
fn tc_p27_stale_call_resolves_trustlessly_from_the_first_price() {
    let mut env = setup_env();
    let caller = env.caller();
    let c = create_default_call(&mut env, &caller);
    let anyone = funded_keypair(&mut env.svm, 100_000_000);

    set_time(&mut env.svm, c.end_ts + 86_400);
    expect_ok(send(&mut env.svm, &[mark_stale_ix(&c.call, &caller.pubkey())], &anyone, &[]), "mark_stale");
    set_time(&mut env.svm, c.end_ts + 3 * 86_400);

    let posted = Pubkey::new_unique();
    let try_with = |env: &mut Env, prev: i64, publish: i64, level, owner| {
        set_posted_update(&mut env.svm, posted, owner, SOL_FEED_ID, usd(71.0), prev, publish, level);
        let ix = resolve_exact_ix(&anyone.pubkey(), &c.call, &caller.pubkey(), &c.keys.market, posted);
        send(&mut env.svm, &[ix], &anyone, &[])
    };
    use pyth_solana_receiver_sdk::price_update::VerificationLevel as V;
    // a later price (not the first after the deadline) and one before it are refused
    expect_code(try_with(&mut env, c.end_ts + 1, c.end_ts + 2, V::Full, PYTH_RECEIVER_ID), crier_err(CrierError::NotFirstPriceAfterEnd));
    expect_code(try_with(&mut env, c.end_ts - 2, c.end_ts - 1, V::Full, PYTH_RECEIVER_ID), crier_err(CrierError::NotFirstPriceAfterEnd));
    // partial verification refused; a forged account not owned by the Pyth Receiver refused by Anchor
    expect_code(try_with(&mut env, c.end_ts - 1, c.end_ts, V::Partial { num_signatures: 13 }, PYTH_RECEIVER_ID), crier_err(CrierError::InsufficientVerification));
    assert!(try_with(&mut env, c.end_ts - 1, c.end_ts, V::Full, Pubkey::new_unique()).is_err(), "forged owner");

    // the straddling update settles it
    expect_ok(try_with(&mut env, c.end_ts - 1, c.end_ts + 1, V::Full, PYTH_RECEIVER_ID), "resolve_call_exact");
    let call = read_call(&env.svm, &c.call);
    assert_eq!(call.status, CallStatus::Resolved);
    assert_eq!(call.outcome, Outcome::Yes);
    assert!(!call.admin_resolved);
    assert_eq!(call.resolved_publish_time, c.end_ts + 1);
    assert!(read_market(&env.svm, &c.keys.market).resolved);
    let p = read_profile(&env.svm, &profile_pda(&caller.pubkey()));
    assert_eq!((p.calls_won, p.calls_lost, p.open_calls), (1, 0, 0), "counted once, open count not decremented twice");

    // once
    expect_code(try_with(&mut env, c.end_ts - 1, c.end_ts + 1, V::Full, PYTH_RECEIVER_ID), crier_err(CrierError::AlreadyResolved));
}

/// B8: with exact_only on, the sponsor path (resolver may pick between in-window
/// updates) is closed; only the unique first price settles. Only the admin flips it.
#[test]
fn exact_only_closes_the_sponsor_path() {
    let mut env = setup_env();
    let caller = env.caller();
    let c = create_default_call(&mut env, &caller);
    let anyone = funded_keypair(&mut env.svm, 100_000_000);
    let admin = env.admin.insecure_clone();

    expect_code(send(&mut env.svm, &[set_exact_only_ix(&anyone.pubkey(), true)], &anyone, &[]), crier_err(CrierError::Unauthorized));
    expect_ok(send(&mut env.svm, &[set_exact_only_ix(&admin.pubkey(), true)], &admin, &[]), "set_exact_only");
    assert!(read_config(&env.svm).exact_only);

    set_time(&mut env.svm, c.end_ts + 5);
    set_price(&mut env.svm, SOL_FEED_ACCOUNT, SOL_FEED_ID, usd(71.0), c.end_ts + 5);
    let ix = resolve_ix(&anyone.pubkey(), &c.call, &caller.pubkey(), &c.keys.market, SOL_FEED_ACCOUNT);
    expect_code(send(&mut env.svm, &[ix], &anyone, &[]), crier_err(CrierError::ExactResolutionOnly));

    let posted = Pubkey::new_unique();
    set_posted_update(&mut env.svm, posted, PYTH_RECEIVER_ID, SOL_FEED_ID, usd(71.0), c.end_ts - 1, c.end_ts + 1, pyth_solana_receiver_sdk::price_update::VerificationLevel::Full);
    let ix = resolve_exact_ix(&anyone.pubkey(), &c.call, &caller.pubkey(), &c.keys.market, posted);
    expect_ok(send(&mut env.svm, &[ix], &anyone, &[]), "resolve_call_exact");
    assert_eq!(read_call(&env.svm, &c.call).outcome, Outcome::Yes);
}

#[test]
fn resolve_exact_also_settles_an_open_call_but_not_before_the_end() {
    let mut env = setup_env();
    let caller = env.caller();
    let c = create_default_call(&mut env, &caller);
    let anyone = funded_keypair(&mut env.svm, 100_000_000);
    let posted = Pubkey::new_unique();
    set_posted_update(&mut env.svm, posted, PYTH_RECEIVER_ID, SOL_FEED_ID, usd(69.0), c.end_ts - 1, c.end_ts, pyth_solana_receiver_sdk::price_update::VerificationLevel::Full);
    let ix = resolve_exact_ix(&anyone.pubkey(), &c.call, &caller.pubkey(), &c.keys.market, posted);
    set_time(&mut env.svm, c.end_ts - 1);
    expect_code(send(&mut env.svm, &[ix.clone()], &anyone, &[]), crier_err(CrierError::NotExpired));
    set_time(&mut env.svm, c.end_ts + 600);
    expect_ok(send(&mut env.svm, &[ix], &anyone, &[]), "resolve_call_exact (open)");
    assert_eq!(read_call(&env.svm, &c.call).outcome, Outcome::No);
    let p = read_profile(&env.svm, &profile_pda(&caller.pubkey()));
    assert_eq!((p.calls_won, p.calls_lost, p.open_calls), (0, 1, 0));
}
