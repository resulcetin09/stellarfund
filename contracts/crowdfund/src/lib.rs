#![no_std]
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, symbol_short, token,
    Address, Env, String,
};

// ------------------------------------------------------------------
// StellarFund — a Soroban crowdfunding contract.
//
// Donors send native XLM (via the Stellar Asset Contract) into the
// campaign. The contract tracks the running total, per-donor totals,
// and publishes a `donate` event on every contribution so the front
// end can synchronise state in real time. When the goal is reached
// (or the deadline passes) the beneficiary can withdraw the funds.
// ------------------------------------------------------------------

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidAmount = 3,
    CampaignEnded = 4,
    Unauthorized = 5,
    GoalNotReached = 6,
    NothingRaised = 7,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Config,
    Raised,
    DonorCount,
    Withdrawn,
    Contribution(Address),
}

#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub owner: Address,
    pub token: Address,
    pub title: String,
    pub goal: i128,
    pub deadline: u64,
}

#[contracttype]
#[derive(Clone)]
pub struct CampaignState {
    pub owner: Address,
    pub token: Address,
    pub title: String,
    pub goal: i128,
    pub deadline: u64,
    pub raised: i128,
    pub donors: u32,
    pub withdrawn: bool,
}

#[contract]
pub struct CrowdfundContract;

#[contractimpl]
impl CrowdfundContract {
    /// One-time setup. `token` is the Stellar Asset Contract address of
    /// the asset donors will pledge (native XLM on our deployment).
    pub fn initialize(
        env: Env,
        owner: Address,
        token: Address,
        title: String,
        goal: i128,
        deadline: u64,
    ) {
        if env.storage().instance().has(&DataKey::Config) {
            panic_with(&env, Error::AlreadyInitialized);
        }
        if goal <= 0 {
            panic_with(&env, Error::InvalidAmount);
        }
        let config = Config {
            owner,
            token,
            title,
            goal,
            deadline,
        };
        env.storage().instance().set(&DataKey::Config, &config);
        env.storage().instance().set(&DataKey::Raised, &0i128);
        env.storage().instance().set(&DataKey::DonorCount, &0u32);
        env.storage().instance().set(&DataKey::Withdrawn, &false);
        env.storage().instance().extend_ttl(50_000, 100_000);
    }

    /// Pledge `amount` (in stroops) to the campaign. The caller must
    /// authorise the transfer of tokens into the contract.
    pub fn donate(env: Env, from: Address, amount: i128) -> i128 {
        from.require_auth();
        let config = Self::load_config(&env);

        if amount <= 0 {
            panic_with(&env, Error::InvalidAmount);
        }
        if env.ledger().timestamp() > config.deadline {
            panic_with(&env, Error::CampaignEnded);
        }

        // Pull the tokens in. This fails (and reverts the whole call) if
        // the donor lacks the balance, so no state is corrupted.
        let client = token::Client::new(&env, &config.token);
        client.transfer(&from, &env.current_contract_address(), &amount);

        // Track a brand-new donor.
        let ckey = DataKey::Contribution(from.clone());
        let prior: i128 = env.storage().persistent().get(&ckey).unwrap_or(0);
        if prior == 0 {
            let count: u32 = env
                .storage()
                .instance()
                .get(&DataKey::DonorCount)
                .unwrap_or(0);
            env.storage()
                .instance()
                .set(&DataKey::DonorCount, &(count + 1));
        }
        env.storage().persistent().set(&ckey, &(prior + amount));
        env.storage().persistent().extend_ttl(&ckey, 50_000, 100_000);

        let raised: i128 = env
            .storage()
            .instance()
            .get(&DataKey::Raised)
            .unwrap_or(0);
        let new_total = raised + amount;
        env.storage().instance().set(&DataKey::Raised, &new_total);
        env.storage().instance().extend_ttl(50_000, 100_000);

        // Real-time hook: the front end listens for this event.
        let topics = (symbol_short!("donate"), from);
        env.events().publish(topics, (amount, new_total));

        new_total
    }

    /// Beneficiary withdraws the raised funds. Allowed once the goal is
    /// met, or after the deadline has passed with something raised.
    pub fn withdraw(env: Env) -> i128 {
        let config = Self::load_config(&env);
        config.owner.require_auth();

        if env.storage().instance().get(&DataKey::Withdrawn).unwrap_or(false) {
            panic_with(&env, Error::NothingRaised);
        }

        let raised: i128 = env
            .storage()
            .instance()
            .get(&DataKey::Raised)
            .unwrap_or(0);
        if raised <= 0 {
            panic_with(&env, Error::NothingRaised);
        }

        let goal_reached = raised >= config.goal;
        let ended = env.ledger().timestamp() > config.deadline;
        if !goal_reached && !ended {
            panic_with(&env, Error::GoalNotReached);
        }

        let client = token::Client::new(&env, &config.token);
        client.transfer(&env.current_contract_address(), &config.owner, &raised);
        env.storage().instance().set(&DataKey::Withdrawn, &true);

        let topics = (symbol_short!("withdraw"), config.owner);
        env.events().publish(topics, raised);
        raised
    }

    /// Full campaign snapshot for the front end.
    pub fn get_campaign(env: Env) -> CampaignState {
        let config = Self::load_config(&env);
        CampaignState {
            owner: config.owner,
            token: config.token,
            title: config.title,
            goal: config.goal,
            deadline: config.deadline,
            raised: env
                .storage()
                .instance()
                .get(&DataKey::Raised)
                .unwrap_or(0),
            donors: env
                .storage()
                .instance()
                .get(&DataKey::DonorCount)
                .unwrap_or(0),
            withdrawn: env
                .storage()
                .instance()
                .get(&DataKey::Withdrawn)
                .unwrap_or(false),
        }
    }

    /// How much a single address has pledged in total.
    pub fn contribution(env: Env, donor: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Contribution(donor))
            .unwrap_or(0)
    }

    fn load_config(env: &Env) -> Config {
        match env.storage().instance().get(&DataKey::Config) {
            Some(c) => c,
            None => panic_with(env, Error::NotInitialized),
        }
    }
}

fn panic_with(env: &Env, err: Error) -> ! {
    panic_with_error!(env, err)
}

mod test;
