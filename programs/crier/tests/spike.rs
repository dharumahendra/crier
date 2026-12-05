//! T0.4 spike: a Crier PDA is pm-AMM `market.authority` via CPI.
//! create (PDA signer + payer) -> deposit -> swap (creator fee to PDA ATA) -> resolve via CPI.

mod common;

use anchor_lang::prelude::Pubkey;
use anchor_lang::solana_program::instruction::Instruction;
use anchor_lang::{InstructionData, ToAccountMetas};
use common::*;
use crier::pm_amm::client::{accounts as pm_accounts, args as pm_args};
use crier::pm_amm::types::SwapDirection;
use solana_signer::Signer;

const SYSTEM_PROGRAM_ID: Pubkey = anchor_lang::pubkey!("11111111111111111111111111111111");
const RENT_SYSVAR_ID: Pubkey = anchor_lang::pubkey!("SysvarRent111111111111111111111111111111111");

#[test]
fn spike_pda_authority_cpi_into_pm_amm() {
    let mut svm = setup_svm();
    set_unix_timestamp(&mut svm, 1_765_000_000);
    let t0 = now(&svm);

    let payer = funded_keypair(&mut svm, 10_000_000_000); // relayer
    let caller = funded_keypair(&mut svm, 10_000_000); // caller has almost no SOL
    let user = funded_keypair(&mut svm, 1_000_000_000);

    let (authority, _) = caller_authority(&caller.pubkey());
    let market_id: u64 = 42_4242;
    let k = pm_market_keys(market_id);
    let end_ts = t0 + 3600;

    // --- 1. create (PDA is authority + rent payer, topped up by payer) ---
    let create_ix = Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::SpikeCreate {
            caller: caller.pubkey(),
            payer: payer.pubkey(),
            caller_authority: authority,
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
        data: crier::instruction::SpikeCreate {
            market_id,
            end_ts,
            name: "SOL > $60 spike".to_string(),
            initial_price_bps: 5000,
        }
        .data(),
    };
    let payer_before = svm.get_account(&payer.pubkey()).unwrap().lamports;
    let res = send(&mut svm, &[create_ix], &payer, &[&caller]);
    if let Err(e) = &res {
        panic!("spike_create failed: {:?}\nlogs:\n{}", e.err, e.meta.logs.join("\n"));
    }
    let meta = res.unwrap();
    println!("spike_create CU: {}", meta.compute_units_consumed);
    let payer_after = svm.get_account(&payer.pubkey()).unwrap().lamports;
    println!("payer spent (fee + top-up): {} lamports", payer_before - payer_after);

    let market = read_market(&svm, &k.market);
    assert_eq!(market.authority, authority, "market.authority must be the PDA");
    assert!(!market.resolved);

    let pda = svm.get_account(&authority).expect("PDA should still exist");
    assert_eq!(pda.owner, SYSTEM_PROGRAM_ID, "PDA must stay System-owned");
    assert_eq!(pda.data.len(), 0, "PDA must stay data-less");
    let min0 = svm.minimum_balance_for_rent_exemption(0);
    assert!(pda.lamports >= min0, "PDA below rent-exempt minimum: {}", pda.lamports);
    println!("PDA leftover lamports: {} (rent-exempt 0B = {})", pda.lamports, min0);
    for (name, key) in [("yes_metadata", k.yes_metadata), ("no_metadata", k.no_metadata), ("market", k.market)] {
        println!("{name} size: {} bytes", svm.get_account(&key).unwrap().data.len());
    }

    // --- 2. caller deposits liquidity (100 mUSDC) ---
    let caller_usdc = give_tokens(&mut svm, &caller.pubkey(), &MUSDC_MINT, 1_000 * ONE_USDC);
    let deposit_ix = Instruction {
        program_id: crier::pm_amm::ID,
        accounts: pm_accounts::DepositLiquidity {
            signer: caller.pubkey(),
            market: k.market,
            collateral_mint: MUSDC_MINT,
            vault: k.vault,
            user_collateral: caller_usdc,
            lp_position: lp_position(&k.market, &caller.pubkey()),
            system_program: SYSTEM_PROGRAM_ID,
            token_program: TOKEN_PROGRAM_ID,
        }
        .to_account_metas(None),
        data: pm_args::DepositLiquidity { amount: 100 * ONE_USDC }.data(),
    };
    let res = send(&mut svm, &[deposit_ix], &caller, &[]);
    if let Err(e) = &res {
        panic!("deposit failed: {:?}\nlogs:\n{}", e.err, e.meta.logs.join("\n"));
    }

    // --- 3. another user swaps 10 mUSDC -> YES; creator fee to PDA's off-curve ATA ---
    let creator_usdc = give_tokens(&mut svm, &authority, &MUSDC_MINT, 0);
    let dao_usdc = give_tokens(&mut svm, &PM_DAO, &MUSDC_MINT, 0);
    let user_usdc = give_tokens(&mut svm, &user.pubkey(), &MUSDC_MINT, 50 * ONE_USDC);
    let user_yes = give_tokens(&mut svm, &user.pubkey(), &k.yes_mint, 0);
    let user_no = give_tokens(&mut svm, &user.pubkey(), &k.no_mint, 0);
    let amount_in = 10 * ONE_USDC;
    let swap_ix = Instruction {
        program_id: crier::pm_amm::ID,
        accounts: pm_accounts::Swap {
            signer: user.pubkey(),
            market: k.market,
            collateral_mint: MUSDC_MINT,
            yes_mint: k.yes_mint,
            no_mint: k.no_mint,
            vault: k.vault,
            user_collateral: user_usdc,
            user_yes,
            user_no,
            dao_usdc,
            creator_usdc: Some(creator_usdc),
            token_program: TOKEN_PROGRAM_ID,
        }
        .to_account_metas(None),
        data: pm_args::Swap { direction: SwapDirection::UsdcToYes, amount_in, min_output: 1 }.data(),
    };
    let res = send(&mut svm, &[swap_ix], &user, &[]);
    if let Err(e) = &res {
        panic!("swap failed: {:?}\nlogs:\n{}", e.err, e.meta.logs.join("\n"));
    }
    assert_eq!(token_balance(&svm, &creator_usdc), amount_in / 100, "creator gets 1% of volume");
    assert_eq!(token_balance(&svm, &dao_usdc), amount_in / 100, "DAO gets 1% of volume");
    assert!(token_balance(&svm, &user_yes) > 0);

    // --- 4. resolve through Crier CPI after end_ts ---
    set_unix_timestamp(&mut svm, end_ts + 1);
    let resolve_ix = Instruction {
        program_id: crier::ID,
        accounts: crier::accounts::SpikeResolve {
            caller: caller.pubkey(),
            caller_authority: authority,
            market: k.market,
            pm_amm_program: crier::pm_amm::ID,
        }
        .to_account_metas(None),
        data: crier::instruction::SpikeResolve { yes_wins: true }.data(),
    };
    let res = send(&mut svm, &[resolve_ix], &user, &[]);
    if let Err(e) = &res {
        panic!("spike_resolve failed: {:?}\nlogs:\n{}", e.err, e.meta.logs.join("\n"));
    }
    let market = read_market(&svm, &k.market);
    assert!(market.resolved, "market must be resolved");
    assert_eq!(market.winning_side, 1, "YES should win");
}
