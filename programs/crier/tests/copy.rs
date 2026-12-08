//! G2 · D2 copy-back: a PDA trader swaps and claims on pm-AMM (spike), with the
//! window, open-position cap, slippage bound and every money path.
mod common;

use anchor_lang::prelude::Pubkey;
use anchor_lang::solana_program::instruction::Instruction;
use anchor_lang::{InstructionData, ToAccountMetas};
use common::*;
use crier::errors::CrierError;
use crier::pm_amm::types::SwapDirection;
use solana_keypair::Keypair;
use solana_signer::Signer;

fn vault_pda(follower: &Pubkey, caller: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[crier::COPY_SEED, follower.as_ref(), caller.as_ref()], &crier::ID).0
}
fn trader_pda(vault: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[crier::COPY_TRADER_SEED, vault.as_ref()], &crier::ID).0
}
fn pos_pda(vault: &Pubkey, call: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[crier::COPY_POS_SEED, vault.as_ref(), call.as_ref()], &crier::ID).0
}
fn read_vault(svm: &litesvm::LiteSVM, key: &Pubkey) -> crier::CopyVault {
    let acc = svm.get_account(key).unwrap();
    anchor_lang::AccountDeserialize::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

fn open_ix(follower: &Pubkey, caller: &Pubkey, follower_usdc: Pubkey, amount_per_call: u64, max_open: u8, fade: bool, deposit: u64) -> Instruction {
    let vault = vault_pda(follower, caller);
    let trader = trader_pda(&vault);
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::CopyOpen {
            follower: *follower,
            config: config_pda(),
            caller: *caller,
            vault,
            trader,
            trader_usdc: ata(&trader, &MUSDC_MINT),
            collateral_mint: MUSDC_MINT,
            follower_usdc,
            token_program: TOKEN_PROGRAM_ID,
            associated_token_program: ATA_PROGRAM_ID,
            system_program: SYSTEM_PROGRAM_ID,
        }
        .to_account_metas(None),
        data: crier::instruction::CopyOpen { amount_per_call, max_open, fade, deposit }.data(),
    }
}

fn funds_ix(follower: &Pubkey, vault: &Pubkey, follower_usdc: Pubkey, amount: u64, withdraw: bool) -> Instruction {
    let trader = trader_pda(vault);
    let accounts = crier::accounts::CopyFunds {
        follower: *follower,
        config: config_pda(),
        vault: *vault,
        trader,
        trader_usdc: ata(&trader, &MUSDC_MINT),
        follower_usdc,
        token_program: TOKEN_PROGRAM_ID,
    }
    .to_account_metas(None);
    let data = if withdraw { crier::instruction::CopyWithdraw { amount }.data() } else { crier::instruction::CopyDeposit { amount }.data() };
    Instruction { program_id: crier::ID, accounts, data }
}

fn close_ix(follower: &Pubkey, vault: &Pubkey, follower_usdc: Pubkey) -> Instruction {
    let trader = trader_pda(vault);
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::CopyClose {
            follower: *follower,
            config: config_pda(),
            vault: *vault,
            trader,
            trader_usdc: ata(&trader, &MUSDC_MINT),
            follower_usdc,
            token_program: TOKEN_PROGRAM_ID,
        }
        .to_account_metas(None),
        data: crier::instruction::CopyClose {}.data(),
    }
}

fn execute_ix(executor: &Pubkey, vault: &Pubkey, caller: &Pubkey, c: &CreatedCall, min_output: u64) -> Instruction {
    let trader = trader_pda(vault);
    let k = &c.keys;
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::CopyExecute {
            executor: *executor,
            config: config_pda(),
            vault: *vault,
            trader,
            call: c.call,
            position: pos_pda(vault, &c.call),
            market: k.market,
            collateral_mint: MUSDC_MINT,
            yes_mint: k.yes_mint,
            no_mint: k.no_mint,
            pm_vault: k.vault,
            trader_usdc: ata(&trader, &MUSDC_MINT),
            trader_yes: ata(&trader, &k.yes_mint),
            trader_no: ata(&trader, &k.no_mint),
            dao_usdc: ata(&PM_DAO, &MUSDC_MINT),
            creator_usdc: ata(&caller_authority(caller), &MUSDC_MINT),
            token_program: TOKEN_PROGRAM_ID,
            associated_token_program: ATA_PROGRAM_ID,
            system_program: SYSTEM_PROGRAM_ID,
            pm_amm_program: crier::pm_amm::ID,
        }
        .to_account_metas(None),
        data: crier::instruction::CopyExecute { min_output }.data(),
    }
}

