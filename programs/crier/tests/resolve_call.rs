//! T1.5: resolve_call (TC-P10..P21, P25).
mod common;

use anchor_lang::prelude::Pubkey;
use common::*;
use crier::errors::CrierError;
use crier::pm_amm::types::SwapDirection;
use crier::{CallStatus, CreateCallArgs, Direction, Outcome};
use pyth_solana_receiver_sdk::price_update::VerificationLevel;
use solana_signer::Signer;

struct Setup {
    env: Env,
    caller: solana_keypair::Keypair,
    c: CreatedCall,
}

fn setup_with(args_fn: impl FnOnce(u64, i64) -> CreateCallArgs) -> Setup {
    let mut env = setup_env();
    let caller = env.caller();
    let id = env.new_market_id();
    let args = args_fn(id, T0 + 3_600);
    let c = create_call_with(&mut env, &caller, args, SOL_FEED_ACCOUNT);
    Setup { env, caller, c }
}

fn setup() -> Setup {
    setup_with(sol_above_70)
}

impl Setup {
    /// Moves the clock past expiry and publishes a SOL price `delay` seconds after end_ts.
    fn publish_after_end(&mut self, price: i64, delay: i64) {
        set_time(&mut self.env.svm, self.c.end_ts + delay.max(0) + 1);
        set_price(&mut self.env.svm, SOL_FEED_ACCOUNT, SOL_FEED_ID, price, self.c.end_ts + delay);
    }
    fn resolve_with(&mut self, price_account: Pubkey) -> TxResult {
        let resolver = funded_keypair(&mut self.env.svm, 100_000_000);
        let ix = resolve_ix(&resolver.pubkey(), &self.c.call, &self.caller.pubkey(), &self.c.keys.market, price_account);
        send(&mut self.env.svm, &[ix], &resolver, &[])
    }
    fn resolve(&mut self) -> TxResult {
        self.resolve_with(SOL_FEED_ACCOUNT)
    }
    fn profile(&self) -> crier::CallerProfile {
        read_profile(&self.env.svm, &profile_pda(&self.caller.pubkey()))
    }
}

#[test]
fn tc_p10_rejects_before_expiry() {
    let mut s = setup();
    set_time(&mut s.env.svm, s.c.end_ts - 1);
    set_price(&mut s.env.svm, SOL_FEED_ACCOUNT, SOL_FEED_ID, usd(71.0), s.c.end_ts - 2);
    expect_code(s.resolve(), crier_err(CrierError::NotExpired));
}

#[test]
fn tc_p11_above_wins_by_random_wallet() {
    let mut s = setup();
    s.publish_after_end(usd(71.0), 5);
    expect_ok(s.resolve(), "resolve");
    let call = read_call(&s.env.svm, &s.c.call);
    assert_eq!(call.status, CallStatus::Resolved);
    assert_eq!(call.outcome, Outcome::Yes);
    assert_eq!(call.resolved_price, usd(71.0));
    assert_eq!(call.resolved_publish_time, s.c.end_ts + 5);
    let market = read_market(&s.env.svm, &s.c.keys.market);
    assert!(market.resolved);
    assert_eq!(market.winning_side, 1);
    let p = s.profile();
    assert_eq!((p.calls_won, p.calls_lost, p.open_calls), (1, 0, 0));
}

#[test]
fn tc_p12_above_loses() {
    let mut s = setup();
    s.publish_after_end(usd(69.0), 5);
    expect_ok(s.resolve(), "resolve");
    assert_eq!(read_call(&s.env.svm, &s.c.call).outcome, Outcome::No);
    assert_eq!(read_market(&s.env.svm, &s.c.keys.market).winning_side, 2);
    let p = s.profile();
    assert_eq!((p.calls_won, p.calls_lost, p.open_calls), (0, 1, 0));
}

#[test]
fn tc_p13_tie_is_no() {
    let mut s = setup();
    s.publish_after_end(usd(70.0), 0); // publish exactly at end_ts is inside the window
    expect_ok(s.resolve(), "resolve");
    assert_eq!(read_call(&s.env.svm, &s.c.call).outcome, Outcome::No);
}

#[test]
fn tc_p14_below_wins() {
    let mut s = setup_with(|id, end| CreateCallArgs {
        direction: Direction::Below,
        target_price: 6_000,
        initial_price_bps: 2_500, // Below $60 with spot $66: YES losing now
        name: "SOL < $60".into(),
        ..sol_above_70(id, end)
    });
    s.publish_after_end(usd(59.0), 10);
    expect_ok(s.resolve(), "resolve");
    assert_eq!(read_call(&s.env.svm, &s.c.call).outcome, Outcome::Yes);
}

#[test]
fn tc_p15_rejects_other_feed() {
    let mut s = setup();
    s.publish_after_end(usd(71.0), 5);
    set_price(&mut s.env.svm, BTC_FEED_ACCOUNT, BTC_FEED_ID, usd(42_000.0), s.c.end_ts + 5);
    expect_code(s.resolve_with(BTC_FEED_ACCOUNT), crier_err(CrierError::FeedMismatch));
}

#[test]
fn tc_p16_rejects_update_after_window() {
    let mut s = setup();
    s.publish_after_end(usd(71.0), 120); // SOL window is 75 s
    expect_code(s.resolve(), crier_err(CrierError::OutsideWindow));
}

#[test]
fn window_upper_bound_is_inclusive() {
    let mut s = setup();
    s.publish_after_end(usd(71.0), 75);
    expect_ok(s.resolve(), "resolve at end_ts + 75");
}

