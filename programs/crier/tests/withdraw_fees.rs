//! T1.6: withdraw_fees (TC-P22, P23).
mod common;

use anchor_lang::prelude::Pubkey;
use anchor_lang::solana_program::instruction::Instruction;
use anchor_lang::{InstructionData, ToAccountMetas};
use common::*;
use crier::errors::CrierError;
use crier::pm_amm::types::SwapDirection;
use solana_signer::Signer;

fn withdraw_ix(caller: &Pubkey, authority_usdc: Pubkey, caller_usdc: Pubkey, treasury_usdc: Pubkey) -> Instruction {
    Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::WithdrawFees {
            caller: *caller,
            config: config_pda(),
            caller_profile: profile_pda(caller),
            caller_authority: caller_authority(caller),
            authority_usdc,
            caller_usdc,
            treasury_usdc,
            token_program: TOKEN_PROGRAM_ID,
        }
        .to_account_metas(None),
        data: crier::instruction::WithdrawFees {}.data(),
    }
}

#[test]
fn tc_p22_withdraw_splits_with_treasury() {
    let mut env = setup_env();
    let caller = env.caller();
    create_default_call(&mut env, &caller);
    let authority = caller_authority(&caller.pubkey());
    let authority_usdc = give_tokens(&mut env.svm, &authority, &MUSDC_MINT, 10 * ONE_USDC);
    let caller_usdc = give_tokens(&mut env.svm, &caller.pubkey(), &MUSDC_MINT, 0);
    let treasury_usdc = give_tokens(&mut env.svm, &env.treasury.pubkey(), &MUSDC_MINT, 0);

    let ix = withdraw_ix(&caller.pubkey(), authority_usdc, caller_usdc, treasury_usdc);
    expect_ok(send(&mut env.svm, &[ix], &caller, &[]), "withdraw");
    assert_eq!(token_balance(&env.svm, &caller_usdc), 8 * ONE_USDC);
    assert_eq!(token_balance(&env.svm, &treasury_usdc), 2 * ONE_USDC);
    assert_eq!(token_balance(&env.svm, &authority_usdc), 0);
    assert_eq!(read_profile(&env.svm, &profile_pda(&caller.pubkey())).fees_withdrawn, 8 * ONE_USDC);

    // nothing left: second withdraw fails cleanly
    let ix = withdraw_ix(&caller.pubkey(), authority_usdc, caller_usdc, treasury_usdc);
    expect_code(send(&mut env.svm, &[ix], &caller, &[]), crier_err(CrierError::NoFees));
}

#[test]
fn tc_p23_other_wallet_cannot_withdraw() {
    let mut env = setup_env();
    let victim = env.caller();
    let attacker = env.caller();
    create_default_call(&mut env, &victim);
    create_default_call(&mut env, &attacker);
    let victim_usdc = give_tokens(&mut env.svm, &caller_authority(&victim.pubkey()), &MUSDC_MINT, 10 * ONE_USDC);
    let attacker_usdc = give_tokens(&mut env.svm, &attacker.pubkey(), &MUSDC_MINT, 0);
    let treasury_usdc = give_tokens(&mut env.svm, &env.treasury.pubkey(), &MUSDC_MINT, 0);

    // attacker signs with its own PDA/profile but points at the victim's fee account
    let ix = withdraw_ix(&attacker.pubkey(), victim_usdc, attacker_usdc, treasury_usdc);
    expect_code(send(&mut env.svm, &[ix], &attacker, &[]), crier_err(CrierError::Unauthorized));

    // attacker passes the victim's PDA and profile explicitly
    let mut ix = withdraw_ix(&attacker.pubkey(), victim_usdc, attacker_usdc, treasury_usdc);
    ix.accounts[2].pubkey = profile_pda(&victim.pubkey());
    ix.accounts[3].pubkey = caller_authority(&victim.pubkey());
    expect_code(send(&mut env.svm, &[ix], &attacker, &[]), 2006); // Anchor ConstraintSeeds

    assert_eq!(token_balance(&env.svm, &victim_usdc), 10 * ONE_USDC);
}

#[test]
fn rejects_treasury_account_of_someone_else() {
    let mut env = setup_env();
    let caller = env.caller();
    create_default_call(&mut env, &caller);
    let authority_usdc = give_tokens(&mut env.svm, &caller_authority(&caller.pubkey()), &MUSDC_MINT, 10 * ONE_USDC);
    let caller_usdc = give_tokens(&mut env.svm, &caller.pubkey(), &MUSDC_MINT, 0);
    let fake_treasury = Pubkey::new_unique();
    set_token_account(&mut env.svm, fake_treasury, MUSDC_MINT, caller.pubkey(), 0);
    let ix = withdraw_ix(&caller.pubkey(), authority_usdc, caller_usdc, fake_treasury);
    expect_code(send(&mut env.svm, &[ix], &caller, &[]), crier_err(CrierError::Unauthorized));
}

#[test]
fn fees_from_real_swaps_reach_the_caller() {
    let mut env = setup_env();
    let caller = env.caller();
    let c = create_default_call(&mut env, &caller);
    let authority_usdc = give_tokens(&mut env.svm, &caller_authority(&caller.pubkey()), &MUSDC_MINT, 0);
    give_tokens(&mut env.svm, &PM_DAO, &MUSDC_MINT, 0);
    let caller_usdc = give_tokens(&mut env.svm, &caller.pubkey(), &MUSDC_MINT, 100 * ONE_USDC);
    expect_ok(send(&mut env.svm, &[deposit_ix(&caller.pubkey(), &c.keys, caller_usdc, 100 * ONE_USDC)], &caller, &[]), "deposit");
    let t = trader(&mut env.svm, &c.keys, 50 * ONE_USDC);
    expect_ok(send(&mut env.svm, &[swap_ix(&t, &c.keys, SwapDirection::UsdcToYes, 10 * ONE_USDC, authority_usdc)], &t.kp, &[]), "swap");
    assert_eq!(token_balance(&env.svm, &authority_usdc), ONE_USDC / 10);

    let treasury_usdc = give_tokens(&mut env.svm, &env.treasury.pubkey(), &MUSDC_MINT, 0);
    let ix = withdraw_ix(&caller.pubkey(), authority_usdc, caller_usdc, treasury_usdc);
    expect_ok(send(&mut env.svm, &[ix], &caller, &[]), "withdraw");
    assert_eq!(token_balance(&env.svm, &caller_usdc), 80_000); // 0.08 mUSDC (deposit already spent)
    assert_eq!(token_balance(&env.svm, &treasury_usdc), 20_000);
}