fn settle_ix(cranker: &Pubkey, vault: &Pubkey, payer: &Pubkey, c: &CreatedCall) -> Instruction {
    let trader = trader_pda(vault);
    let k = &c.keys;
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::CopySettle {
            cranker: *cranker,
            config: config_pda(),
            vault: *vault,
            trader,
            call: c.call,
            position: pos_pda(vault, &c.call),
            payer: *payer,
            market: k.market,
            collateral_mint: MUSDC_MINT,
            yes_mint: k.yes_mint,
            no_mint: k.no_mint,
            pm_vault: k.vault,
            trader_usdc: ata(&trader, &MUSDC_MINT),
            trader_yes: ata(&trader, &k.yes_mint),
            trader_no: ata(&trader, &k.no_mint),
            token_program: TOKEN_PROGRAM_ID,
            system_program: SYSTEM_PROGRAM_ID,
            pm_amm_program: crier::pm_amm::ID,
        }
        .to_account_metas(None),
        data: crier::instruction::CopySettle {}.data(),
    }
}

struct S {
    env: Env,
    caller: Keypair,
    follower: Keypair,
    follower_usdc: Pubkey,
    vault: Pubkey,
    keeper: Keypair,
}

/// A call with 100 mUSDC liquidity, the caller's fee account and the DAO account ready.
fn new_call(s: &mut S) -> CreatedCall {
    let c = create_default_call(&mut s.env, &s.caller);
    let lp = give_tokens(&mut s.env.svm, &s.caller.pubkey(), &MUSDC_MINT, 100 * ONE_USDC);
    let kp = s.caller.insecure_clone();
    expect_ok(send(&mut s.env.svm, &[deposit_ix(&s.caller.pubkey(), &c.keys, lp, 100 * ONE_USDC)], &kp, &[]), "deposit");
    c
}

fn setup(amount: u64, max_open: u8, fade: bool) -> S {
    let mut env = setup_env();
    let caller = env.caller();
    give_tokens(&mut env.svm, &PM_DAO, &MUSDC_MINT, 0);
    give_tokens(&mut env.svm, &caller_authority(&caller.pubkey()), &MUSDC_MINT, 0);
    let follower = funded_keypair(&mut env.svm, 1_000_000_000);
    let follower_usdc = give_tokens(&mut env.svm, &follower.pubkey(), &MUSDC_MINT, 100 * ONE_USDC);
    let keeper = funded_keypair(&mut env.svm, 1_000_000_000);
    let admin = env.admin.insecure_clone();
    expect_ok(send(&mut env.svm, &[set_keeper_ix(&admin.pubkey(), keeper.pubkey())], &admin, &[]), "set_keeper");
    let ix = open_ix(&follower.pubkey(), &caller.pubkey(), follower_usdc, amount, max_open, fade, 50 * ONE_USDC);
    expect_ok(send(&mut env.svm, &[ix], &follower, &[]), "copy_open");
    let vault = vault_pda(&follower.pubkey(), &caller.pubkey());
    S { env, caller, follower, follower_usdc, vault, keeper }
}

fn execute(s: &mut S, c: &CreatedCall) -> TxResult {
    let ix = execute_ix(&s.keeper.pubkey(), &s.vault, &s.caller.pubkey(), c, 0);
    let kp = s.keeper.insecure_clone();
    send(&mut s.env.svm, &[ix], &kp, &[])
}

