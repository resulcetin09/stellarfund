#![cfg(test)]
use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token, Address, Env, String,
};

fn create_token<'a>(env: &Env, admin: &Address) -> (Address, token::StellarAssetClient<'a>) {
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let addr = sac.address();
    (addr.clone(), token::StellarAssetClient::new(env, &addr))
}

fn setup(env: &Env) -> (CrowdfundContractClient, Address, token::StellarAssetClient) {
    let owner = Address::generate(env);
    let admin = Address::generate(env);
    let (token_addr, token_admin) = create_token(env, &admin);

    let contract_id = env.register(CrowdfundContract, ());
    let client = CrowdfundContractClient::new(env, &contract_id);
    client.initialize(
        &owner,
        &token_addr,
        &String::from_str(env, "Save the Reef"),
        &1_000i128,
        &(env.ledger().timestamp() + 10_000),
    );
    (client, owner, token_admin)
}

#[test]
fn test_donate_updates_state() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _owner, token_admin) = setup(&env);

    let donor = Address::generate(&env);
    token_admin.mint(&donor, &500);

    let total = client.donate(&donor, &300);
    assert_eq!(total, 300);

    let state = client.get_campaign();
    assert_eq!(state.raised, 300);
    assert_eq!(state.donors, 1);
    assert_eq!(client.contribution(&donor), 300);
}

#[test]
fn test_multiple_donations_and_donor_count() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _owner, token_admin) = setup(&env);

    let a = Address::generate(&env);
    let b = Address::generate(&env);
    token_admin.mint(&a, &1_000);
    token_admin.mint(&b, &1_000);

    client.donate(&a, &200);
    client.donate(&a, &100); // same donor again -> count stays 1
    client.donate(&b, &400);

    let state = client.get_campaign();
    assert_eq!(state.raised, 700);
    assert_eq!(state.donors, 2);
    assert_eq!(client.contribution(&a), 300);
}

#[test]
fn test_withdraw_after_goal() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, owner, token_admin) = setup(&env);

    let donor = Address::generate(&env);
    token_admin.mint(&donor, &2_000);
    client.donate(&donor, &1_000); // hits the goal

    let withdrawn = client.withdraw();
    assert_eq!(withdrawn, 1_000);
    let state = client.get_campaign();
    assert!(state.withdrawn);
}

#[test]
#[should_panic]
fn test_donate_zero_fails() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _owner, token_admin) = setup(&env);
    let donor = Address::generate(&env);
    token_admin.mint(&donor, &100);
    client.donate(&donor, &0);
}

#[test]
#[should_panic]
fn test_donate_after_deadline_fails() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _owner, token_admin) = setup(&env);
    let donor = Address::generate(&env);
    token_admin.mint(&donor, &1_000);

    env.ledger().with_mut(|l| l.timestamp += 20_000);
    client.donate(&donor, &100);
}
