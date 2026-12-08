//! G2 · B1 stage 2: stake_on_call / settle_stake, every money path.
mod common;

use anchor_lang::prelude::Pubkey;
use anchor_lang::solana_program::instruction::Instruction;
use anchor_lang::{InstructionData, ToAccountMetas};
use common::*;
use crier::errors::CrierError;
use solana_keypair::Keypair;
use solana_signer::Signer;

fn stake_pda(call: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[crier::STAKE_SEED, call.as_ref()], &crier::ID).0
}
fn stake_vault_pda(call: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[crier::STAKE_VAULT_SEED, call.as_ref()], &crier::ID).0
}

fn stake_ix(caller: &Pubkey, call: &Pubkey, caller_usdc: Pubkey, amount: u64) -> Instruction {
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::StakeOnCall {
            caller: *caller,
            config: config_pda(),
            call: *call,
            stake: stake_pda(call),
            stake_vault: stake_vault_pda(call),
            collateral_mint: MUSDC_MINT,
            caller_usdc,
            token_program: TOKEN_PROGRAM_ID,
            system_program: SYSTEM_PROGRAM_ID,
        }
        .to_account_metas(None),
        data: crier::instruction::StakeOnCall { amount }.data(),
    }
}

fn settle_ix(call: &Pubkey, caller: &Pubkey, caller_usdc: Pubkey, treasury_usdc: Pubkey) -> Instruction {
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::SettleStake {
            config: config_pda(),
            call: *call,
            stake: stake_pda(call),
            stake_vault: stake_vault_pda(call),
            caller: *caller,
            caller_usdc,
            treasury_usdc,
            token_program: TOKEN_PROGRAM_ID,
        }
        .to_account_metas(None),
        data: crier::instruction::SettleStake {}.data(),
    }
}

fn mark_stale_ix(call: &Pubkey, caller: &Pubkey) -> Instruction {
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::MarkStale { config: config_pda(), call: *call, caller_profile: profile_pda(caller) }.to_account_metas(None),
        data: crier::instruction::MarkStale {}.data(),
    }
}

struct S {
    env: Env,
    caller: Keypair,
    c: CreatedCall,
    caller_usdc: Pubkey,
    treasury_usdc: Pubkey,
}

fn setup() -> S {
    let mut env = setup_env();
    let caller = env.caller();
    let c = create_default_call(&mut env, &caller);
    let caller_usdc = give_tokens(&mut env.svm, &caller.pubkey(), &MUSDC_MINT, 100 * ONE_USDC);
    let treasury_usdc = give_tokens(&mut env.svm, &env.treasury.pubkey(), &MUSDC_MINT, 0);
    S { env, caller, c, caller_usdc, treasury_usdc }
}

fn resolve(s: &mut S, price: f64) {
    let t = s.c.end_ts + 5;
    set_time(&mut s.env.svm, t);
    set_price(&mut s.env.svm, SOL_FEED_ACCOUNT, SOL_FEED_ID, usd(price), t);
    let r = funded_keypair(&mut s.env.svm, 1_000_000_000);
    let ix = resolve_ix(&r.pubkey(), &s.c.call, &s.caller.pubkey(), &s.c.keys.market, SOL_FEED_ACCOUNT);
    expect_ok(send(&mut s.env.svm, &[ix], &r, &[]), "resolve");
}

fn crank(s: &mut S) -> TxResult {
    let r = funded_keypair(&mut s.env.svm, 1_000_000_000);
    let ix = settle_ix(&s.c.call, &s.caller.pubkey(), s.caller_usdc, s.treasury_usdc);
    send(&mut s.env.svm, &[ix], &r, &[])
}

fn stake(s: &mut S, amount: u64) -> TxResult {
    let ix = stake_ix(&s.caller.pubkey(), &s.c.call, s.caller_usdc, amount);
    let kp = s.caller.insecure_clone();
    send(&mut s.env.svm, &[ix], &kp, &[])
}

#[test]
fn stake_tops_up_inside_the_window_and_returns_on_a_win() {
    let mut s = setup();
    expect_ok(stake(&mut s, 10 * ONE_USDC), "stake");
    expect_ok(stake(&mut s, 5 * ONE_USDC), "top up");
    assert_eq!(token_balance(&s.env.svm, &stake_vault_pda(&s.c.call)), 15 * ONE_USDC);
    assert_eq!(token_balance(&s.env.svm, &s.caller_usdc), 85 * ONE_USDC);

    expect_code(crank(&mut s), crier_err(CrierError::NotSettled));
    resolve(&mut s, 71.0); // above $70: the call was right
    let rent_before = lamports(&s.env.svm, &s.caller.pubkey());
    expect_ok(crank(&mut s), "settle");
    assert_eq!(token_balance(&s.env.svm, &s.caller_usdc), 100 * ONE_USDC);
    assert_eq!(token_balance(&s.env.svm, &s.treasury_usdc), 0);
    assert!(s.env.svm.get_account(&stake_pda(&s.c.call)).map_or(true, |a| a.lamports == 0));
    assert!(token_balance_opt(&s.env.svm, &stake_vault_pda(&s.c.call)).is_none());
    assert!(lamports(&s.env.svm, &s.caller.pubkey()) > rent_before, "rent refunded to the caller");
    assert!(crank(&mut s).is_err(), "settles once");
}

