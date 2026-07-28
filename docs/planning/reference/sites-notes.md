# ChatGPT Sites Notes

Reference checked during planning: [Sites documentation](https://learn.chatgpt.com/docs/sites)

Sites is in public beta, and availability, limits, sharing, domains, and workspace behavior can depend on plan, region, and workspace settings. Reconfirm relevant capabilities before implementation and launch.

## Relevant capabilities

- Sites can host websites and web applications.
- D1 relational storage is the appropriate documented shape for saved structured records such as tables, players, actions, and state.
- R2 is available for uploaded files but is not required by this MVP.
- A Site can be shared publicly when enabled or limited according to available workspace settings.
- Public Sites may optionally use Sign in with ChatGPT, while workspace-restricted Sites already use workspace identity for access.
- Hosted environment values and secrets are configured in Site settings.
- Sites provides save-version and deploy-version stages; every deployment URL is a production deployment.
- Sites records basic traffic analytics, subject to ownership/workspace availability.

## Recommended access approach

For a casual table whose players may not share one ChatGPT workspace:

- Publish the Site publicly if the account/workspace permits.
- Keep individual poker tables unlisted behind short expiring codes and table URLs.
- Treat the table code only as discovery, not authentication.
- Issue private opaque player sessions and a separate host capability.
- Let the host lock the lobby and remove unwanted sessions.
- Do not require Sign in with ChatGPT for MVP.

If public publishing is unavailable, reassess whether all intended players can authenticate within the required workspace sharing model.

## Runtime assumptions requiring proof

- D1 transaction behavior for version-checked mutations
- Cookie/session behavior in deployed server routes
- Polling frequency and plan usage limits
- Availability and reliability of any push/streaming mechanism
- Database/log retention and operational limits
- Supported packages/framework build output
- Public-sharing and custom-domain availability for the owner's account

The project baseline uses polling and must not depend on WebSockets or background services until verified.

## Policy boundary

Sites documentation says not to use Sites to enable financial transactions. Green Felt Club must remain a valueless tabletop-game counter:

- No deposits or withdrawals
- No card payment information
- No real-money balances
- No cash-out or debt settlement
- No fees or rake
- No facilitation of financial transactions

Review current Sites and OpenAI policies again before deployment.

## Asset boundary

The approved concept PNGs belong only in project documentation. They do not need to be uploaded to or served by the deployed Site. The application should deploy live HTML/CSS UI, code-generated data, QR codes, and accessible code-native icons.

