use anchor_lang::prelude::*;
use anchor_spl::token::Token;
use pyth_solana_receiver_sdk::price_update::PriceUpdateV2;

use crate::authority::top_up_authority;
use crate::constants::*;
use crate::errors::CrierError;
use crate::events::CallCreated;
use crate::pm_amm::{self, program::PmAmm};
use crate::price::{read_price, to_common_expo};
use crate::pricing_check::{validate_initial_price, validate_target_band};
use crate::state::{Call, CallStatus, CallerProfile, Config, Direction, Outcome};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct CreateCallArgs {
    pub market_id: u64,
    pub feed_id: [u8; 32],
    pub direction: Direction,
    pub target_price: i64,
    pub target_expo: i32,
    pub end_ts: i64,
    /// Fair YES price at creation, computed off-chain (spec §4.4).
    pub initial_price_bps: u16,
    /// pm-AMM market name (1–64 bytes).
    pub name: String,
    /// SHA-256 of the caller's optional thesis text (zeros if none).
    pub thesis_hash: [u8; 32],
}

#[derive(Accounts)]
pub struct CreateCall<'info> {
    pub caller: Signer<'info>,

    /// Fee payer and rent payer (the relayer, or the caller itself).
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    /// Data-less, System-owned PDA: pm-AMM `market.authority` and rent payer.
    #[account(mut, seeds = [AUTHORITY_SEED, caller.key().as_ref()], bump)]
    pub caller_authority: SystemAccount<'info>,

    #[account(
        init_if_needed,
        payer = payer,
        space = 8 + CallerProfile::INIT_SPACE,
        seeds = [PROFILE_SEED, caller.key().as_ref()],
        bump,
    )]
    pub caller_profile: Box<Account<'info, CallerProfile>>,

    #[account(
        init,
        payer = payer,
        space = 8 + Call::INIT_SPACE,
        seeds = [CALL_SEED, market.key().as_ref()],
        bump,
    )]
    pub call: Box<Account<'info, Call>>,

    /// Sponsor Pyth feed account (owner = Pyth Receiver, checked by Anchor).
    pub price_update: Box<Account<'info, PriceUpdateV2>>,

    /// CHECK: created by pm-AMM at PDA ["market", market_id] (seeds checked there).
    #[account(mut)]
    pub market: UncheckedAccount<'info>,
    /// CHECK: must be the configured collateral mint; validated as a Mint by pm-AMM.
    #[account(address = config.collateral_mint @ CrierError::WrongCollateralMint)]
    pub collateral_mint: UncheckedAccount<'info>,
    /// CHECK: created by pm-AMM.
    #[account(mut)]
    pub yes_mint: UncheckedAccount<'info>,
    /// CHECK: created by pm-AMM.
    #[account(mut)]
    pub no_mint: UncheckedAccount<'info>,
    /// CHECK: created by pm-AMM.
    #[account(mut)]
    pub vault: UncheckedAccount<'info>,
    /// CHECK: created by Metaplex via pm-AMM.
    #[account(mut)]
    pub yes_metadata: UncheckedAccount<'info>,
    /// CHECK: created by Metaplex via pm-AMM.
    #[account(mut)]
    pub no_metadata: UncheckedAccount<'info>,
    /// CHECK: address checked by pm-AMM.
    pub token_metadata_program: UncheckedAccount<'info>,

    pub pm_amm_program: Program<'info, PmAmm>,
    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
    pub rent: Sysvar<'info, Rent>,
}