#[test]
fn a_lost_call_sends_the_stake_to_the_treasury() {
    let mut s = setup();
    expect_ok(stake(&mut s, 20 * ONE_USDC), "stake");
    resolve(&mut s, 60.0);
    expect_ok(crank(&mut s), "settle");
    assert_eq!(token_balance(&s.env.svm, &s.treasury_usdc), 20 * ONE_USDC);
    assert_eq!(token_balance(&s.env.svm, &s.caller_usdc), 80 * ONE_USDC);
}

/// B4: a Stale call is not a way out of a lost stake: the stake waits for the
/// trustless resolution, then follows the real outcome.
#[test]
fn a_stale_call_keeps_the_stake_until_its_real_outcome() {
    let mut s = setup();
    expect_ok(stake(&mut s, 7 * ONE_USDC), "stake");
    set_time(&mut s.env.svm, s.c.end_ts + 86_400 + 1);
    let r = funded_keypair(&mut s.env.svm, 1_000_000_000);
    expect_ok(send(&mut s.env.svm, &[mark_stale_ix(&s.c.call, &s.caller.pubkey())], &r, &[]), "mark stale");
    expect_code(crank(&mut s), crier_err(CrierError::NotSettled));

    let posted = Pubkey::new_unique();
    set_posted_update(
        &mut s.env.svm,
        posted,
        PYTH_RECEIVER_ID,
        SOL_FEED_ID,
        usd(60.0),
        s.c.end_ts - 1,
        s.c.end_ts + 1,
        pyth_solana_receiver_sdk::price_update::VerificationLevel::Full,
    );
    let ix = resolve_exact_ix(&r.pubkey(), &s.c.call, &s.caller.pubkey(), &s.c.keys.market, posted);
    expect_ok(send(&mut s.env.svm, &[ix], &r, &[]), "resolve_call_exact");
    expect_ok(crank(&mut s), "settle");
    assert_eq!(token_balance(&s.env.svm, &s.treasury_usdc), 7 * ONE_USDC, "lost call: stake to the treasury");
}

#[test]
fn only_the_caller_inside_ten_minutes() {
    let mut s = setup();
    // someone else cannot stake on this call
    let other = funded_keypair(&mut s.env.svm, 1_000_000_000);
    let other_usdc = give_tokens(&mut s.env.svm, &other.pubkey(), &MUSDC_MINT, 10 * ONE_USDC);
    let ix = stake_ix(&other.pubkey(), &s.c.call, other_usdc, ONE_USDC);
    expect_code(send(&mut s.env.svm, &[ix], &other, &[]), crier_err(CrierError::Unauthorized));
    expect_code(stake(&mut s, 0), crier_err(CrierError::ZeroAmount));

    let created = read_call(&s.env.svm, &s.c.call).created_ts;
    set_time(&mut s.env.svm, created + 601);
    expect_code(stake(&mut s, ONE_USDC), crier_err(CrierError::StakeWindowClosed));
}

/// B7: on a 16-minute call the window is a quarter of it (240 s), not 10 minutes.
#[test]
fn a_short_call_only_allows_staking_in_its_first_quarter() {
    let mut env = setup_env();
    let caller = env.caller();
    let id = env.new_market_id();
    let end_ts = env.now() + 16 * 60;
    let c = create_call_with(&mut env, &caller, sol_above_70(id, end_ts), SOL_FEED_ACCOUNT);
    let caller_usdc = give_tokens(&mut env.svm, &caller.pubkey(), &MUSDC_MINT, 10 * ONE_USDC);
    let created = read_call(&env.svm, &c.call).created_ts;
    set_time(&mut env.svm, created + 240);
    expect_ok(send(&mut env.svm, &[stake_ix(&caller.pubkey(), &c.call, caller_usdc, ONE_USDC)], &caller, &[]), "stake at 240 s");
    set_time(&mut env.svm, created + 241);
    expect_code(
        send(&mut env.svm, &[stake_ix(&caller.pubkey(), &c.call, caller_usdc, ONE_USDC)], &caller, &[]),
        crier_err(CrierError::StakeWindowClosed),
    );
}

#[test]
fn settle_pays_only_the_real_caller_and_treasury() {
    let mut s = setup();
    expect_ok(stake(&mut s, 10 * ONE_USDC), "stake");
    resolve(&mut s, 71.0);
    let thief = funded_keypair(&mut s.env.svm, 1_000_000_000);
    let thief_usdc = give_tokens(&mut s.env.svm, &thief.pubkey(), &MUSDC_MINT, 0);
    let ix = settle_ix(&s.c.call, &s.caller.pubkey(), thief_usdc, s.treasury_usdc);
    expect_code(send(&mut s.env.svm, &[ix], &thief, &[]), crier_err(CrierError::Unauthorized));
    let ix = settle_ix(&s.c.call, &thief.pubkey(), s.caller_usdc, s.treasury_usdc);
    expect_code(send(&mut s.env.svm, &[ix], &thief, &[]), crier_err(CrierError::Unauthorized));
    let fake_treasury = Pubkey::new_unique();
    set_token_account(&mut s.env.svm, fake_treasury, MUSDC_MINT, thief.pubkey(), 0);
    let ix = settle_ix(&s.c.call, &s.caller.pubkey(), s.caller_usdc, fake_treasury);
    expect_code(send(&mut s.env.svm, &[ix], &thief, &[]), crier_err(CrierError::Unauthorized));
    assert_eq!(token_balance(&s.env.svm, &stake_vault_pda(&s.c.call)), 10 * ONE_USDC);
}