fn resolve(s: &mut S, c: &CreatedCall, price: f64) {
    let t = c.end_ts + 5;
    set_time(&mut s.env.svm, t);
    set_price(&mut s.env.svm, SOL_FEED_ACCOUNT, SOL_FEED_ID, usd(price), t);
    let r = funded_keypair(&mut s.env.svm, 1_000_000_000);
    let ix = resolve_ix(&r.pubkey(), &c.call, &s.caller.pubkey(), &c.keys.market, SOL_FEED_ACCOUNT);
    expect_ok(send(&mut s.env.svm, &[ix], &r, &[]), "resolve");
}

fn settle(s: &mut S, c: &CreatedCall) -> TxResult {
    let r = funded_keypair(&mut s.env.svm, 1_000_000_000);
    let ix = settle_ix(&r.pubkey(), &s.vault, &s.keeper.pubkey(), c);
    send(&mut s.env.svm, &[ix], &r, &[])
}

#[test]
fn a_pda_trader_backs_a_new_call_and_claims_the_win() {
    let mut s = setup(5 * ONE_USDC, 3, false);
    let trader = trader_pda(&s.vault);
    let trader_usdc = ata(&trader, &MUSDC_MINT);
    assert_eq!(token_balance(&s.env.svm, &trader_usdc), 50 * ONE_USDC);
    let c = new_call(&mut s);

    let keeper_before = lamports(&s.env.svm, &s.keeper.pubkey());
    expect_ok(execute(&mut s, &c), "copy_execute");
    let yes = token_balance(&s.env.svm, &ata(&trader, &c.keys.yes_mint));
    assert!(yes >= crier::copy_min_output(5 * ONE_USDC, 3_500, false).unwrap(), "got {yes} YES");
    assert_eq!(token_balance(&s.env.svm, &trader_usdc), 45 * ONE_USDC);
    assert_eq!(read_vault(&s.env.svm, &s.vault).open, 1);
    // creator fee reached the caller's fee account
    assert!(token_balance(&s.env.svm, &ata(&caller_authority(&s.caller.pubkey()), &MUSDC_MINT)) > 0);

    // once per call
    assert!(execute(&mut s, &c).is_err(), "second execution of the same call");

    expect_code(settle(&mut s, &c), crier_err(CrierError::NotSettled));
    resolve(&mut s, &c, 71.0);
    expect_ok(settle(&mut s, &c), "copy_settle");
    assert_eq!(token_balance(&s.env.svm, &trader_usdc), 45 * ONE_USDC + yes, "won 1 mUSDC per YES");
    assert!(token_balance_opt(&s.env.svm, &ata(&trader, &c.keys.yes_mint)).is_none());
    assert!(token_balance_opt(&s.env.svm, &ata(&trader, &c.keys.no_mint)).is_none());
    assert_eq!(read_vault(&s.env.svm, &s.vault).open, 0);
    assert!(lamports(&s.env.svm, &s.keeper.pubkey()) >= keeper_before - 20_000, "keeper got its rent back");
    assert_eq!(lamports(&s.env.svm, &trader), 0, "no lamports stuck on the trader PDA");
}

#[test]
fn a_lost_copy_settles_to_zero_and_frees_the_slot() {
    let mut s = setup(5 * ONE_USDC, 1, false);
    let c = new_call(&mut s);
    expect_ok(execute(&mut s, &c), "copy_execute");
    resolve(&mut s, &c, 60.0);
    expect_ok(settle(&mut s, &c), "copy_settle (lost)");
    assert_eq!(token_balance(&s.env.svm, &ata(&trader_pda(&s.vault), &MUSDC_MINT)), 45 * ONE_USDC);
    assert_eq!(read_vault(&s.env.svm, &s.vault).open, 0);
}

#[test]
fn fade_buys_no() {
    let mut s = setup(5 * ONE_USDC, 3, true);
    let c = new_call(&mut s);
    expect_ok(execute(&mut s, &c), "copy_execute fade");
    let trader = trader_pda(&s.vault);
    assert!(token_balance(&s.env.svm, &ata(&trader, &c.keys.no_mint)) > 0);
    assert_eq!(token_balance(&s.env.svm, &ata(&trader, &c.keys.yes_mint)), 0);
}