pub fn create_call_handler(ctx: Context<CreateCall>, args: CreateCallArgs) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let cfg = &ctx.accounts.config;

    // 1) Allowlisted feed + sponsor price account, full verification, fresh.
    let entry = cfg.feed(&args.feed_id).ok_or(CrierError::FeedNotAllowed)?;
    let spot = read_price(&ctx.accounts.price_update, &ctx.accounts.price_update.key(), entry)?;
    require!(
        spot.publish_time >= now.saturating_sub(cfg.max_create_age),
        CrierError::StalePrice
    );

    // 2) Expiry and target bounds (FR-04, FR-05).
    require!(
        args.end_ts >= now.saturating_add(MIN_CALL_DURATION_SECS),
        CrierError::EndTooSoon
    );
    require!(
        args.end_ts <= now.saturating_add(MAX_CALL_DURATION_SECS),
        CrierError::EndTooFar
    );
    require!(args.target_price > 0, CrierError::InvalidTarget);
    let (spot_n, target_n) = to_common_expo(spot.price, spot.expo, args.target_price, args.target_expo)?;
    validate_target_band(spot_n, target_n)?;

    // 3) Initial price sanity (spec §4.4).
    validate_initial_price(args.initial_price_bps, args.direction, spot_n, target_n)?;

    // 4) Caller profile + open call limit.
    let caller_key = ctx.accounts.caller.key();
    let profile = &mut ctx.accounts.caller_profile;
    if profile.created_ts == 0 {
        profile.caller = caller_key;
        profile.created_ts = now;
        profile.bump = ctx.bumps.caller_profile;
    }
    require!(
        profile.open_calls < cfg.max_open_calls,
        CrierError::TooManyOpenCalls
    );

    // 5) Top up the authority PDA so it can pay pm-AMM's rent (FR-17).
    top_up_authority(
        &ctx.accounts.payer,
        &ctx.accounts.caller_authority,
        &ctx.accounts.system_program,
    )?;

    // 6) CPI initialize_market, signed by the authority PDA.
    let bump = [ctx.bumps.caller_authority];
    let seeds: &[&[u8]] = &[AUTHORITY_SEED, caller_key.as_ref(), &bump];
    let signer: &[&[&[u8]]] = &[seeds];
    let a = &ctx.accounts;
    pm_amm::cpi::initialize_market(
        CpiContext::new_with_signer(
            a.pm_amm_program.key(),
            pm_amm::cpi::accounts::InitializeMarket {
                authority: a.caller_authority.to_account_info(),
                market: a.market.to_account_info(),
                collateral_mint: a.collateral_mint.to_account_info(),
                yes_mint: a.yes_mint.to_account_info(),
                no_mint: a.no_mint.to_account_info(),
                vault: a.vault.to_account_info(),
                yes_metadata: a.yes_metadata.to_account_info(),
                no_metadata: a.no_metadata.to_account_info(),
                token_metadata_program: a.token_metadata_program.to_account_info(),
                system_program: a.system_program.to_account_info(),
                token_program: a.token_program.to_account_info(),
                rent: a.rent.to_account_info(),
            },
            signer,
        ),
        args.market_id,
        args.end_ts,
        args.name.clone(),
        args.initial_price_bps,
    )?;

    // 7) Record the call.
    let market_key = ctx.accounts.market.key();
    let call_key = ctx.accounts.call.key();
    let call = &mut ctx.accounts.call;
    call.caller = caller_key;
    call.pm_market = market_key;
    call.market_id = args.market_id;
    call.feed_id = args.feed_id;
    call.direction = args.direction;
    call.target_price = args.target_price;
    call.target_expo = args.target_expo;
    call.created_price = spot.price;
    call.created_expo = spot.expo;
    call.created_publish_time = spot.publish_time;
    call.created_ts = now;
    call.end_ts = args.end_ts;
    call.initial_price_bps = args.initial_price_bps;
    call.status = CallStatus::Open;
    call.outcome = Outcome::Pending;
    call.admin_resolved = false;
    call.thesis_hash = args.thesis_hash;
    call.bump = ctx.bumps.call;

    let profile = &mut ctx.accounts.caller_profile;
    profile.open_calls = profile.open_calls.checked_add(1).ok_or(CrierError::MathOverflow)?;
    profile.calls_total = profile.calls_total.checked_add(1).ok_or(CrierError::MathOverflow)?;

    emit!(CallCreated {
        call: call_key,
        caller: caller_key,
        pm_market: market_key,
        feed_id: args.feed_id,
        direction: args.direction,
        target_price: args.target_price,
        target_expo: args.target_expo,
        created_price: spot.price,
        created_expo: spot.expo,
        end_ts: args.end_ts,
    });
    Ok(())
}
