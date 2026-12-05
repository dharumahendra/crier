//! T1.7: mark_stale / admin_resolve_stale (TC-P26, P27).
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

fn admin_resolve_ix(admin: &Pubkey, call: &Pubkey, caller: &Pubkey, market: &Pubkey, yes_wins: bool) -> Instruction {
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::AdminResolveStale {
            admin: *admin,
            config: config_pda(),
            call: *call,
            caller_profile: profile_pda(caller),
            caller_authority: caller_authority(caller),
            market: *market,
            pm_amm_program: crier::pm_amm::ID,
        }
        .to_account_metas(None),
        data: crier::instruction::AdminResolveStale { yes_wins }.data(),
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

#[test]
fn tc_p27_admin_resolves_stale_call() {
    let mut env = setup_env();
    let caller = env.caller();
    let c = create_default_call(&mut env, &caller);
    let open = create_default_call(&mut env, &caller);
    let admin = env.admin.insecure_clone();
    let intruder = funded_keypair(&mut env.svm, 100_000_000);

    set_time(&mut env.svm, c.end_ts + 86_400);
    expect_ok(send(&mut env.svm, &[mark_stale_ix(&c.call, &caller.pubkey())], &intruder, &[]), "mark_stale");

    // non-admin rejected
    let ix = admin_resolve_ix(&intruder.pubkey(), &c.call, &caller.pubkey(), &c.keys.market, true);
    expect_code(send(&mut env.svm, &[ix], &intruder, &[]), crier_err(CrierError::Unauthorized));

    // open call rejected
    let ix = admin_resolve_ix(&admin.pubkey(), &open.call, &caller.pubkey(), &open.keys.market, true);
    expect_code(send(&mut env.svm, &[ix], &admin, &[]), crier_err(CrierError::NotStale));

    // admin settles the stale call
    let ix = admin_resolve_ix(&admin.pubkey(), &c.call, &caller.pubkey(), &c.keys.market, false);
    expect_ok(send(&mut env.svm, &[ix], &admin, &[]), "admin_resolve_stale");
    let call = read_call(&env.svm, &c.call);
    assert_eq!(call.status, CallStatus::Resolved);
    assert_eq!(call.outcome, Outcome::No);
    assert!(call.admin_resolved);
    let market = read_market(&env.svm, &c.keys.market);
    assert!(market.resolved);
    assert_eq!(market.winning_side, 2);
    let p = read_profile(&env.svm, &profile_pda(&caller.pubkey()));
    assert_eq!((p.calls_won, p.calls_lost, p.calls_admin_resolved), (0, 0, 1));
}