#[test]
fn window_cap_pause_and_wrong_caller() {
    let mut s = setup(5 * ONE_USDC, 1, false);
    let c1 = new_call(&mut s);
    let c2 = new_call(&mut s);
    expect_ok(execute(&mut s, &c1), "first");
    expect_code(execute(&mut s, &c2), crier_err(CrierError::CopyTooManyOpen));

    // another caller's call is never copied by this vault
    let stranger = s.env.caller();
    let other = create_default_call(&mut s.env, &stranger);
    let ix = execute_ix(&s.keeper.pubkey(), &s.vault, &stranger.pubkey(), &other, 0);
    let kp = s.keeper.insecure_clone();
    expect_code(send(&mut s.env.svm, &[ix], &kp, &[]), crier_err(CrierError::WrongCaller));

    // paused vault
    let mut s = setup(5 * ONE_USDC, 3, false);
    let c = new_call(&mut s);
    let upd = Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::CopyUpdate { follower: s.follower.pubkey(), vault: s.vault }.to_account_metas(None),
        data: crier::instruction::CopyUpdate { amount_per_call: 5 * ONE_USDC, max_open: 3, fade: false, active: false }.data(),
    };
    let f = s.follower.insecure_clone();
    expect_ok(send(&mut s.env.svm, &[upd], &f, &[]), "pause");
    expect_code(execute(&mut s, &c), crier_err(CrierError::CopyPaused));

    // too late
    let mut s = setup(5 * ONE_USDC, 3, false);
    let c = new_call(&mut s);
    let created = read_call(&s.env.svm, &c.call).created_ts;
    set_time(&mut s.env.svm, created + 601);
    expect_code(execute(&mut s, &c), crier_err(CrierError::CopyWindowClosed));
}

#[test]
fn slippage_bound_rejects_a_moved_market() {
    let mut s = setup(5 * ONE_USDC, 3, false);
    let c = new_call(&mut s);
    // someone buys YES hard first: YES is now far above the opening 35%
    let whale = trader(&mut s.env.svm, &c.keys, 60 * ONE_USDC);
    let creator = ata(&caller_authority(&s.caller.pubkey()), &MUSDC_MINT);
    expect_ok(send(&mut s.env.svm, &[swap_ix(&whale, &c.keys, SwapDirection::UsdcToYes, 50 * ONE_USDC, creator)], &whale.kp, &[]), "whale");
    assert!(execute(&mut s, &c).is_err(), "copy must not buy far above the opening price");
    assert_eq!(read_vault(&s.env.svm, &s.vault).open, 0);
}

/// B3: a stranger cannot execute (so no buy, copy, sell in one transaction);
/// the follower can; the keeper's tight min_output is honoured.
#[test]
fn only_keeper_or_follower_execute_and_min_output_binds() {
    let mut s = setup(5 * ONE_USDC, 3, false);
    let c = new_call(&mut s);

    // a sandwich bot: buys YES, executes the copy, would sell after — refused at the copy
    let bot = trader(&mut s.env.svm, &c.keys, 20 * ONE_USDC);
    let creator = ata(&caller_authority(&s.caller.pubkey()), &MUSDC_MINT);
    let front = swap_ix(&bot, &c.keys, SwapDirection::UsdcToYes, 2 * ONE_USDC, creator);
    let copy = execute_ix(&bot.kp.pubkey(), &s.vault, &s.caller.pubkey(), &c, 0);
    expect_code(send(&mut s.env.svm, &[front, copy], &bot.kp, &[]), crier_err(CrierError::NotCopyExecutor));

    // the keeper's exact quote: asking for more than the pool gives fails, nothing moves
    let ix = execute_ix(&s.keeper.pubkey(), &s.vault, &s.caller.pubkey(), &c, 1_000 * ONE_USDC);
    let kp = s.keeper.insecure_clone();
    assert!(send(&mut s.env.svm, &[ix], &kp, &[]).is_err(), "min_output above the pool's output must fail");
    assert_eq!(read_vault(&s.env.svm, &s.vault).open, 0);

    // the follower may run its own copy
    let f = s.follower.insecure_clone();
    let ix = execute_ix(&f.pubkey(), &s.vault, &s.caller.pubkey(), &c, 0);
    expect_ok(send(&mut s.env.svm, &[ix], &f, &[]), "follower executes");
    assert_eq!(read_vault(&s.env.svm, &s.vault).open, 1);
}

