//! T1.3: init_config / update_config (TC-P24).
mod common;

use common::*;
use crier::errors::CrierError;
use solana_signer::Signer;

#[test]
fn init_config_stores_params_and_admin() {
    let env = setup_env();
    let cfg = read_config(&env.svm);
    assert_eq!(cfg.admin, env.admin.pubkey());
    assert_eq!(cfg.treasury, env.treasury.pubkey());
    assert_eq!(cfg.collateral_mint, MUSDC_MINT);
    assert_eq!(cfg.fee_split_bps, 2_000);
    assert_eq!(cfg.max_create_age, 180);
    assert_eq!(cfg.void_after, 86_400);
    assert_eq!(cfg.max_open_calls, 10);
    assert_eq!(cfg.feeds.len(), 2);
    assert_eq!(cfg.feeds[0].price_account, SOL_FEED_ACCOUNT);
    assert_eq!(cfg.feeds[0].max_publish_delay, 75);
    assert_eq!(cfg.feeds[1].max_publish_delay, 150);
}

#[test]
fn init_config_only_once() {
    let mut env = setup_env();
    let other = funded_keypair(&mut env.svm, 1_000_000_000);
    let ix = init_config_ix(&other.pubkey(), default_params(other.pubkey()));
    assert!(send(&mut env.svm, &[ix], &other, &[]).is_err());
    assert_eq!(read_config(&env.svm).admin, env.admin.pubkey());
}

#[test]
fn tc_p24_update_config_rejects_non_admin() {
    let mut env = setup_env();
    let intruder = funded_keypair(&mut env.svm, 1_000_000_000);
    let mut params = default_params(intruder.pubkey());
    params.fee_split_bps = 0;
    let ix = update_config_ix(&intruder.pubkey(), params);
    expect_code(send(&mut env.svm, &[ix], &intruder, &[]), crier_err(CrierError::Unauthorized));
    assert_eq!(read_config(&env.svm).fee_split_bps, 2_000);
}

#[test]
fn update_config_by_admin() {
    let mut env = setup_env();
    let mut params = default_params(env.treasury.pubkey());
    params.fee_split_bps = 1_000;
    params.feeds.truncate(1);
    let admin = env.admin.insecure_clone();
    expect_ok(send(&mut env.svm, &[update_config_ix(&admin.pubkey(), params)], &admin, &[]), "update");
    let cfg = read_config(&env.svm);
    assert_eq!(cfg.fee_split_bps, 1_000);
    assert_eq!(cfg.feeds.len(), 1);
}

#[test]
fn update_config_rejects_invalid_params() {
    let mut env = setup_env();
    let admin = env.admin.insecure_clone();
    let mut bad_fee = default_params(env.treasury.pubkey());
    bad_fee.fee_split_bps = 10_001;
    expect_code(
        send(&mut env.svm, &[update_config_ix(&admin.pubkey(), bad_fee)], &admin, &[]),
        crier_err(CrierError::InvalidConfig),
    );
    let mut dup = default_params(env.treasury.pubkey());
    dup.feeds.push(dup.feeds[0].clone());
    expect_code(
        send(&mut env.svm, &[update_config_ix(&admin.pubkey(), dup)], &admin, &[]),
        crier_err(CrierError::InvalidConfig),
    );
}