#[test]
fn tc_p17_rejects_update_before_end() {
    let mut s = setup();
    set_time(&mut s.env.svm, s.c.end_ts + 10);
    set_price(&mut s.env.svm, SOL_FEED_ACCOUNT, SOL_FEED_ID, usd(71.0), s.c.end_ts - 1);
    expect_code(s.resolve(), crier_err(CrierError::OutsideWindow));
}

#[test]
fn tc_p18_rejects_partial_verification() {
    let mut s = setup();
    set_time(&mut s.env.svm, s.c.end_ts + 10);
    set_price_update_full(
        &mut s.env.svm,
        SOL_FEED_ACCOUNT,
        PYTH_RECEIVER_ID,
        SOL_FEED_ID,
        usd(71.0),
        PYTH_EXPO,
        s.c.end_ts + 5,
        VerificationLevel::Partial { num_signatures: 13 },
    );
    expect_code(s.resolve(), crier_err(CrierError::InsufficientVerification));
}

#[test]
fn tc_p19a_rejects_account_not_owned_by_pyth() {
    let mut s = setup();
    set_time(&mut s.env.svm, s.c.end_ts + 10);
    let fake = Pubkey::new_unique();
    set_price_update_full(
        &mut s.env.svm,
        fake,
        Pubkey::new_unique(), // not the Pyth Receiver
        SOL_FEED_ID,
        usd(71.0),
        PYTH_EXPO,
        s.c.end_ts + 5,
        VerificationLevel::Full,
    );
    expect_code(s.resolve_with(fake), 3007); // Anchor AccountOwnedByWrongProgram
}

#[test]
fn tc_p19b_rejects_genuine_update_at_other_address() {
    let mut s = setup();
    set_time(&mut s.env.svm, s.c.end_ts + 10);
    let rogue = Pubkey::new_unique();
    set_price(&mut s.env.svm, rogue, SOL_FEED_ID, usd(71.0), s.c.end_ts + 5);
    expect_code(s.resolve_with(rogue), crier_err(CrierError::WrongPriceAccount));
}

#[test]
fn tc_p20_rejects_double_resolve() {
    let mut s = setup();
    s.publish_after_end(usd(71.0), 5);
    expect_ok(s.resolve(), "first resolve");
    expect_code(s.resolve(), crier_err(CrierError::AlreadyResolved));
    assert_eq!(s.profile().calls_won, 1);
}

#[test]
fn tc_p21_different_exponents() {
    let mut s = setup();
    s.publish_after_end(7_000_000_001, 5); // $70.00000001 at expo -8 vs target 7000 at expo -2
    expect_ok(s.resolve(), "resolve");
    assert_eq!(read_call(&s.env.svm, &s.c.call).outcome, Outcome::Yes);
}

#[test]
fn tc_p25_full_flow_with_claim() {
    let mut s = setup();
    let k = s.c.keys;
    let authority = caller_authority(&s.caller.pubkey());
    let creator_usdc = give_tokens(&mut s.env.svm, &authority, &MUSDC_MINT, 0);
    give_tokens(&mut s.env.svm, &PM_DAO, &MUSDC_MINT, 0);

    // caller seeds 100 mUSDC of liquidity
    let caller_usdc = give_tokens(&mut s.env.svm, &s.caller.pubkey(), &MUSDC_MINT, 100 * ONE_USDC);
    let caller = s.caller.insecure_clone();
    expect_ok(send(&mut s.env.svm, &[deposit_ix(&caller.pubkey(), &k, caller_usdc, 100 * ONE_USDC)], &caller, &[]), "deposit");

    // A backs (YES), B fades (NO)
    let a = trader(&mut s.env.svm, &k, 50 * ONE_USDC);
    let b = trader(&mut s.env.svm, &k, 50 * ONE_USDC);
    expect_ok(send(&mut s.env.svm, &[swap_ix(&a, &k, SwapDirection::UsdcToYes, 10 * ONE_USDC, creator_usdc)], &a.kp, &[]), "A swap");
    expect_ok(send(&mut s.env.svm, &[swap_ix(&b, &k, SwapDirection::UsdcToNo, 10 * ONE_USDC, creator_usdc)], &b.kp, &[]), "B swap");
    assert_eq!(token_balance(&s.env.svm, &creator_usdc), 2 * ONE_USDC / 10, "1% of 20 mUSDC volume");

    s.publish_after_end(usd(71.0), 5);
    expect_ok(s.resolve(), "resolve");

    let yes_bal = token_balance(&s.env.svm, &a.yes);
    assert!(yes_bal > 0);
    let usdc_before = token_balance(&s.env.svm, &a.usdc);
    // pm-AMM claim_winnings settles: burns all tokens, pays the winning side
    // 1:1, closes empty token accounts (the `amount` arg is ignored).
    expect_ok(send(&mut s.env.svm, &[claim_ix(&a, &k, yes_bal)], &a.kp, &[]), "A claim");
    assert_eq!(token_balance(&s.env.svm, &a.usdc), usdc_before + yes_bal, "1 mUSDC per winning token");
    assert_eq!(token_balance_opt(&s.env.svm, &a.yes), None, "YES account closed after settle");

    // The loser can settle too, but receives nothing.
    let no_bal = token_balance(&s.env.svm, &b.no);
    assert!(no_bal > 0);
    let b_usdc_before = token_balance(&s.env.svm, &b.usdc);
    expect_ok(send(&mut s.env.svm, &[claim_ix(&b, &k, 0)], &b.kp, &[]), "B settle");
    assert_eq!(token_balance(&s.env.svm, &b.usdc), b_usdc_before, "loser gets no payout");
    assert_eq!(token_balance_opt(&s.env.svm, &b.no), None, "losing tokens burned");
}