#[test]
fn only_the_admin_sets_the_keeper() {
    let mut s = setup(5 * ONE_USDC, 3, false);
    let intruder = funded_keypair(&mut s.env.svm, 1_000_000_000);
    let ix = set_keeper_ix(&intruder.pubkey(), intruder.pubkey());
    expect_code(send(&mut s.env.svm, &[ix], &intruder, &[]), crier_err(CrierError::Unauthorized));
    assert_eq!(read_config(&s.env.svm).keeper, s.keeper.pubkey());
}

#[test]
fn follower_funds_in_and_out_only_by_the_follower() {
    let mut s = setup(5 * ONE_USDC, 3, false);
    let trader_usdc = ata(&trader_pda(&s.vault), &MUSDC_MINT);
    let f = s.follower.insecure_clone();
    expect_ok(send(&mut s.env.svm, &[funds_ix(&f.pubkey(), &s.vault, s.follower_usdc, 10 * ONE_USDC, false)], &f, &[]), "deposit");
    expect_ok(send(&mut s.env.svm, &[funds_ix(&f.pubkey(), &s.vault, s.follower_usdc, 20 * ONE_USDC, true)], &f, &[]), "withdraw");
    assert_eq!(token_balance(&s.env.svm, &trader_usdc), 40 * ONE_USDC);
    assert_eq!(token_balance(&s.env.svm, &s.follower_usdc), 60 * ONE_USDC);

    let thief = funded_keypair(&mut s.env.svm, 1_000_000_000);
    let thief_usdc = give_tokens(&mut s.env.svm, &thief.pubkey(), &MUSDC_MINT, 0);
    let ix = funds_ix(&thief.pubkey(), &s.vault, thief_usdc, ONE_USDC, true);
    assert!(send(&mut s.env.svm, &[ix], &thief, &[]).is_err(), "thief cannot withdraw");
    let ix = close_ix(&thief.pubkey(), &s.vault, thief_usdc);
    assert!(send(&mut s.env.svm, &[ix], &thief, &[]).is_err(), "thief cannot close");

    // close refuses while a position is open, then returns everything
    let c = new_call(&mut s);
    expect_ok(execute(&mut s, &c), "execute");
    expect_code(send(&mut s.env.svm, &[close_ix(&f.pubkey(), &s.vault, s.follower_usdc)], &f, &[]), crier_err(CrierError::CopyStillOpen));
    resolve(&mut s, &c, 71.0);
    expect_ok(settle(&mut s, &c), "settle");
    let left = token_balance(&s.env.svm, &trader_usdc);
    expect_ok(send(&mut s.env.svm, &[close_ix(&f.pubkey(), &s.vault, s.follower_usdc)], &f, &[]), "close");
    assert_eq!(token_balance(&s.env.svm, &s.follower_usdc), 60 * ONE_USDC + left);
    assert!(s.env.svm.get_account(&s.vault).map_or(true, |a| a.lamports == 0));
}

#[test]
fn bad_settings_are_refused() {
    let mut env = setup_env();
    let caller = env.caller();
    let follower = funded_keypair(&mut env.svm, 1_000_000_000);
    let fu = give_tokens(&mut env.svm, &follower.pubkey(), &MUSDC_MINT, 10 * ONE_USDC);
    for (amt, max) in [(0, 1), (ONE_USDC, 0), (ONE_USDC, 4)] {
        let ix = open_ix(&follower.pubkey(), &caller.pubkey(), fu, amt, max, false, 0);
        expect_code(send(&mut env.svm, &[ix], &follower, &[]), crier_err(CrierError::BadCopySettings));
    }
    let ix = open_ix(&follower.pubkey(), &follower.pubkey(), fu, ONE_USDC, 1, false, 0);
    expect_code(send(&mut env.svm, &[ix], &follower, &[]), crier_err(CrierError::BadCopySettings));
}
